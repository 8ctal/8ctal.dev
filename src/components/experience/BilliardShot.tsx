import { useEffect, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/**
 * The Experience timeline as a billiards shot.
 *
 * The navbar's 8-ball (NavBar.jsx, `span[data-pocket-ball] > img`) is the
 * cue ball. When the timeline starts, the ball leaves the navbar slot (which
 * stays empty while it is away, so there are never two balls); where the
 * slot doesn't sit above the line (desktop) it first rolls along the top of
 * the screen to the point above it. A cue comes straight down from above,
 * draws back and strikes, the ball shoots down to the top of the timeline
 * line and from then on sits on the head of the gradient fill, so scrolling
 * rolls it down the line and the line fills in behind it. Each company
 * marker it reaches gets a small knock. Past the last entry the ball drops
 * off the bottom of the screen, and once the section has left the viewport
 * a hand sets it back in the navbar.
 *
 * Coming back into the section from below, the hand first takes the ball
 * out of the navbar and it rolls up from the bottom of the screen to the
 * head of the line; scrolling back above the timeline rolls it back home.
 *
 * Mechanics, kept cheap for phones:
 * - Ball, cue and hand live in one fixed overlay (z-[99], under the navbar's
 *   own controls at z-[100]) and are only ever moved with transform and
 *   opacity. Images are decoded once on mount.
 * - One rAF loop does everything (the fill too). It reads a handful of
 *   rects per frame, and it stops as soon as a frame has nothing to animate
 *   and nothing moved; a passive scroll listener, resize and a
 *   ResizeObserver on the list wake it again. While the section is far away
 *   nothing runs at all.
 * - The timed parts (strike, drop, hand) are short tweens whose end points
 *   are recomputed every frame, so scrolling during one never leaves the
 *   ball behind. Each one runs to completion, and only then is the next
 *   state chosen from the current scroll position, so the ball can never
 *   be stuck between two states.
 *
 * With reduced motion there is no cue, hand or travelling ball: the navbar
 * ball fades out while the section is on screen and back in after it, and
 * the line just fills with the scroll.
 */

const BALL_SRC = "/images/logo_8ball.png";
const CUE_SRC = "/images/billiards/cue.webp";
const HAND_PINCH_SRC = "/images/billiards/hand-pinch.webp";
const HAND_OPEN_SRC = "/images/billiards/hand-raised-back.webp";

// cue.webp is 96x1100 (2x), the whole cue pointing straight down, its tip
// ending at y≈1092 on the shaft's axis at x≈47.5. Drawn at 1.6x its CSS
// size so the tip (17 image px wide) is about a quarter of the ball's
// diameter, like a real tip next to a real ball. Above the navbar ball there
// are only ~20 px of screen, so most of its length shows on the follow-
// through, when it drives down the line after the ball.
const CUE_W = 77;
const CUE_H = 880;
const CUE_TIP_X = (47.5 / 96) * CUE_W;
const CUE_TIP_Y = (1092 / 1100) * CUE_H;

// hand-pinch.webp is 256x256, fingers pointing right; it's mirrored so the
// hand comes in from the right of the ball (the navbar ball sits at the
// left edge, so there's no room on its left). GRIP is where the ball sits,
// between thumb and index, as a fraction of the mirrored image.
const HAND = 96;
const GRIP_X = 0.22;
const GRIP_Y = 0.4;

// Timings (ms).
const CUE_IN = 260;
const CUE_AIM = 300;
const CUE_HIT = 90;
const CONTACT = CUE_IN + CUE_AIM + CUE_HIT;
const FLIGHT = 680;
// After contact: drive down after the ball, hold, lift away.
const CUE_FOLLOW = 220;
const CUE_HOLD = 120;
const CUE_LIFT = 320;
const CUE_OUT = CUE_FOLLOW + CUE_HOLD + CUE_LIFT;
// How far past the contact point the follow-through drives (px).
const FOLLOW_DEPTH = 150;
const DROP = 560;
const RISE = 520;
const BACK = 480;
// Rolling speed along the top of the screen, px/ms, and its bounds.
const ROLL_SPEED = 0.75;
// Offsets up to ROLL_MIN px (phones: the slot is ~6 px off the line) count as
// "lined up": no roll, the flight itself absorbs them.
const ROLL_MIN = 16;
const rollTime = (dist: number) => (dist < ROLL_MIN ? 0 : Math.min(900, Math.max(380, dist / ROLL_SPEED)));
const RETURN = 860;
const PICKUP = 640;

type Mode = "slot" | "ride" | "off";
type AnimKind = "strike" | "drop" | "rise" | "back" | "return" | "pickup";
type Region = "before" | "in" | "after" | "gone";

interface Anim {
    kind: AnimKind;
    t0: number;
    end: Mode;
    // Where the ball was when the tween started.
    fx: number;
    fy: number;
    fs: number;
    // Strike / back: how long the roll along the top of the screen takes
    // (0 when the navbar slot already sits right above the line).
    roll?: number;
}

interface Props {
    listRef: RefObject<HTMLOListElement | null>;
    fillRef: RefObject<HTMLDivElement | null>;
    reducedMotion: boolean;
    /** Changes whenever the entries change (count, language), to re-cache markers. */
    contentKey: string;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeInQuad = (t: number) => t * t;
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const seg = (t: number, start: number, dur: number) => clamp01((t - start) / dur);

const BilliardShot = ({ listRef, fillRef, reducedMotion, contentKey }: Props) => {
    const ballRef = useRef<HTMLImageElement>(null);
    const cueRef = useRef<HTMLImageElement>(null);
    const handPinchRef = useRef<HTMLImageElement>(null);
    const handOpenRef = useRef<HTMLImageElement>(null);
    const layerRef = useRef<HTMLDivElement>(null);
    const shadowRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const list = listRef.current;
        const fill = fillRef.current;
        const layer = layerRef.current;
        const ball = ballRef.current;
        const cue = cueRef.current;
        const pinch = handPinchRef.current;
        const open = handOpenRef.current;
        const shadow = shadowRef.current;
        if (!list || !fill || !layer || !ball || !cue || !pinch || !open || !shadow) return;
        const track = fill.parentElement as HTMLElement;
        const trackLine = (track.querySelector(".gradient-track") as HTMLElement | null) ?? fill;
        const section = (list.closest("section") as HTMLElement | null) ?? list;
        const navBall = document.querySelector<HTMLElement>("[data-pocket-ball] img");

        [ball, cue, pinch, open].forEach((img) => img.decode?.().catch(() => {}));

        // Marker centres relative to the list's top, re-measured whenever the
        // list's size changes (an entry opening, a language switch).
        let markers: { li: HTMLElement | null; c: number; r: number; shown: boolean }[] = [];
        const measureMarkers = () => {
            const top = list.getBoundingClientRect().top;
            markers = Array.from(list.querySelectorAll<HTMLElement>("[data-marker-slot]")).map((slot) => {
                const r = slot.getBoundingClientRect();
                const li = slot.closest("li");
                return {
                    li,
                    c: r.top + r.height / 2 - top,
                    r: r.height / 2,
                    shown: li?.classList.contains("is-shown") ?? false,
                };
            });
        };
        measureMarkers();
        if (!reducedMotion) {
            // Entries stay hidden until the ball reaches them (index.css,
            // .billiard-reveal). Their space is kept, so nothing shifts.
            list.classList.add("billiard-reveal");
            trackLine.style.transformOrigin = "top";
            trackLine.style.transform = "scaleY(0)";
        }

        let mode: Mode = "slot";
        let anim: Anim | null = null;
        // Last region outside the timeline: decides between a strike (came
        // from above) and the hand taking the ball first (came from below).
        let lastOutside: Region | null = null;
        // Displayed ball state.
        let bx = 0;
        let by = 0;
        let bs = 1;
        let spin = 0;
        let ballSize = 60;
        let navHidden = false;
        let layerShown = false;
        let rmHidden = false;
        let raf = 0;
        let lastScroll = Number.NaN;
        let lastListH = Number.NaN;

        const setNavHidden = (hidden: boolean) => {
            if (!navBall || hidden === navHidden) return;
            navHidden = hidden;
            navBall.style.opacity = hidden ? "0" : "";
        };
        const showLayer = (show: boolean) => {
            if (show === layerShown) return;
            layerShown = show;
            layer.style.visibility = show ? "visible" : "hidden";
        };
        const hide = (el: HTMLElement) => {
            el.style.opacity = "0";
            if (el === ball) shadow.style.opacity = "0";
        };

        // `rolls`: false while a hand carries the ball (no spin from that).
        const placeBall = (x: number, y: number, s: number, opacity = 1, rolls = true) => {
            const d = Math.hypot(x - bx, y - by);
            // Roll: angle = distance / radius, clockwise when going right or
            // down (so it reads as rolling the way it moves).
            if (rolls && layerShown && d < 400) spin += ((x - bx + (y - by) >= 0 ? 1 : -1) * d * 360) / (Math.PI * ballSize * s);
            bx = x;
            by = y;
            bs = s;
            ball.style.opacity = String(opacity);
            ball.style.transform = `translate3d(${x - ballSize / 2}px, ${y - ballSize / 2}px, 0) scale(${s}) rotate(${spin}deg)`;
            // Soft contact shadow, a little below-right of the ball (the light
            // is up-left in the ball picture), moving and scaling with it.
            shadow.style.opacity = String(opacity * 0.6);
            shadow.style.transform = `translate3d(${x - ballSize / 2 + ballSize * s * 0.1}px, ${y - ballSize / 2 + ballSize * s * 0.16}px, 0) scale(${s})`;
        };

        const placeHand = (which: "pinch" | "open", x: number, y: number, opacity: number) => {
            const el = which === "pinch" ? pinch : open;
            const other = which === "pinch" ? open : pinch;
            other.style.opacity = "0";
            el.style.opacity = String(opacity);
            // The image is mirrored (scaleX(-1) around its centre), so the grip
            // fraction is measured on the mirrored picture.
            // (x, y) is the ball's centre; the grip sits on its upper right so
            // only the fingertips overlap the ball and the fist stays beside it.
            const r = ballSize / 2;
            const gx = x + r * 0.72;
            const gy = y - r * 0.5;
            el.style.transform = `translate3d(${gx - HAND * GRIP_X}px, ${gy - HAND * GRIP_Y}px, 0) scaleX(-1)`;
        };

        // `scale` is depth: the cue comes from above the table, so the closer
        // it is to the camera the bigger it looks (scaled around its tip,
        // which stays on the aiming point).
        const placeCue = (tipX: number, tipY: number, opacity: number, scale: number) => {
            cue.style.opacity = String(opacity);
            cue.style.transform = `translate3d(${tipX - CUE_TIP_X}px, ${tipY - CUE_TIP_Y}px, 0) scale(${scale})`;
        };
        cue.style.transformOrigin = `${CUE_TIP_X}px ${CUE_TIP_Y}px`;

        // Geometry, cached in document coordinates. Reading rects every frame
        // forced a full synchronous layout of this long page whenever other
        // rAF code (GSAP, framer-motion) had written styles earlier in the same
        // frame: at 4x CPU throttle that was most of the frame. So rects are
        // read only when something can have moved them (mount, the list or
        // the page changing size, a resize, the start of each move, and a
        // once-a-second safety re-measure while active). Even window.scrollY
        // and innerHeight force that layout when it's dirty, so per frame
        // only cached values are used: scrollY as of the last scroll event
        // (layout is clean when scroll events fire) and innerHeight as of the
        // last measure.
        const geo = { listTop: 0, listH: 0, lineX: 0, secBottom: 0, sx: 50, sy: 50, slotW: 60 };
        let geoDirty = true;
        let geoAt = 0;
        let curScroll = 0;
        let curVh = 0;
        const measure = (now: number) => {
            const y = window.scrollY;
            curScroll = y;
            curVh = window.innerHeight;
            const l = list.getBoundingClientRect();
            const tr = track.getBoundingClientRect();
            geo.listTop = l.top + y;
            geo.listH = l.height;
            geo.lineX = tr.left + tr.width / 2;
            geo.secBottom = section.getBoundingClientRect().bottom + y;
            const slot = navBall?.getBoundingClientRect();
            if (slot && slot.width > 0) {
                geo.sx = slot.left + slot.width / 2;
                geo.sy = slot.top + slot.height / 2;
                geo.slotW = slot.width;
            }
            geoDirty = false;
            geoAt = now;
        };

        const frame = (now: number) => {
            raf = 0;
            if (geoDirty || now - geoAt > 1000) measure(now);
            const vh = curVh;
            const scrollY = curScroll;
            const listTop = geo.listTop - scrollY;
            const h = geo.listH;
            const listRect = { top: listTop };
            const lineX = geo.lineX;
            const secRect = { bottom: geo.secBottom - scrollY };

            // Same offsets the line fill always had: ["start 75%", "end 60%"].
            const p = clamp01((vh * 0.75 - listRect.top) / (vh * 0.15 + h));
            const headY = listRect.top + p * h;

            let region: Region;
            if (secRect.bottom <= 0) region = "gone";
            else if (p <= 0) region = "before";
            else if (p < 1) region = "in";
            else region = "after";
            if (region !== "in") lastOutside = region;
            else if (lastOutside === null) lastOutside = "before";

            const changed = scrollY !== lastScroll || h !== lastListH;
            lastScroll = scrollY;
            lastListH = h;

            if (reducedMotion) {
                fill.style.transform = `scaleY(${p})`;
                fill.style.opacity = String(clamp01(p / 0.08));
                const hideBall = region === "in" || region === "after";
                if (navBall && hideBall !== rmHidden) {
                    rmHidden = hideBall;
                    navBall.getAnimations().forEach((an) => an.cancel());
                    navBall.animate([{ opacity: hideBall ? 1 : 0 }, { opacity: hideBall ? 0 : 1 }], {
                        duration: 280,
                        fill: "forwards",
                    });
                }
                return;
            }

            const { sx, sy } = geo;
            if (!anim && mode === "slot") ballSize = geo.slotW;
            // The ball keeps the navbar ball's size the whole way (same element,
            // same size everywhere); the scale hooks stay for a squash or a
            // depth effect if one is ever wanted.
            const rideScale = 1;
            const offY = vh + ballSize;

            // Pick the next move once the current one has finished.
            if (!anim) {
                const start = (kind: AnimKind, end: Mode, extra: Partial<Anim> = {}) => {
                    anim = { kind, t0: now, end, fx: bx, fy: by, fs: bs, ...extra };
                    // Fresh geometry for the next frame of the new move.
                    geoDirty = true;
                };
                // Coming up from below, the hand takes the ball out of the navbar
                // as soon as the section is a quarter of a screen into view, not
                // only once the line resumes: past the line's end the last
                // markers can otherwise slide right under the resting ball. The
                // gap to the "gone" threshold (bottom <= 0) keeps it from
                // flickering between taking and returning at the boundary.
                const takeFromBelow = region === "after" && secRect.bottom > vh * 0.25;
                if (mode === "slot" && (region === "in" || takeFromBelow)) {
                    bx = sx;
                    by = sy;
                    bs = 1;
                    spin = 0;
                    if (region === "in" && lastOutside === "before") {
                        // The shot. Where the navbar slot doesn't sit above
                        // the line (desktop, measured, not a breakpoint) the
                        // ball first rolls along the top of the screen to the
                        // point above the line; then the cue comes straight
                        // down and sends it down the line.
                        start("strike", "ride", { roll: rollTime(Math.abs(lineX - sx)) });
                    } else {
                        start("pickup", "off");
                    }
                } else if (mode === "ride" && region === "before")
                    start("back", "slot", { roll: rollTime(Math.abs(lineX - sx)) });
                else if (mode === "ride" && (region === "after" || region === "gone")) start("drop", "off");
                else if (mode === "off" && region === "in") {
                    bx = lineX;
                    by = offY;
                    bs = rideScale;
                    start("rise", "ride");
                } else if (mode === "off" && (region === "gone" || region === "before")) {
                    bx = sx;
                    by = -ballSize;
                    bs = 1;
                    // The hand brings it back upright, as the navbar shows it.
                    spin = 0;
                    start("return", "slot");
                }
            }

            if (ball.dataset.size !== String(ballSize)) {
                ball.dataset.size = String(ballSize);
                ball.style.width = shadow.style.width = `${ballSize}px`;
                ball.style.height = shadow.style.height = `${ballSize}px`;
            }

            let fillP = p;
            let along = Number.NaN;
            // A move just finished: run one more frame to pick the next one.
            let again = false;

            if (anim) {
                const a: Anim = anim;
                const t = now - a.t0;
                showLayer(true);
                let done = false;

                if (a.kind === "strike") {
                    const r = ballSize / 2;
                    const roll = a.roll ?? 0;
                    const tc = t - roll;
                    setNavHidden(true);

                    // 1. Roll along the top to the point above the line.
                    const rx = roll > 0 ? lerp(sx, lineX, easeInOut(seg(t, 0, roll))) : sx;

                    // 2. The cue, coming down from above the table in front
                    // of the ball: it dives in from near the camera, draws
                    // back while aiming, snaps down onto the ball, drives on
                    // down the line after it (where its length finally
                    // shows), holds, and lifts away. `gap` is how far its tip is
                    // above the contact point (just above the ball's centre;
                    // the top of the screen is only ~20 px above the ball, so
                    // this is where enough of the cue shows), `depth` its
                    // scale.
                    let gap = 140;
                    let depth = 1.5;
                    let cueOp = 0;
                    if (tc >= 0 && tc < CUE_IN) {
                        const e = easeOutCubic(seg(tc, 0, CUE_IN));
                        gap = lerp(140, 14, e);
                        depth = lerp(1.5, 1.15, e);
                        cueOp = e;
                    } else if (tc >= CUE_IN && tc < CUE_IN + CUE_AIM) {
                        const e = easeInOut(seg(tc, CUE_IN, CUE_AIM));
                        gap = lerp(14, 48, e);
                        depth = lerp(1.15, 1.3, e);
                        cueOp = 1;
                    } else if (tc >= CUE_IN + CUE_AIM && tc < CONTACT) {
                        const e = easeInQuad(seg(tc, CUE_IN + CUE_AIM, CUE_HIT));
                        gap = lerp(48, 0, e);
                        depth = lerp(1.3, 1, e);
                        cueOp = 1;
                    } else if (tc >= CONTACT && tc < CONTACT + CUE_FOLLOW + CUE_HOLD) {
                        gap = -FOLLOW_DEPTH * easeOutCubic(seg(tc, CONTACT, CUE_FOLLOW));
                        depth = 1;
                        cueOp = 1;
                    } else if (tc >= CONTACT + CUE_FOLLOW + CUE_HOLD) {
                        const k = seg(tc, CONTACT + CUE_FOLLOW + CUE_HOLD, CUE_LIFT);
                        const e = easeInOut(k);
                        gap = lerp(-FOLLOW_DEPTH, 160, e);
                        depth = lerp(1, 1.5, e);
                        cueOp = 1 - clamp01((k - 0.5) / 0.5);
                    }
                    placeCue(rx, sy - r * 0.15 - gap, cueOp, depth);

                    // 3. Straight down to the head of the line.
                    if (tc < CONTACT) {
                        placeBall(rx, sy, 1);
                    } else {
                        const k = easeOutCubic(seg(tc, CONTACT, FLIGHT));
                        const y = lerp(sy, headY, k);
                        placeBall(lerp(rx, lineX, k), y, lerp(1, rideScale, k));
                        // The line only fills where the ball has been.
                        fillP = clamp01(Math.min(p, (y - listRect.top) / h));
                        along = y - listRect.top;
                    }
                    done = tc >= CONTACT + Math.max(FLIGHT, CUE_OUT);
                    if (done) hide(cue);
                } else if (a.kind === "drop") {
                    const k = easeInQuad(seg(t, 0, DROP));
                    placeBall(lerp(a.fx, lineX + 6, k), lerp(a.fy, offY, k), lerp(a.fs, rideScale, k));
                    done = t >= DROP;
                } else if (a.kind === "rise") {
                    const k = easeOutCubic(seg(t, 0, RISE));
                    const y = lerp(a.fy, headY, k);
                    placeBall(lineX, y, rideScale);
                    along = y - listRect.top;
                    // Rolling back up, the line retracts with the ball.
                    fillP = clamp01(Math.max(p, along / h));
                    done = t >= RISE;
                } else if (a.kind === "back") {
                    // Scrolled back above the timeline: up the line to the top
                    // of the screen, then (where needed) roll back to the slot.
                    const roll = a.roll ?? 0;
                    if (t < BACK) {
                        const k = easeInOut(seg(t, 0, BACK));
                        placeBall(lerp(a.fx, roll > 0 ? lineX : sx, k), lerp(a.fy, sy, k), lerp(a.fs, 1, k));
                    } else {
                        placeBall(roll > 0 ? lerp(lineX, sx, easeInOut(seg(t, BACK, roll))) : sx, sy, 1);
                    }
                    // Over the last 40%, ease the roll angle to the nearest
                    // upright one, so handing over to the navbar's (upright)
                    // ball shows no jump.
                    const settle = clamp01((t / (BACK + roll) - 0.6) / 0.4);
                    if (settle > 0) {
                        spin = lerp(spin, Math.round(spin / 360) * 360, settle);
                        placeBall(bx, by, bs, 1, false);
                    }
                    fillP = clamp01(Math.min(p, (by - listRect.top) / h));
                    if (t < BACK) along = by - listRect.top;
                    done = t >= BACK + roll;
                    if (done) {
                        setNavHidden(false);
                        hide(ball);
                    }
                } else if (a.kind === "return") {
                    // The hand brings the ball down into the navbar slot from
                    // above, sets it down, opens and leaves.
                    const PLACE = 430;
                    const RELEASE = 520;
                    if (t < PLACE) {
                        const k = easeOutCubic(seg(t, 0, PLACE));
                        const y = lerp(-ballSize * 1.4, sy, k);
                        placeBall(sx, y, 1, 1, false);
                        placeHand("pinch", sx, y, 1);
                    } else if (t < RELEASE) {
                        const k = seg(t, PLACE, RELEASE - PLACE);
                        const press = Math.sin(Math.PI * k) * 2;
                        placeBall(sx, sy + press, 1, 1, false);
                        placeHand("pinch", sx, sy + press, 1);
                    } else {
                        if (ball.style.opacity !== "0") {
                            setNavHidden(false);
                            hide(ball);
                        }
                        const k = easeInOut(seg(t, RELEASE, RETURN - RELEASE));
                        placeHand("open", sx + 40 * k, sy - (sy + HAND) * k, 1 - clamp01((k - 0.4) / 0.6));
                    }
                    done = t >= RETURN;
                    if (done) {
                        hide(pinch);
                        hide(open);
                    }
                } else if (a.kind === "pickup") {
                    // Coming back from below: the open hand reaches the slot,
                    // closes on the ball and lifts it out of the screen.
                    const GRAB = 300;
                    if (t < GRAB) {
                        const k = easeOutCubic(seg(t, 0, GRAB));
                        placeHand("open", sx + 30 * (1 - k), lerp(-HAND, sy, k), k);
                    } else {
                        if (!navHidden) spin = 0;
                        setNavHidden(true);
                        const k = easeInOut(seg(t, GRAB, PICKUP - GRAB));
                        const y = lerp(sy, -ballSize * 1.6, k);
                        placeBall(sx, y, 1, 1, false);
                        placeHand("pinch", sx, y, 1);
                    }
                    done = t >= PICKUP;
                    if (done) {
                        hide(pinch);
                        hide(ball);
                    }
                }

                if (done) {
                    mode = a.end;
                    anim = null;
                    again = true;
                }
            } else if (mode === "ride") {
                setNavHidden(true);
                showLayer(true);
                placeBall(lineX, headY, rideScale);
                along = headY - listRect.top;
            } else {
                // At rest (in the navbar) or away (off screen): nothing to draw.
                if (mode === "slot") setNavHidden(false);
                hide(ball);
                showLayer(false);
            }

            // Reveal: a marker (and its entry) shows once the ball's leading
            // edge has reached it, and hides again when the ball goes back
            // above it. Only crossings write anything (a class on the <li>;
            // the pop-in and fade are CSS transitions).
            let reveal: number;
            if (!Number.isNaN(along)) reveal = along + (ballSize * bs) / 2;
            else if (anim && (anim as Anim).kind === "strike") reveal = -Infinity;
            else if (anim || mode === "off") reveal = Infinity;
            else if (mode === "slot") reveal = region === "before" ? -Infinity : Infinity;
            else reveal = headY - listRect.top + (ballSize * bs) / 2;
            // Nothing is drawn where the ball hasn't been: before it's on the
            // line the fill is empty, once it's past (dropped, carried home)
            // the line is complete.
            if (Number.isNaN(along) && reveal === -Infinity) fillP = 0;

            fill.style.transform = `scaleY(${fillP})`;
            fill.style.opacity = String(clamp01(fillP / 0.08));

            trackLine.style.transform = `scaleY(${fillP})`;

            markers.forEach((m) => {
                const shown = reveal >= m.c - m.r;
                if (shown !== m.shown) {
                    m.shown = shown;
                    m.li?.classList.toggle("is-shown", shown);
                }
            });

            // Keep going while something is moving; otherwise sleep until
            // the next scroll/resize.
            if (anim || changed || again) raf = requestAnimationFrame(frame);
        };

        const wake = () => {
            if (!raf) raf = requestAnimationFrame(frame);
        };
        const onScroll = () => {
            curScroll = window.scrollY;
            wake();
        };
        const remeasure = () => {
            geoDirty = true;
            wake();
        };

        // Only listen while the section is within a screen of the viewport;
        // the loop itself keeps running until the ball is back home.
        let listening = false;
        const sectionObserver = new IntersectionObserver(
            ([record]) => {
                if (record.isIntersecting && !listening) {
                    window.addEventListener("scroll", onScroll, { passive: true });
                    window.addEventListener("resize", remeasure);
                    listening = true;
                } else if (!record.isIntersecting && listening && mode === "slot" && !anim) {
                    window.removeEventListener("scroll", onScroll);
                    window.removeEventListener("resize", remeasure);
                    listening = false;
                }
                wake();
            },
            { rootMargin: "100% 0px" },
        );
        sectionObserver.observe(section);

        // Opening/closing an entry or a language switch changes the list's
        // height without any scroll: re-cache the markers, keep the ball and
        // fill in step every frame of that, and once the height settles,
        // have ScrollTrigger re-measure, since every trigger further down the
        // page (entrances here and in the following sections) has moved.
        let refreshTimer = 0;
        let firstResize = true;
        const resizeObserver = new ResizeObserver((records) => {
            geoDirty = true;
            wake();
            // The body only moves the list; the list itself also moves markers.
            if (!records.some((r) => r.target === list)) return;
            measureMarkers();
            if (firstResize) {
                firstResize = false;
                return;
            }
            window.clearTimeout(refreshTimer);
            refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 200);
        });
        resizeObserver.observe(list);
        // Anything above the section growing or shrinking moves the list.
        resizeObserver.observe(document.body);

        return () => {
            cancelAnimationFrame(raf);
            window.clearTimeout(refreshTimer);
            sectionObserver.disconnect();
            resizeObserver.disconnect();
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("resize", remeasure);
            if (navBall) {
                navBall.style.opacity = "";
                navBall.getAnimations().forEach((a) => a.cancel());
            }
            layer.style.visibility = "hidden";
            list.classList.remove("billiard-reveal");
            trackLine.style.transform = "";
            list.querySelectorAll(".is-shown").forEach((el) => el.classList.remove("is-shown"));
        };
    }, [listRef, fillRef, reducedMotion, contentKey]);

    if (typeof document === "undefined") return null;

    return createPortal(
        <div
            ref={layerRef}
            aria-hidden="true"
            className="billiard-layer"
            style={{ visibility: "hidden" }}
        >
            <div ref={shadowRef} className="billiard-shadow" />
            <img ref={ballRef} src={BALL_SRC} alt="" className="billiard-ball" />
            <img ref={cueRef} src={CUE_SRC} alt="" width={CUE_W} height={CUE_H} className="billiard-cue" />
            <img ref={handOpenRef} src={HAND_OPEN_SRC} alt="" width={HAND} height={HAND} className="billiard-hand" />
            <img ref={handPinchRef} src={HAND_PINCH_SRC} alt="" width={HAND} height={HAND} className="billiard-hand" />
        </div>,
        document.body,
    );
};

export default BilliardShot;
