import { useCallback, useEffect, useState } from "react";

const KEY = "8ctal:tour:";
/** Tours already shown on this page load, for when localStorage is unavailable. */
const shown = new Set<string>();

function wasSeen(id: string) {
    if (shown.has(id)) return true;
    try {
        return window.localStorage.getItem(KEY + id) !== null;
    } catch {
        return false;
    }
}

function markSeen(id: string) {
    shown.add(id);
    try {
        window.localStorage.setItem(KEY + id, "seen");
    } catch {
        // Private browsing: it may come back on the next visit, no more.
    }
}

type TourOptions = {
    /** What the tour explains is at rest and on screen. */
    ready: boolean;
    /** The visitor got past it on their own (opened a project, used the app):
     *  closes the tour, and keeps it from opening by itself. */
    known: boolean;
};

/** How long the visitor has to have stayed put before the tour opens. */
const DWELL_MS = 900;

/**
 * A guided tour that opens by itself once per browser, the first time what it
 * explains is `ready` and the visitor has stopped there, and again whenever
 * `start` is called.
 */
export function useTour(id: string, { ready, known }: TourOptions) {
    const [open, setOpen] = useState(false);
    const start = useCallback(() => {
        markSeen(id);
        setOpen(true);
    }, [id]);
    const close = useCallback(() => setOpen(false), []);

    useEffect(() => {
        if (!known) return;
        markSeen(id);
        setOpen(false);
    }, [id, known]);

    useEffect(() => {
        if (!ready || open || wasSeen(id)) return undefined;
        let timer = 0;
        const wait = () => {
            clearTimeout(timer);
            timer = window.setTimeout(() => {
                // Never over the menu or a dialog, or in a tab nobody is looking at.
                if (document.hidden || document.querySelector('[aria-modal="true"]:not([aria-hidden="true"])')) wait();
                else start();
            }, DWELL_MS);
        };
        wait();
        window.addEventListener("scroll", wait, { passive: true });
        window.addEventListener("pointerdown", wait, { passive: true });
        return () => {
            clearTimeout(timer);
            window.removeEventListener("scroll", wait);
            window.removeEventListener("pointerdown", wait);
        };
    }, [id, open, ready, start]);

    return { open, start, close };
}
