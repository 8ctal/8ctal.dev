import { useEffect, useRef, useState } from "react";

/**
 * Eases a displayed number towards `target`. Jumps straight there when
 * `instant` (reduced motion, or a phone that isn't the active one), so no
 * frame loop ever runs for a number nobody is watching.
 */
export function useTween(target: number, instant: boolean, from = target, duration = 900) {
    const [value, setValue] = useState(instant ? target : from);
    const valueRef = useRef(value);

    useEffect(() => {
        const start = valueRef.current;
        const set = (next: number) => {
            valueRef.current = next;
            setValue(next);
        };
        if (instant) {
            set(target);
            return undefined;
        }
        if (start === target) return undefined;

        const startedAt = performance.now();
        let frame = requestAnimationFrame(function tick(now) {
            const progress = Math.min(1, Math.max(0, now - startedAt) / duration);
            set(progress === 1 ? target : start + (target - start) * (1 - (1 - progress) ** 3));
            if (progress < 1) frame = requestAnimationFrame(tick);
        });
        return () => cancelAnimationFrame(frame);
    }, [target, instant, duration]);

    return value;
}
