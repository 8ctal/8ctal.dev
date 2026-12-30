import { type RefObject } from "react";

import GuidedTour, { type TourStep, type TourStrings } from "./GuidedTour";
import type { TourTarget } from "./tourLayout";

type TourWords = { title: string; mouse: string; touch: string };

type PhonesTourProps = {
    /** The carousel's stage; the phone in the middle carries `data-active`. */
    stageRef: RefObject<HTMLElement | null>;
    /** The previous / pause / next row. */
    controlsRef: RefObject<HTMLElement | null>;
    phoneWidth: number;
    /** Moves on one phone without counting as the visitor's choice. */
    onNext: () => void;
    /** Counts of what the visitor has done, each going up by one. */
    used: number;
    chosen: number;
    reducedMotion: boolean;
    onClose: () => void;
    t: TourStrings & { phones: { use: TourWords; change: TourWords } };
};

const middle = (el: Element) => {
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};

/** The guided tour of the phone carousel: use the app, then switch apps. */
const PhonesTour = ({ stageRef, controlsRef, phoneWidth, onNext, used, chosen, reducedMotion, onClose, t }: PhonesTourProps) => {
    const by = window.matchMedia("(hover: none)").matches ? "touch" : "mouse";

    /** The phone's place in the stage, not the phone: that one slides away. */
    const phone = (): TourTarget[] => {
        const rect = stageRef.current?.getBoundingClientRect();
        if (!rect) return [];
        return [{
            id: "phone",
            x: rect.left + rect.width / 2 - phoneWidth / 2 - 6,
            y: rect.top - 6,
            w: phoneWidth + 12,
            h: rect.height + 12,
            r: phoneWidth * 0.17 + 6,
        }];
    };
    const controls = (): TourTarget[] => {
        const rect = controlsRef.current?.getBoundingClientRect();
        if (!rect) return [];
        return [{ id: "controls", x: rect.left - 10, y: rect.top - 10, w: rect.width + 20, h: rect.height + 20, r: 40 }];
    };

    /** Something in the app worth pressing: a `data-tour-tap` button the visitor
     *  could press right now, other than the one already chosen. */
    const tappable = (i: number) => {
        const free = Array.from(stageRef.current?.querySelectorAll<HTMLElement>('[data-active="true"] [data-tour-tap]') ?? [])
            .filter((el) => {
                if (el.matches('[aria-current="page"], [aria-pressed="true"]')) return false;
                const { x, y } = middle(el);
                return el.contains(document.elementFromPoint(x, y));
            });
        return free.length ? free[i % free.length] : null;
    };

    const steps: TourStep[] = [
        {
            id: "use",
            title: t.phones.use.title,
            text: t.phones.use[by],
            targets: phone,
            sides: ["right", "below"],
            align: "start",
            signal: used,
            // Whoever starts playing with the app decides when to go on.
            linger: true,
            gesture: {
                kind: "visit",
                press: true,
                stay: 1700,
                next: (i) => {
                    const el = tappable(i);
                    return el && { at: middle(el), act: () => el.click() };
                },
            },
        },
        {
            id: "change",
            title: t.phones.change.title,
            text: t.phones.change[by],
            targets: () => [...controls(), ...phone()],
            sides: ["right", "below"],
            align: "end",
            signal: chosen,
            gesture: {
                kind: "visit",
                press: true,
                stay: 2100,
                next: () => {
                    const next = controlsRef.current?.lastElementChild;
                    return next ? { at: middle(next), act: onNext } : null;
                },
            },
        },
    ];

    return (
        <GuidedTour
            steps={steps}
            onClose={onClose}
            reducedMotion={reducedMotion}
            t={t}
            scrollRoots={() => [stageRef.current]}
        />
    );
};

export default PhonesTour;
