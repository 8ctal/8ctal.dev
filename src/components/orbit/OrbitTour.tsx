import { type RefObject } from "react";
import { CircleHelp } from "lucide-react";

import GuidedTour, { type TourStep } from "../tour/GuidedTour";
import { around, type TourTarget } from "../tour/tourLayout";
import type { OrbitTourStrings } from "./types";

export type OrbitTourProps = {
    /** The .orbit-front-slot: the front card's resting box, with its tiles. */
    slotRef: RefObject<HTMLElement | null>;
    /** Width of a web card in front, in px: what the ring's size is measured in. */
    unit: () => number;
    /** How far under the middle of the front card the ring's window reaches, in units. */
    below: number;
    /** Whether the project in front is shown as a phone. */
    isPhone: boolean;
    /** The tiles open their names: everywhere but on phones, where the names
     *  are written under them. */
    hasTileNames: boolean;
    /** Turns the ring as a drag would, without counting as the visitor's. */
    drag: { px: () => number; start: () => void; move: (turned: number) => void; end: (turned: number) => void };
    onStep: (by: 1 | -1) => void;
    /** Shows a tile's name, as if pointed at. */
    onTile: (index: number | null) => void;
    /** Counts of what the visitor has done, each going up by one. */
    turns: number;
    inspected: number;
    /** The section scrolls with the page, so the tour may move it into place. */
    scrolls?: boolean;
    reducedMotion?: boolean;
    onClose: () => void;
    t: OrbitTourStrings;
};

const middle = (b: { left: number; top: number; width: number; height: number }) =>
    ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });

/** The guided tour of the project ring: turn it, read its tiles, open a project. */
const OrbitTour = ({
    slotRef, unit, below, isPhone, hasTileNames, drag, onStep, onTile, turns, inspected,
    scrolls = false, reducedMotion = false, onClose, t,
}: OrbitTourProps) => {
    const by = window.matchMedia("(hover: none)").matches ? "touch" : "mouse";
    const align = scrolls ? "start" : undefined;

    const slot = () => {
        const rect = slotRef.current?.getBoundingClientRect();
        return rect && rect.width > 0 ? rect : null;
    };
    const hits = () => Array.from(slotRef.current?.querySelectorAll(".tf-root.is-in .tf-hit") ?? []);

    /** The front of the ring, edge to edge. The same window whatever the
     *  project in front, so it holds still while the ring turns in it. */
    const ring = (): TourTarget[] => {
        const rect = slot();
        if (!rect) return [];
        const u = unit();
        const { y } = middle(rect);
        const w = document.documentElement.clientWidth;
        return [{ id: "orbit", x: 8, y: y - 0.64 * u, w: w - 16, h: (0.64 + below) * u, r: 28 }];
    };
    const front = (): TourTarget[] => {
        const rect = slot();
        if (!rect) return [];
        return [{ id: "orbit", x: rect.left - 8, y: rect.top - 8, w: rect.width + 16, h: rect.height + 16, r: isPhone ? 34 : 24 }];
    };
    const tiles = (): TourTarget[] => {
        const slots = Array.from(slotRef.current?.querySelectorAll(".tf-root.is-in .tf-slot") ?? []);
        if (!slots.length) return [];
        const box = around(slots.map((el) => {
            const { left: x, top: y, width: w, height: h } = el.getBoundingClientRect();
            return { x, y, w, h };
        }));
        // Room for the names, which open above the tiles.
        const y = Math.max(box.y - 36, 0);
        return [{ id: "orbit", x: box.x - 16, y, w: box.w + 32, h: box.y + box.h + 2 - y, r: 28 }];
    };

    const steps: TourStep[] = [
        {
            id: "turn",
            title: t.orbit.turn.title,
            text: t.orbit.turn[by],
            targets: ring,
            sides: ["above", "below"],
            align,
            signal: turns,
            onScroll: onStep,
            gesture: {
                kind: "drag",
                at: () => {
                    const rect = slot();
                    return rect && middle(rect);
                },
                dx: () => -drag.px(),
                start: drag.start,
                move: drag.move,
                end: drag.end,
            },
        },
        ...(hasTileNames ? [{
            id: "tech",
            title: t.orbit.tech.title,
            text: t.orbit.tech[by],
            targets: tiles,
            sides: ["right", "left", "below", "above"],
            align,
            signal: inspected,
            gesture: {
                kind: "visit",
                press: by === "touch",
                stay: 900,
                next: (i) => {
                    const hit = hits()[i];
                    return hit ? { at: middle(hit.getBoundingClientRect()), act: () => onTile(i) } : null;
                },
                leave: () => onTile(null),
            },
        } satisfies TourStep] : []),
        {
            id: "open",
            title: t.orbit.open.title,
            text: t.orbit.open[by],
            targets: front,
            sides: ["above", "below", "right"],
            align,
            // Opening it closes the tour (see useTour's `known`).
            signal: 0,
            gesture: {
                kind: "visit",
                press: true,
                stay: 700,
                next: (i) => {
                    const rect = i === 0 ? slot() : null;
                    return rect && { at: middle(rect) };
                },
            },
        },
    ];

    return <GuidedTour steps={steps} onClose={onClose} reducedMotion={reducedMotion} t={t} />;
};

/** The small "?" that opens the tour again. */
export const OrbitHelp = ({ onClick, label }: { onClick: () => void; label: string }) => (
    <button type="button" className="orbit-help" aria-label={label} title={label} onClick={onClick}>
        <CircleHelp className="size-5" strokeWidth={1.75} aria-hidden="true" />
    </button>
);

export default OrbitTour;
