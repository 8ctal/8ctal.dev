import { lazy, type ComponentType, type LazyExoticComponent } from "react";

import type { AppPreviewId, AppPreviewProps } from "./types";

// Each recreation is its own chunk: none of them is worth downloading until
// its phone is actually on screen.
export const appPreviews: Record<AppPreviewId, LazyExoticComponent<ComponentType<AppPreviewProps>>> = {
    parchuis: lazy(() => import("./parchuis/ParchuisApp")),
    tribe: lazy(() => import("./tribe/TribeApp")),
    gym: lazy(() => import("./gym/GymApp")),
    wallet: lazy(() => import("./wallet/WalletApp")),
    adipack: lazy(() => import("./adipack/AdipackApp")),
};

interface AppPreviewMeta {
    /** Colour of the status bar glyphs and home indicator over the app. */
    chrome: "light" | "dark";
    /** Painted behind the app while its chunk loads. */
    background: string;
    /** Screenshot of the recreation's own first screen, per language: what a
     * phone shows while it isn't running the app. */
    still?: Record<AppPreviewProps["lang"], string>;
}

const still = (app: AppPreviewId) => ({
    es: `/images/app-previews/${app}/still-es.webp`,
    en: `/images/app-previews/${app}/still-en.webp`,
});

export const appPreviewMeta: Record<AppPreviewId, AppPreviewMeta> = {
    parchuis: { chrome: "light", background: "#0e0e10", still: still("parchuis") },
    tribe: { chrome: "light", background: "#0e1117", still: still("tribe") },
    gym: { chrome: "light", background: "#02040a", still: still("gym") },
    wallet: { chrome: "dark", background: "#f5f8ff", still: still("wallet") },
    adipack: { chrome: "light", background: "#0b0b1a", still: still("adipack") },
};
