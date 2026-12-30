// The tour's 3D hand: performs a step's gesture over the page, over and over,
// and calls back at the moments the page itself should respond, so the visitor
// sees the real thing move, not a drawing of it.

type Point = { x: number; y: number };

export type TourGesture =
    /** Presses, drags sideways and lets go. */
    | {
        kind: "drag";
        /** Middle of the stroke; null while there is nothing to drag yet. */
        at: () => Point | null;
        /** Length of the stroke in px; negative goes left. */
        dx: () => number;
        start: () => void;
        /** How much of the stroke is done, 0 to 1. */
        move: (t: number) => void;
        /** Always follows start(), even when the gesture is cut short. */
        end: (t: number) => void;
    }
    /** Goes from one point to the next, pressing or only pointing at each. */
    | {
        kind: "visit";
        press: boolean;
        /** Time on each point, in ms. */
        stay: number;
        /** The i-th stop of the round; null when there are no more (or none yet). */
        next: (i: number) => { at: Point; act?: () => void } | null;
        /** The round is over or was cut short. */
        leave?: () => void;
    };

/** Where the fingertip is in hand-point-up.webp, as fractions of its size. */
const TIP = { x: 0.387, y: 0.066 };

const ease = (t: number) => {
    const v = Math.max(0, Math.min(1, t));
    return v * v * (3 - 2 * v);
};

/**
 * Plays `gesture` on the hand element from the caller's animation loop.
 * `el` is the hand's box, whose CSS size is the picture's; `data-press` on it
 * shows the touch mark under the finger.
 */
export function createHand(el: HTMLElement, gesture: TourGesture, startsAt: number) {
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let stopped = false;
    let t0 = startsAt;
    // drag
    let mid: Point | null = null;
    let stroke = 0;
    let dragging = false;
    // visit
    let stop = 0;
    let from: Point | null = null;
    let to: ReturnType<Extract<TourGesture, { kind: "visit" }>["next"]> = null;
    let acted = false;

    const show = (x: number, y: number, opacity: number, pressed: boolean) => {
        el.style.transform = `translate3d(${(x - w * TIP.x).toFixed(1)}px, ${(y - h * TIP.y).toFixed(1)}px, 0)`;
        el.style.opacity = opacity.toFixed(3);
        if (el.dataset.press !== String(pressed)) el.dataset.press = String(pressed);
    };
    const hide = () => {
        el.style.opacity = "0";
        el.dataset.press = "false";
    };

    const drag = (g: Extract<TourGesture, { kind: "drag" }>, now: number) => {
        if (!mid) {
            mid = g.at();
            if (!mid) {
                t0 = now;
                return hide();
            }
            stroke = g.dx();
        }
        const t = now - t0;
        const along = ease((t - 650) / 950);
        if (t >= 650 && t < 1600) {
            if (!dragging) g.start();
            dragging = true;
            g.move(along);
        } else if (dragging) {
            dragging = false;
            g.end(1);
        }
        const come = ease(t / 420);
        const go = ease((t - 1720) / 380);
        show(
            mid.x + stroke * (along - 0.5) + (1 - come) * 26,
            mid.y + (1 - come) * 40 + go * 24,
            come * (1 - go), t > 480 && t < 1680,
        );
        if (t > 3300) {
            t0 = now;
            mid = null; // measured again: the front card may have changed shape
        }
    };

    const visit = (g: Extract<TourGesture, { kind: "visit" }>, now: number) => {
        if (!to) {
            if (now < t0) return;
            to = g.next(stop);
            if (!to) {
                hide();
                if (stop) g.leave?.();
                t0 = now + (stop ? 800 : 250);
                stop = 0;
                from = null;
                return;
            }
            t0 = now;
            acted = false;
        }
        const t = now - t0;
        const come = ease(t / 520);
        const x = from ? from.x + (to.at.x - from.x) * come : to.at.x + (1 - come) * 26;
        const y = from ? from.y + (to.at.y - from.y) * come : to.at.y + (1 - come) * 40;
        show(x, y, from ? 1 : come, g.press && t > 560 && t < 780);
        if (!acted && t > (g.press ? 660 : 420)) {
            acted = true;
            to.act?.();
        }
        if (t > 660 + g.stay) {
            from = to.at;
            to = null;
            t0 = now;
            stop += 1;
        }
    };

    return {
        frame(now: number) {
            if (stopped || now < startsAt) return;
            if (gesture.kind === "drag") drag(gesture, now);
            else visit(gesture, now);
        },
        /** With motion reduced: the hand rests on its first point. Pointing at
         *  something still shows what that does; nothing is dragged or pressed. */
        rest() {
            if (stopped) return;
            const first = gesture.kind === "drag" ? null : gesture.next(0);
            const at = gesture.kind === "drag" ? gesture.at() : first?.at;
            if (!at) return hide();
            show(at.x, at.y, 1, gesture.kind === "drag" || gesture.press);
            if (first && !acted && gesture.kind === "visit" && !gesture.press) {
                acted = true;
                first.act?.();
            }
        },
        /** The visitor takes over, or the step is done. */
        stop() {
            if (stopped) return;
            stopped = true;
            if (gesture.kind === "drag" && dragging) gesture.end(ease((performance.now() - t0 - 650) / 950));
            if (gesture.kind === "visit") gesture.leave?.();
            hide();
        },
    };
}
