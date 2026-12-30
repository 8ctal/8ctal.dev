import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";

import { lockPageScroll } from "../../lib/scrollLock";
import { createHand, type TourGesture } from "./tourHand";
import { around, cutHole, pickSide, placeCard, scrollToFit, veilPath, type TourSide, type TourTarget } from "./tourLayout";
import "./tour.css";

export type TourStep = {
    id: string;
    title: string;
    /** Two lines at most: the card never changes size. */
    text: string;
    /** What stays sharp and usable, the one the card is about first. Empty
     *  while it isn't on screen yet (the holes then stay where they were). */
    targets: () => TourTarget[];
    /** Sides to try for the card, best first. */
    sides: TourSide[];
    /** The page may scroll to fit the step; when it still doesn't, which end
     *  of it to keep in view. Left out, the page never moves. */
    align?: "start" | "end";
    /** What the hand shows. */
    gesture?: TourGesture;
    /** Any value that changes when the visitor does the thing themselves,
     *  which ticks the step off. */
    signal: number;
    /** Stay on the step once it is ticked off, instead of moving on. */
    linger?: boolean;
    /** A turn of the wheel or a swipe up or down on the part on show: what
     *  would scroll the page, which is locked meanwhile. */
    onScroll?: (by: 1 | -1) => void;
};

export type TourStrings = {
    next: string;
    done: string;
    skip: string;
    step: (n: number, of: number) => string;
};

type GuidedTourProps = {
    steps: TourStep[];
    onClose: () => void;
    reducedMotion: boolean;
    t: TourStrings;
    /** Elements that keep scrolling inside while the page is locked. */
    scrollRoots?: () => (HTMLElement | null)[];
};

/** Before the hand comes in, so the eye finds the card first. */
const HAND_DELAY = 700;
/** From ticking a step off to the next one. */
const MOVE_ON_MS = 1300;
/** Wheel travel that counts as one turn, and the pause after it. */
const WHEEL_STEP = 60;
const WHEEL_REST_MS = 420;
/** Height of a swipe that counts as one turn. */
const SWIPE_STEP = 40;

const near = (a: TourTarget, b: TourTarget) =>
    Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) + Math.abs(a.h - b.h) + Math.abs(a.r - b.r) < 0.6;

/**
 * A guided tour over the live page: everything blurs and dims except the part
 * a step is about, a 3D hand performs the gesture there, and a small card
 * names it. The veil is one element with holes cut by `clip-path`, which also
 * cuts its hit area: the part on show takes the visitor's own clicks and
 * swipes, and nothing else on the page does.
 *
 * One animation loop follows the targets where they are on screen and writes
 * the veil, the frames around the holes, the card and the hand; React only
 * renders the words.
 */
const GuidedTour = ({ steps, onClose, reducedMotion, t, scrollRoots }: GuidedTourProps) => {
    const [at, setAt] = useState({ index: 0, signal: steps[0].signal });
    const step = steps[at.index];
    const isLast = at.index === steps.length - 1;
    const isDone = step.signal !== at.signal;
    const id = useId();

    const veilRef = useRef<HTMLDivElement>(null);
    const frameRefs = useRef<(HTMLDivElement | null)[]>([]);
    const handRef = useRef<HTMLDivElement>(null);
    const cardRef = useRef<HTMLDivElement>(null);
    /** Where everything is drawn now, carried from one step to the next. */
    const view = useRef<{ holes: TourTarget[]; card: { x: number; y: number } | null }>({ holes: [], card: null });

    const latest = useRef({ steps, onClose, isDone, scrollRoots });
    useEffect(() => {
        latest.current = { steps, onClose, isDone, scrollRoots };
    });

    const advance = useCallback(() => {
        if (isLast) latest.current.onClose();
        else setAt({ index: at.index + 1, signal: latest.current.steps[at.index + 1].signal });
    }, [at.index, isLast]);

    // Depends on the signal too: someone still turning the ring isn't rushed on.
    useEffect(() => {
        if (!isDone || step.linger) return undefined;
        const timer = setTimeout(advance, MOVE_ON_MS);
        return () => clearTimeout(timer);
    }, [advance, isDone, step.linger, step.signal]);

    useEffect(() => {
        const card = cardRef.current;
        const previous = document.activeElement;
        const unlock = lockPageScroll([card, ...(latest.current.scrollRoots?.() ?? [])]);
        // The card, not its button: a focus ring on "next" would be the
        // brightest thing on screen.
        card?.focus({ preventScroll: true });
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                latest.current.onClose();
            }
            if (e.key !== "Tab" || !card) return;
            const items = Array.from(card.querySelectorAll("button"));
            const [first, last] = [items[0], items[items.length - 1]];
            const current = document.activeElement;
            const outside = !items.some((item) => item === current);
            if (e.shiftKey ? outside || current === first : outside || current === last) {
                e.preventDefault();
                (e.shiftKey ? last : first).focus();
            }
        };
        window.addEventListener("keydown", onKey, true);
        return () => {
            unlock();
            window.removeEventListener("keydown", onKey, true);
            if (previous instanceof HTMLElement && previous !== document.body) previous.focus({ preventScroll: true });
        };
    }, []);

    useEffect(() => {
        const veil = veilRef.current;
        const card = cardRef.current;
        const handEl = handRef.current;
        if (!veil || !card || !handEl) return undefined;
        const current = () => latest.current.steps[at.index];
        const { gesture } = current();
        const hand = gesture ? createHand(handEl, gesture, performance.now() + HAND_DELAY) : null;
        const size = { x: 0, y: 0, w: card.offsetWidth, h: card.offsetHeight };

        let raf = 0;
        let last = 0;
        let goals: TourTarget[] = [];
        let side: TourSide | null = null;
        let screen = "";
        let drawn = "";

        const frame = (now: number) => {
            raf = requestAnimationFrame(frame);
            const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
            last = now;
            const { targets, sides, align } = current();
            const W = document.documentElement.clientWidth;
            const H = window.innerHeight;
            const v = view.current;

            const found = targets();
            // While the page scrolls the step into place, the holes ride along
            // with it and only ease what is left.
            if (align && found.length) {
                for (const hole of v.holes) {
                    const before = goals.find((goal) => goal.id === hole.id);
                    const after = found.find((goal) => goal.id === hole.id);
                    if (!before || !after) continue;
                    hole.x += after.x - before.x;
                    hole.y += after.y - before.y;
                }
            }
            if (found.length) goals = found;
            if (goals.length) {
                const area = around(goals);
                if (!side || screen !== `${W}x${H}`) {
                    screen = `${W}x${H}`;
                    side = pickSide(sides, area, size, W, H, Boolean(align));
                    if (align) {
                        const by = scrollToFit(side, area, size, H, align);
                        if (Math.abs(by) > 1) window.scrollBy({ top: by, behavior: reducedMotion ? "instant" : "smooth" });
                    }
                }
                const spot = placeCard(side, area, goals[0], size, W, H);
                const k = reducedMotion ? 1 : 1 - Math.exp(-dt / 0.09);
                v.card ??= { ...spot };
                v.card.x += (spot.x - v.card.x) * k;
                v.card.y += (spot.y - v.card.y) * k;

                const wanted = goals.map((goal) => cutHole(goal, side as TourSide, { ...size, ...spot }));
                // The first hole closes in from the whole screen; later ones
                // open from their own middle, and those left behind close there.
                if (!v.holes.length) v.holes = [{ ...wanted[0], x: 0, y: 0, w: W, h: H, r: 0 }];
                for (const goal of wanted) {
                    if (v.holes.some((hole) => hole.id === goal.id)) continue;
                    v.holes.push({ ...goal, x: goal.x + goal.w / 2, y: goal.y + goal.h / 2, w: 0, h: 0 });
                }
                v.holes = v.holes.filter((hole) => {
                    const goal = wanted.find((other) => other.id === hole.id)
                        ?? { ...hole, x: hole.x + hole.w / 2, y: hole.y + hole.h / 2, w: 0, h: 0 };
                    if (near(hole, goal)) Object.assign(hole, goal);
                    else for (const key of ["x", "y", "w", "h", "r"] as const) hole[key] += (goal[key] - hole[key]) * k;
                    return hole.w > 1 || wanted.some((other) => other.id === hole.id);
                });
            }

            const path = veilPath(W, H, v.holes);
            if (path !== drawn) {
                drawn = path;
                veil.style.clipPath = `path(evenodd, "${path}")`;
                frameRefs.current.forEach((el, i) => {
                    if (!el) return;
                    const hole = v.holes[i];
                    el.style.visibility = hole && hole.w > 2 && hole.h > 2 ? "" : "hidden";
                    if (!hole) return;
                    el.style.transform = `translate3d(${hole.x.toFixed(1)}px, ${hole.y.toFixed(1)}px, 0)`;
                    el.style.width = `${hole.w.toFixed(1)}px`;
                    el.style.height = `${hole.h.toFixed(1)}px`;
                    el.style.borderRadius = `${hole.r.toFixed(1)}px`;
                    el.dataset.main = String(hole.id === goals[0]?.id);
                });
            }
            if (v.card) {
                card.style.transform = `translate3d(${v.card.x.toFixed(1)}px, ${v.card.y.toFixed(1)}px, 0)`;
                card.style.visibility = "visible";
            }

            if (latest.current.isDone) hand?.stop();
            else if (reducedMotion) hand?.rest();
            else hand?.frame(now);
        };
        raf = requestAnimationFrame(frame);

        // A press on the part on show: it is the visitor's from here on.
        const onDown = (e: PointerEvent) => {
            if (!(e.target instanceof Node) || card.contains(e.target) || veil.contains(e.target)) return;
            hand?.stop();
        };
        let travel = 0;
        let quietUntil = 0;
        const onWheel = (e: WheelEvent) => {
            const turn = current().onScroll;
            if (!turn || e.ctrlKey || e.timeStamp < quietUntil) return;
            travel += e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
            if (Math.abs(travel) < WHEEL_STEP) return;
            hand?.stop();
            turn(travel > 0 ? 1 : -1);
            travel = 0;
            quietUntil = e.timeStamp + WHEEL_REST_MS;
        };
        let touch: { x: number; y: number } | null = null;
        const onTouchStart = (e: TouchEvent) => {
            const { target } = e;
            const onShow = target instanceof Node && !card.contains(target) && !veil.contains(target);
            touch = onShow && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
        };
        const onTouchEnd = (e: TouchEvent) => {
            const end = e.changedTouches[0];
            if (!touch || !end) return;
            const dx = end.clientX - touch.x;
            const dy = end.clientY - touch.y;
            touch = null;
            if (Math.abs(dy) > SWIPE_STEP && Math.abs(dy) > 1.5 * Math.abs(dx)) current().onScroll?.(dy < 0 ? 1 : -1);
        };
        window.addEventListener("pointerdown", onDown, true);
        window.addEventListener("wheel", onWheel, { passive: true });
        window.addEventListener("touchstart", onTouchStart, { passive: true });
        window.addEventListener("touchend", onTouchEnd, { passive: true });
        return () => {
            cancelAnimationFrame(raf);
            hand?.stop();
            window.removeEventListener("pointerdown", onDown, true);
            window.removeEventListener("wheel", onWheel);
            window.removeEventListener("touchstart", onTouchStart);
            window.removeEventListener("touchend", onTouchEnd);
        };
    }, [at.index, reducedMotion]);

    const onCardKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
        if (e.key === "Enter" && e.target === e.currentTarget) advance();
    };

    return createPortal(
        <div className="tour" data-step={step.id}>
            <div ref={veilRef} className="tour-veil" />
            {[0, 1].map((i) => (
                <div
                    key={i}
                    ref={(el) => {
                        frameRefs.current[i] = el;
                    }}
                    className="tour-frame"
                    aria-hidden="true"
                />
            ))}
            <div ref={handRef} className="tour-hand" aria-hidden="true">
                <img src="/images/tour/hand-point-up.webp" alt="" draggable={false} />
            </div>
            <div
                ref={cardRef}
                className="tour-card glass-panel-strong"
                role="dialog"
                aria-modal="true"
                aria-labelledby={`${id}-title`}
                aria-describedby={`${id}-text`}
                tabIndex={-1}
                onKeyDown={onCardKey}
            >
                <div aria-live="polite">
                    <div key={step.id} className="tour-words">
                        <p className="sr-only">{t.step(at.index + 1, steps.length)}</p>
                        <h3 id={`${id}-title`}>{step.title}</h3>
                        <p id={`${id}-text`} className="tour-text">{step.text}</p>
                    </div>
                </div>
                <span className="tour-check" data-on={isDone} aria-hidden="true">
                    <Check className="size-3.5" strokeWidth={3} />
                </span>
                <div className="tour-foot">
                    <span className="tour-steps" aria-hidden="true">
                        {steps.map(({ id: key }, i) => (
                            <i key={key} data-on={i <= at.index} />
                        ))}
                    </span>
                    {!isLast && (
                        <button type="button" className="tour-skip" onClick={onClose}>{t.skip}</button>
                    )}
                    <button type="button" className="tour-next glass-panel" onClick={advance}>
                        {isLast ? t.done : t.next}
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default GuidedTour;
