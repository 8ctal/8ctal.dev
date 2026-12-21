import { useEffect, useRef, type RefObject } from "react";

type RingDrag = {
    /** Horizontal travel, in px, that turns the ring by one project. */
    stepPx: () => number;
    onStart: () => void;
    /** Projects turned since the drag began; positive is forward. */
    onMove: (turned: number) => void;
    onEnd: (turned: number) => void;
};

const SLOP = 6;

/**
 * Horizontal drag/swipe on the ring. Vertical movement is never touched: the
 * element carries `touch-action: pan-y`, so the browser keeps scrolling and
 * simply cancels the pointer when a gesture turns out to be a scroll.
 */
export function useRingDrag(ref: RefObject<HTMLElement | null>, handlers: RingDrag) {
    const latest = useRef(handlers);
    useEffect(() => {
        latest.current = handlers;
    });

    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        let id = -1;
        let startX = 0;
        let turned = 0;
        let dragging = false;
        let lastX = 0;
        let lastT = 0;
        let speed = 0; // px per ms, smoothed
        let swallowClick = false;

        const down = (e: PointerEvent) => {
            if (e.button !== 0) return;
            id = e.pointerId;
            startX = lastX = e.clientX;
            lastT = e.timeStamp;
            turned = 0;
            speed = 0;
            dragging = false;
            swallowClick = false;
        };
        const move = (e: PointerEvent) => {
            if (e.pointerId !== id) return;
            const dx = e.clientX - startX;
            if (!dragging) {
                if (Math.abs(dx) < SLOP) return;
                dragging = true;
                swallowClick = true;
                el.setPointerCapture(id);
                latest.current.onStart();
            }
            const dt = Math.max(1, e.timeStamp - lastT);
            speed = speed * 0.6 + ((e.clientX - lastX) / dt) * 0.4;
            lastX = e.clientX;
            lastT = e.timeStamp;
            turned = -dx / latest.current.stepPx();
            latest.current.onMove(turned);
        };
        const up = (e: PointerEvent) => {
            if (e.pointerId !== id) return;
            id = -1;
            if (!dragging) return;
            dragging = false;
            // A flick carries on a little: where it would coast to in 160ms.
            const coast = e.type === "pointerup" ? (-speed * 160) / latest.current.stepPx() : 0;
            latest.current.onEnd(turned + Math.max(-1, Math.min(1, coast)));
        };
        const click = (e: MouseEvent) => {
            if (!swallowClick) return;
            swallowClick = false;
            e.stopPropagation();
            e.preventDefault();
        };

        el.addEventListener("pointerdown", down);
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
        el.addEventListener("click", click, true);
        return () => {
            el.removeEventListener("pointerdown", down);
            el.removeEventListener("pointermove", move);
            el.removeEventListener("pointerup", up);
            el.removeEventListener("pointercancel", up);
            el.removeEventListener("click", click, true);
        };
    }, [ref]);
}
