import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import OrbitCard from "./OrbitCard";
import OrbitControls from "./OrbitControls";
import OrbitTour, { OrbitHelp } from "./OrbitTour";
import ProjectCaption from "./ProjectCaption";
import TechFloaters from "./TechFloaters";
import {
    ORBIT_STEP, clamp, depthIndex, frontRestRect, layoutRing, lerp, mod, placeSlot, ramp, ringOffset,
    type OrbitCamera,
} from "./orbitMath";
import {
    CLOSE, ORBIT_CAM, RING_RADIUS, STILL_H, STILL_W, WIDE, WORDPOSE, WORD_BAND, WORD_ROLLS, WORD_WIDTH,
    cardUnit, holeRadius, lensSpread, orbitFrame, orbitPose, stillScale, wordSlug, type StillPose,
} from "./phoneStageMath";
import { currentWord, emWidth, fillFlyWord, poseFlyWord, pullAngle } from "./stageWord";
import type { OrbitStrings, OrbitTourStrings, Project, ShowcaseStrings } from "./types";
import { useRingDrag } from "./useRingDrag";
import { useTour } from "../tour/useTour";

/** Scroll spent on each part, in screen heights. Shorter than the desktop's:
 *  this one is scrolled with a thumb. */
const INTRO = 1.3;
const STEP = ORBIT_STEP;
const TAIL = 0.3;
/** How far past the shadow's edge the ring's lid still covers a card, as a factor. */
const SHADOW_REACH = 1.24;

const ORBIT = orbitPose();
type Still = { key: "wide" | "close" | "plain" | "orbit"; pose: StillPose };
// Bottom to top. A still on its way out sits above the one coming in, so the
// crossfade never dips through the black stage; the ones that end up smaller
// than the screen (close, plain) fade to transparent at their edges in the file.
// The giant words are bands laid over "plain" (see WORD_BAND), so a word can
// arrive and roll over without the picture around it moving.
const STILLS: Still[] = [
    { key: "orbit", pose: ORBIT },
    { key: "plain", pose: WORDPOSE },
    { key: "close", pose: CLOSE },
    { key: "wide", pose: WIDE },
];
const SRC = {
    wide: "/images/hero/wide.webp",
    close: "/images/hero/close.webp",
    plain: "/images/hero/plain.webp",
    orbit: "/images/hero/orbit.webp",
};

type PhoneStageProps = {
    /** The hero copy: the headline with its word slider, greeting and CTA. */
    children: ReactNode;
    projects: Project[];
    initialIndex: number;
    onIndexChange: (index: number) => void;
    onOpen: (project: Project) => void;
    modalOpen: boolean;
    t: OrbitStrings;
    showcase: ShowcaseStrings;
    tourStrings: OrbitTourStrings;
    /** The scroll hint, and the folder of this language's word stills. */
    phone: { hint: string; words: string };
    /** The headline slider's words: each has its own lensed stills. */
    sliderWords: string[];
};

/** Where a still's hole lands when the still, drawn at scale `s`, is centred on a W×H screen. */
function coverAt(pose: StillPose, W: number, H: number, s: number): [number, number] {
    return [(W - STILL_W * s) / 2 + pose.focus[0] * STILL_W * s, (H - STILL_H * s) / 2 + pose.focus[1] * STILL_H * s];
}

const mixPose = (a: OrbitCamera, b: OrbitCamera, t: number): OrbitCamera => ({
    distance: lerp(a.distance, b.distance, t),
    elevation: lerp(a.elevation, b.elevation, t),
    roll: lerp(a.roll, b.roll, t),
    fov: lerp(a.fov, b.fov, t),
    azimuth: 0,
});

/**
 * The phone version of HeroStage: the same beats on one pinned scroll track
 * (the headline leaves, the fall toward the hole, the slider's word becoming
 * the giant one behind it, the projects coming out on a ring), without WebGL.
 *
 * The hole is four stills of the real shader (see phoneStageMath.ts) moved
 * with transforms: a still stands in for every camera near its own pose by
 * turning and scaling about the hole, and the next one takes over with a
 * crossfade before the scale shows. Per frame only transform and opacity are
 * written; the masks and gradients below never change once painted.
 *
 * The pin works as on desktop (see HeroStage's doc comment): nothing cancels a
 * touch, the page always scrolls natively. Everything is measured in small-
 * viewport units, so the address bar showing and hiding on iOS neither moves
 * the beats nor re-lays the track out. The loop sleeps whenever nothing moves.
 */
const PhoneStage = ({
    children, projects, initialIndex, onIndexChange, onOpen, modalOpen, t, showcase, tourStrings, phone, sliderWords,
}: PhoneStageProps) => {
    const n = projects.length;
    const total = 1 + INTRO + STEP * (n - 1) + TAIL;

    const trackRef = useRef<HTMLElement>(null);
    const stageRef = useRef<HTMLDivElement>(null);
    const copyRef = useRef<HTMLDivElement>(null);
    const flyRef = useRef<HTMLSpanElement>(null);
    const ringLidRef = useRef<HTMLDivElement>(null);
    const ringRef = useRef<HTMLDivElement>(null);
    const hudRef = useRef<HTMLDivElement>(null);
    const hintRef = useRef<HTMLParagraphElement>(null);
    const barRef = useRef<HTMLSpanElement>(null);
    const slotRef = useRef<HTMLDivElement>(null);
    const stillRefs = useRef<Record<Still["key"], HTMLImageElement | null>>({ wide: null, close: null, plain: null, orbit: null });
    /** The word bands, in order: the slider word's rolls, then the giant word. */
    const wordRefs = useRef<(HTMLImageElement | null)[]>([]);
    // One slot per project even while most are unmounted: layoutRing() reads
    // the ring's size from this array's length.
    const cardRefs = useRef<(HTMLButtonElement | null)[]>(Array(n).fill(null));
    /** Wakes the loop; set once it exists. */
    const wakeRef = useRef<() => void>(() => {});

    const [active, setActive] = useState(clamp(initialIndex, 0, n - 1));
    /** The front card is at rest and on screen: what TechFloaters waits for. */
    const [settled, setSettled] = useState(false);
    /** Projects the visitor has turned to, for the guided tour. */
    const [turns, setTurns] = useState(0);
    const tour = useTour("orbit", { ready: settled && !modalOpen, known: modalOpen });
    const [loadCards, setLoadCards] = useState(false);
    useEffect(() => {
        const load = () => setLoadCards(true);
        const timer = setTimeout(load, 4000);
        window.addEventListener("scroll", load, { once: true, passive: true });
        return () => {
            clearTimeout(timer);
            window.removeEventListener("scroll", load);
        };
    }, []);

    const motion = useRef({
        scrolledAt: 0,
        wraps: 0,
        dragFrom: 0,
        dragTo: null as number | null,
        pos: null as number | null,
        front: initialIndex,
        raw: 0,
        /** Scroll unit: one small-viewport height, which the address bar never changes. */
        U: 1,
        phase: "",
        settled: false,
    });

    const scrollToOffset = useCallback((vh: number) => {
        const track = trackRef.current;
        if (!track) return;
        window.scrollTo({
            top: track.getBoundingClientRect().top + window.scrollY + vh * motion.current.U,
            behavior: "instant",
        });
    }, []);

    /** `demo`: it is the guided tour turning the ring, not the visitor. */
    const goTo = useCallback((index: number, demo = false) => {
        if (!demo) setTurns((count) => count + 1);
        const m = motion.current;
        const from = m.pos ?? 0;
        let turn = mod(index - from, n);
        if (turn > n / 2) turn -= n;
        m.wraps = Math.round((from + turn - index) / n);
        m.dragTo = null;
        scrollToOffset(INTRO + index * STEP);
        m.raw = INTRO + index * STEP;
        wakeRef.current();
    }, [n, scrollToOffset]);

    const step = useCallback((by: 1 | -1) => {
        const heading = Math.round(clamp((motion.current.raw - INTRO) / STEP, 0, n - 1));
        goTo(mod(heading + by, n));
    }, [goTo, n]);

    const drag = {
        stepPx: () => window.innerWidth * 0.55,
        onStart: () => {
            motion.current.dragFrom = motion.current.pos ?? 0;
        },
        onMove: (turned: number) => {
            motion.current.dragTo = motion.current.dragFrom + turned;
            wakeRef.current();
        },
        onEnd: (turned: number, demo = false) => goTo(mod(Math.round(motion.current.dragFrom + turned), n), demo),
    };
    useRingDrag(ringRef, drag);

    useEffect(() => {
        if (modalOpen) return undefined;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            if (e.altKey || e.ctrlKey || e.metaKey || motion.current.phase !== "orbit") return;
            if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
            if (motion.current.raw > total - 1) return;
            step(e.key === "ArrowRight" ? 1 : -1);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [modalOpen, step, total]);

    // A card mounted as the ring turns has no transform yet: lay it out on the
    // next frame (it stays transparent until then).
    useLayoutEffect(() => wakeRef.current(), [active]);

    useEffect(() => {
        const track = trackRef.current;
        const stage = stageRef.current;
        const copy = copyRef.current;
        const fly = flyRef.current;
        const ringLid = ringLidRef.current;
        const hud = hudRef.current;
        if (!track || !stage || !copy || !fly || !ringLid || !hud) return undefined;

        const m = motion.current;
        let W = stage.offsetWidth;
        // The stage is as tall as the largest viewport, so no strip of the
        // page shows under it when the address bar hides; the layout follows
        // the height actually visible now (the caption sits on its bottom).
        let SH = stage.offsetHeight;
        let H = Math.min(window.innerHeight, SH);
        const work = track.querySelector<HTMLElement>("#work");
        const unit = () => (work ? work.offsetTop / INTRO : SH);
        m.U = unit();
        /** Scroll offset, in units, at which the stage lets go. */
        let end = (track.offsetHeight - SH) / m.U;
        let raf = 0;
        let onScreen = false;
        let last = 0;
        let intro: number | null = null;
        let slot: { x: number; y: number; h: number } | null = null;
        let flyEm = 1;
        // Every word of a language was rendered at one size, set by the widest.
        const measure = () => Math.max(emWidth(t.word), ...sliderWords.map(emWidth));
        let wordEm = measure();
        document.fonts?.ready.then(() => {
            wordEm = measure();
        });

        /* the word stills: which are decoded --------------------------------- */
        const bands = wordRefs.current;
        const ready = bands.map(() => false);
        for (const img of bands) {
            if (img?.parentElement) img.parentElement.style.transformOrigin = `${WORDPOSE.focus[0] * STILL_W}px ${WORDPOSE.focus[1] * STILL_H}px`;
        }
        const url = (word: string, roll?: number) =>
            `${phone.words}/${wordSlug(word)}${roll === undefined ? "" : `-${roll}`}.webp`;
        /** Points a band at a still, and marks it usable once it is decoded. */
        const load = (i: number, src: string) => {
            const img = bands[i];
            if (!img) return;
            // The same source can already be set by an earlier run of this
            // effect; asking again is cheap once it is decoded.
            if (img.getAttribute("src") !== src) {
                ready[i] = false;
                img.src = src;
            }
            img.decode().then(() => {
                if (img.getAttribute("src") !== src) return;
                ready[i] = true;
                wake();
            }, () => {});
        };
        load(WORD_ROLLS, url(t.word));
        const pick = (word: string) => {
            const known = sliderWords.includes(word);
            for (let r = 0; r < WORD_ROLLS; r++) {
                if (known) load(r, url(word, r));
                else ready[r] = false; // a word without stills goes straight to the giant one
            }
        };
        // The word showing now is the likeliest one at scroll start; the rest
        // come once the page is idle, into the cache only.
        const first = currentWord(copy)?.text;
        if (first) pick(first);
        const warm: HTMLImageElement[] = [];
        const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1500));
        const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
        const idleId = idle(() => {
            for (const word of sliderWords) {
                for (let r = 0; r < WORD_ROLLS; r++) {
                    const img = new Image();
                    img.decoding = "async";
                    img.src = url(word, r);
                    warm.push(img);
                }
            }
        });
        const parts = Array.from(copy.querySelectorAll<HTMLElement>("[data-leave]"));
        const strip = copy.querySelector<HTMLElement>(".wrapper");
        // Each still turns and scales about its own hole.
        for (const { key, pose } of STILLS) {
            const img = stillRefs.current[key];
            if (img) img.style.transformOrigin = `${pose.focus[0] * STILL_W}px ${pose.focus[1] * STILL_H}px`;
        }
        // The ring's lid: the orbit still itself, cut to the hole and stacked at
        // its depth, so the cards behind go behind the hole. A static mask.
        const lidR = holeRadius(ORBIT_CAM, STILL_H) * SHADOW_REACH;
        const [lx, ly] = [ORBIT.focus[0] * STILL_W, ORBIT.focus[1] * STILL_H];
        ringLid.style.transformOrigin = `${lx}px ${ly}px`;
        ringLid.style.setProperty("--lid", `radial-gradient(circle at ${lx}px ${ly}px, #000 ${(lidR * 0.84).toFixed(1)}px, transparent ${lidR.toFixed(1)}px)`);
        const shown: Record<string, boolean> = {};

        const readScroll = () => {
            m.raw = -track.getBoundingClientRect().top / m.U;
            const pin = m.raw <= 0 ? "before" : m.raw >= end ? "after" : "during";
            if (stage.dataset.pin !== pin) stage.dataset.pin = pin;
        };

        const frame = (now: number) => {
            raf = 0;
            const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
            last = now;
            let busy = false;

            /* scroll → timeline ------------------------------------------- */
            const goal = clamp(m.raw / INTRO);
            intro = intro === null ? goal : lerp(intro, goal, 1 - Math.exp(-dt / 0.09));
            if (Math.abs(goal - intro) < 0.0004) intro = goal;
            else busy = true;
            const p = intro;

            /* the ring, first: layoutRing reads sizes, and nothing has been
               written yet this frame, so that read costs no extra layout. ---- */
            const x = clamp((m.raw - INTRO) / STEP, 0, n - 1);
            const resting = now - m.scrolledAt > 140;
            const near = resting ? Math.round(x) : Math.floor(x) + ramp(x - Math.floor(x), 0.12, 0.88);
            if (!resting) busy = true;
            const want = m.dragTo ?? near + m.wraps * n;
            if (m.pos === null) m.pos = want;
            else m.pos = lerp(m.pos, want, 1 - Math.exp(-dt / (m.dragTo === null ? 0.13 : 0.04)));
            if (Math.abs(want - m.pos) < 0.0005) m.pos = want;
            else busy = true;
            const front = mod(Math.round(m.pos), n);
            if (front !== m.front) {
                m.front = front;
                setActive(front);
                onIndexChange(front);
            }

            /* the camera -------------------------------------------------- */
            // In, then eased back out to where the word reads, then out to the
            // ring. The desktop falls further and backs out once; on a phone's
            // width the giant word only reads around a smaller hole.
            const fall = ramp(p, 0.03, 0.22);
            // Settled by the hand-off, so the word stills are at their own scale.
            const ease = ramp(p, 0.22, 0.31);
            const back = ramp(p, 0.64, 0.96);
            const cam = mixPose(mixPose(mixPose(WIDE, CLOSE, fall), WORDPOSE, ease), ORBIT_CAM, back);
            // Scaled to cover the whole stage, address bar or not.
            const s0 = stillScale(W, SH);
            const frameH = STILL_H * s0;
            const orbitAt = orbitFrame(W, H, frameH);
            const wideAt = coverAt(WIDE, W, H, s0);
            const closeAt = coverAt(CLOSE, W, H, s0);
            const wordAt = coverAt(WORDPOSE, W, H, s0);
            const travel = ramp(p, 0.02, 0.26);
            const hx = lerp(lerp(lerp(wideAt[0], closeAt[0], travel), wordAt[0], ease), orbitAt.x, back);
            const hy = lerp(lerp(lerp(wideAt[1], closeAt[1], travel), wordAt[1], ease), orbitAt.y, back);
            const radius = holeRadius(cam, frameH);

            const phase = p > 0.93 ? "orbit" : p > 0.6 ? "emerge" : "hero";
            if (m.phase !== phase) {
                m.phase = phase;
                stage.dataset.phase = phase;
            }
            if (phase !== "hero") {
                layoutRing(cardRefs.current, {
                    cam, cx: hx, cy: hy, height: frameH,
                    radius: RING_RADIUS, pos: m.pos, emerge: ramp(p, 0.64, 0.99), slots: n,
                });
            }

            /* the stills -------------------------------------------------- */
            const fade = {
                wide: 1 - ramp(p, 0.13, 0.25),
                close: 1 - ramp(p, 0.28, 0.4),
                plain: 1 - ramp(p, 0.8, 0.95),
                orbit: 1,
            };
            const reach = { wide: 0, close: 0.12, plain: 0.27, orbit: 0.76 };
            /** Turns and scales a still about its hole to stand in for `cam`. */
            const place = (pose: StillPose) =>
                `translate3d(${(hx - pose.focus[0] * STILL_W).toFixed(1)}px, ${(hy - pose.focus[1] * STILL_H).toFixed(1)}px, 0) ` +
                `rotate(${(cam.roll - pose.roll).toFixed(2)}deg) scale(${(s0 * (radius / holeRadius(pose, frameH))).toFixed(4)})`;
            for (const { key, pose } of STILLS) {
                const img = stillRefs.current[key];
                if (!img) continue;
                // On only from just before it is needed until it has faded out.
                const on = p >= reach[key] && fade[key] > 0.001;
                if (shown[key] !== on) {
                    shown[key] = on;
                    img.style.visibility = on ? "" : "hidden";
                }
                if (!on) continue;
                img.style.transform = place(pose);
                img.style.opacity = fade[key].toFixed(3);
            }
            ringLid.style.transform = place(ORBIT);
            ringLid.style.zIndex = String(depthIndex(cam.distance));

            /* the word ---------------------------------------------------- */
            if (p > 0.002 && !slot) {
                const word = currentWord(copy);
                if (word) {
                    const box = stage.getBoundingClientRect();
                    slot = {
                        x: word.rect.left + word.rect.width / 2 - box.left,
                        y: word.rect.top + word.rect.height / 2 - box.top,
                        h: parseFloat(getComputedStyle(copy.querySelector("h1") ?? copy).fontSize),
                    };
                    fillFlyWord(fly, word.text);
                    flyEm = emWidth(word.text);
                    pick(word.text);
                }
                if (strip) strip.style.animationPlayState = "paused";
            } else if (p === 0 && slot) {
                slot = null;
                if (strip) strip.style.animationPlayState = "";
            }
            // The size every word was rendered at, widened as the lens widens
            // this one, so the flat word lands on its lensed letters.
            const font = Math.min(0.34 * STILL_H, (WORD_WIDTH * STILL_W) / wordEm);
            const size = font * s0 * lensSpread((flyEm * font) / 2);
            const flight = ramp(p, 0.03, 0.31);
            // The flat word hands off to its own lensed still as it lands, then
            // that one rolls over to the giant word through the roll stills,
            // as the shader's roll does on desktop. Only decoded stills take
            // part: a missing roll is skipped, and with no still of its own the
            // word hands straight to the giant one.
            // Overlaps the end of the flight on purpose: a flat word sitting
            // over the hole, cut by its shadow, read as misplaced. So the flat
            // word never goes behind the hole: it stays whole and dissolves
            // into its lensed still as it arrives.
            const handoff = ramp(p, 0.3, 0.38);
            const steps: number[] = [];
            for (let i = 0; i <= WORD_ROLLS; i++) if (ready[i]) steps.push(i);
            const along = ramp(p, 0.5, 0.66) * Math.max(0, steps.length - 1);
            const at = Math.min(Math.floor(along), Math.max(0, steps.length - 2));
            const blend = along - at;
            const gone = 1 - ramp(p, 0.8, 0.95);
            bands.forEach((img, i) => {
                if (!img) return;
                const j = steps.indexOf(i);
                // The bands add their light to the plain still, so two of them
                // crossfade with weights that sum to one.
                let o = 0;
                if (slot && j !== -1) {
                    if (j === at) o = steps.length > 1 ? 1 - blend : 1;
                    else if (j === at + 1) o = blend;
                    o *= j === 0 ? handoff : 1;
                } else if (!slot && i === WORD_ROLLS && ready[i]) o = handoff; // scrolled straight past the headline
                o *= gone;
                const on = o > 0.001;
                if (shown[`w${i}`] !== on) {
                    shown[`w${i}`] = on;
                    (img.parentElement as HTMLElement).style.visibility = on ? "" : "hidden";
                }
                if (!on) return;
                (img.parentElement as HTMLElement).style.transform = place(WORDPOSE);
                (img.parentElement as HTMLElement).style.opacity = o.toFixed(3);
            });
            if (slot && handoff < 1) {
                // It feels the hole on the way: blurs, glows, parts its colours
                // and stretches along the pull, so it arrives already deforming.
                poseFlyWord(
                    fly, lerp(slot.x, hx, flight), lerp(slot.y, hy, flight),
                    lerp(slot.h, size, flight) / 200, // .hero-fly is set at 200px
                    flight, pullAngle(slot.x, slot.y, hx, hy, cam.roll, flight),
                    ramp(p, 0.01, 0.05) * (1 - ramp(p, 0.27, 0.34)),
                );
            } else fly.style.opacity = "0";
            if (strip) strip.style.opacity = slot ? String(1 - ramp(p, 0.01, 0.05)) : "";

            /* the headline leaves ----------------------------------------- */
            parts.forEach((part, i) => {
                const out = ramp(p, 0.02 + i * 0.03, 0.2 + i * 0.03);
                part.style.transform = out ? `translate3d(${-60 * out}px, ${-30 * out}px, 0)` : "";
                part.style.opacity = out ? String(1 - out) : "";
                part.style.willChange = out > 0 && out < 1 ? "transform, opacity" : "";
            });
            copy.style.visibility = p > 0.32 ? "hidden" : "";
            if (hintRef.current) hintRef.current.style.opacity = String(1 - ramp(p, 0, 0.05));

            const hudIn = ramp(p, 0.9, 1);
            hud.style.opacity = String(hudIn);
            hud.style.transform = `translate3d(0, ${((1 - hudIn) * 24).toFixed(1)}px, 0)`;
            if (barRef.current) {
                barRef.current.style.transform = `scaleX(${clamp(m.raw / (total - 1)).toFixed(4)})`;
            }

            /* the front slot ---------------------------------------------- */
            const rest = phase === "orbit" && !busy && m.dragTo === null && m.raw > INTRO - 0.5 && m.raw < total - 0.6;
            if (rest !== m.settled) {
                m.settled = rest;
                setSettled(rest);
            }
            if (rest) {
                const card = cardRefs.current[front];
                if (card) {
                    placeSlot(slotRef.current, frontRestRect(
                        { cam, cx: hx, cy: hy, height: frameH, radius: RING_RADIUS },
                        card.offsetWidth, card.offsetHeight,
                    ));
                }
            }

            if (busy && onScreen) raf = requestAnimationFrame(frame);
            else last = 0;
        };

        const wake = () => {
            if (!raf && onScreen) raf = requestAnimationFrame(frame);
        };
        wakeRef.current = wake;

        const onScroll = () => {
            m.scrolledAt = performance.now();
            readScroll();
            wake();
        };
        const onResize = () => {
            // The address bar coming and going only moves the layout (one
            // frame); the scroll unit, and so the track, stays as it was
            // unless the screen itself changed (a rotation).
            const { raw } = m;
            W = stage.offsetWidth;
            SH = stage.offsetHeight;
            H = Math.min(window.innerHeight, SH);
            const u = unit();
            end = (track.offsetHeight - SH) / u;
            if (u !== m.U) {
                m.U = u;
                if (raw > 0 && raw < end) scrollToOffset(raw);
            }
            m.settled = false; // places the front slot again
            readScroll();
            wake();
        };

        const io = new IntersectionObserver(([entry]) => {
            onScreen = entry.isIntersecting;
            if (onScreen) wake();
            else {
                cancelAnimationFrame(raf);
                raf = 0;
                last = 0;
            }
        });
        io.observe(track);
        readScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onResize);
        return () => {
            cancelAnimationFrame(raf);
            cancelIdle(idleId);
            wakeRef.current = () => {};
            io.disconnect();
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("resize", onResize);
        };
    }, [n, onIndexChange, phone.words, scrollToOffset, sliderWords, t.word, total]);

    const frontProject = projects[active];

    return (
        <section
            id="hero"
            ref={trackRef}
            className="hero-track hero-track--phone"
            // The last screen is a large-viewport one: the stage's own height.
            style={{ height: `calc(${(total - 1) * 100}svh + 100lvh)` }}
        >
            <div id="work" className="absolute left-0" style={{ top: `${INTRO * 100}svh` }} />

            <div ref={stageRef} className="hero-stage hero-stage--phone" data-pin="before" data-phase="hero">
                {STILLS.map(({ key }) => (
                    <img
                        key={key}
                        ref={(el) => {
                            stillRefs.current[key] = el;
                        }}
                        src={SRC[key]}
                        alt=""
                        className="hero-still"
                        draggable={false}
                        decoding="async"
                        fetchPriority={key === "wide" ? "high" : "low"}
                        style={key === "wide" ? undefined : { visibility: "hidden" }}
                    />
                ))}

                <div ref={copyRef} className="absolute inset-0">{children}</div>
                {/* Sources are set from the scroll effect, once the word is known. */}
                {Array.from({ length: WORD_ROLLS + 1 }, (_, i) => (
                    <div key={i} className="hero-word" aria-hidden="true" style={{ visibility: "hidden" }}>
                        <img
                            ref={(el) => {
                                wordRefs.current[i] = el;
                            }}
                            alt=""
                            draggable={false}
                            decoding="async"
                            style={{ top: WORD_BAND.y, height: WORD_BAND.h }}
                        />
                    </div>
                ))}
                <span ref={flyRef} className="hero-fly" aria-hidden="true" />
                <p ref={hintRef} className="hero-hint" aria-hidden="true">{phone.hint}</p>

                <div className="orbit-layer" role="group" aria-roledescription="carousel" aria-label={t.region}>
                    <h2 className="sr-only">{showcase.title}</h2>
                    <div ref={ringRef} className="orbit-ring">
                        <div ref={ringLidRef} className="orbit-lid" aria-hidden="true">
                            <img src={SRC.orbit} alt="" draggable={false} decoding="async" />
                        </div>
                        {projects.map((project, index) =>
                            // Only the front and two either side: the rest are
                            // behind the hole or off the screen anyway.
                            Math.abs(ringOffset(index, active, n)) <= 2 ? (
                                <OrbitCard
                                    key={project.id}
                                    project={project}
                                    isFront={index === active}
                                    load={loadCards}
                                    label={index === active ? `${showcase.viewDetails}: ${project.title}` : t.goTo(project.title)}
                                    onSelect={() => (index === active ? onOpen(project) : goTo(index))}
                                    cardRef={(el) => {
                                        cardRefs.current[index] = el;
                                    }}
                                />
                            ) : null
                        )}
                    </div>
                    <div ref={slotRef} className="orbit-front-slot">
                        <TechFloaters technologies={frontProject.technologies ?? []} visible={settled} compact />
                    </div>
                    <div ref={hudRef} className="orbit-hud">
                        <div aria-live={tour.open ? "off" : "polite"}>
                            <ProjectCaption
                                key={frontProject.id}
                                project={frontProject}
                                onViewDetails={onOpen}
                                t={showcase}
                                className="orbit-caption"
                            />
                        </div>
                        <OrbitControls projects={projects} active={active} onGo={(index) => goTo(index)} onStep={step} t={t} />
                    </div>
                    <div className="orbit-links">
                        <a href="/#counter" className="orbit-skip">{t.skip}</a>
                        <OrbitHelp onClick={tour.start} label={tourStrings.help} />
                    </div>
                </div>
                {tour.open && (
                    <OrbitTour
                        slotRef={slotRef}
                        unit={() => cardUnit(window.innerWidth, window.innerHeight)}
                        below={0.54}
                        isPhone={frontProject.category === "mobile"}
                        hasTileNames={false}
                        drag={{ px: drag.stepPx, start: drag.onStart, move: drag.onMove, end: (turned) => drag.onEnd(turned, true) }}
                        onStep={step}
                        onTile={() => {}}
                        turns={turns}
                        inspected={0}
                        onClose={tour.close}
                        t={tourStrings}
                    />
                )}

                <span className="hero-progress" aria-hidden="true"><span ref={barRef} /></span>
            </div>
        </section>
    );
};

export default PhoneStage;
