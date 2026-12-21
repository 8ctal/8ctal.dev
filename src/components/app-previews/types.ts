/**
 * Props every interactive in-phone app recreation receives.
 *
 * The app fills a fixed 390x844 logical box (`h-full w-full`), which the
 * shell scales to the frame. Because of that scale, convert pointer
 * coordinates with `(clientX - rect.left) / rect.width`, never with raw
 * pixel offsets. The shell draws the status bar, the island and the home
 * indicator ABOVE the app: keep content out of the top 54px and controls out
 * of the bottom 30px (see SAFE_TOP / SAFE_BOTTOM).
 */
export interface AppPreviewProps {
    /** True only while this phone is the focused one. Loops, timers and any
     * WebGL context must stop (or not mount) while it's false. */
    active: boolean;
    /** Site language, so in-app copy follows the ES/EN toggle. */
    lang: "es" | "en";
    /** The site's own reduced-motion preference, already resolved. */
    reducedMotion: boolean;
}

export type AppPreviewId = "parchuis" | "tribe" | "gym" | "wallet" | "adipack";

export const SCREEN_WIDTH = 390;
export const SCREEN_HEIGHT = 844;
export const SAFE_TOP = 54;
export const SAFE_BOTTOM = 30;
