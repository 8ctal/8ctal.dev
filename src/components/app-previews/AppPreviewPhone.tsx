import { Component, Suspense, type ReactNode } from "react";

import { useLanguage } from "../../context/Language";
import { useMotionPreference } from "../../context/MotionPreference";
import { appPreviewMeta, appPreviews } from "./registry";
import type { AppPreviewId, AppPreviewProps } from "./types";
import PhoneFrame from "./ui/PhoneFrame";

export interface AppPreviewPhoneProps {
    app: AppPreviewId;
    /** Rendered width of the phone frame, in CSS pixels. */
    width: number;
    active: boolean;
    /** Accessible name, normally the project's title. */
    label: string;
    islandColor?: string;
    className?: string;
    /** Set to false to show only the app's still image, without loading or
     * mounting the app at all (the carousel's side phones). An app with no
     * still in the registry is mounted anyway, inactive. */
    live?: boolean;
}

// Both contexts live in .jsx files whose `createContext(null)` infers a null
// type, so the one field needed from each is typed here.
const useSiteLanguage = useLanguage as unknown as () => { language: AppPreviewProps["lang"] };
const useSiteMotion = useMotionPreference as unknown as () => { reducedMotion: boolean };

/** A broken or undownloadable app must never take the section down with it:
 * the phone falls back to its still image. */
class PreviewBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        return this.state.failed ? this.props.fallback : this.props.children;
    }
}

const StatusBar = ({ color }: { color: string }) => (
    <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-40 flex h-[54px] items-center justify-between pl-[38px] pr-[30px] pt-[4px]"
        style={{ color }}
    >
        <span className="text-[17px] font-semibold tracking-[-0.01em]">9:41</span>
        <span className="flex items-center gap-[6px]">
            <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor">
                <rect x="0" y="8" width="3" height="4" rx="1" />
                <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
                <rect x="10" y="3" width="3" height="9" rx="1" />
                <rect x="15" y="0" width="3" height="12" rx="1" />
            </svg>
            <svg width="17" height="12" viewBox="0 0 17 12" fill="currentColor">
                <path d="M8.5 2.4c2.3 0 4.5.9 6.1 2.5.1.1.3.1.4 0l1.2-1.2c.1-.1.1-.3 0-.5a11 11 0 0 0-15.4 0c-.1.2-.1.4 0 .5L2 4.9c.1.1.3.1.4 0A8.8 8.8 0 0 1 8.5 2.4Z" />
                <path d="M8.5 6.3c1.3 0 2.5.5 3.4 1.3.1.1.3.1.4 0l1.2-1.2c.2-.1.2-.3 0-.5a7.3 7.3 0 0 0-10 0c-.2.2-.2.4 0 .5l1.2 1.2c.1.1.3.1.4 0 .9-.8 2.1-1.3 3.4-1.3Z" />
                <path d="M10.8 8.9c.2-.1.2-.3 0-.5a3.6 3.6 0 0 0-4.6 0c-.2.2-.2.4 0 .5l2.1 2.1c.1.1.3.1.4 0l2.1-2.1Z" />
            </svg>
            <svg width="27" height="13" viewBox="0 0 27 13" fill="none">
                <rect x=".5" y=".5" width="23" height="12" rx="3.8" stroke="currentColor" strokeOpacity=".4" />
                <rect x="2" y="2" width="20" height="9" rx="2.5" fill="currentColor" />
                <path d="M25 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2Z" fill="currentColor" fillOpacity=".45" />
            </svg>
        </span>
    </div>
);

/**
 * An iPhone running one of the interactive app recreations. The app itself
 * is a lazy chunk; the shell only owns the frame, the system chrome drawn
 * over it, and what the app is told about the outside world.
 */
const AppPreviewPhone = ({ app, width, active, label, islandColor, className, live = true }: AppPreviewPhoneProps) => {
    const { language } = useSiteLanguage();
    const { reducedMotion } = useSiteMotion();

    const App = appPreviews[app];
    const { chrome, background, still } = appPreviewMeta[app];
    const chromeColor = chrome === "dark" ? "#0b1030" : "#fff";

    const stillImage = still ? (
        <img
            src={still[language]}
            alt=""
            draggable={false}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
            // Not captured yet, or offline: leave the plain background.
            onError={(event) => {
                event.currentTarget.style.visibility = "hidden";
            }}
        />
    ) : null;

    return (
        <div role="group" aria-label={label} className={className} style={{ width }}>
            <PhoneFrame width={width} islandColor={islandColor} screenColor={background}>
                {/* `inert` covers clicks, focus and the accessibility tree in
                    one go; pointer-events alone would leave it tabbable. */}
                <div
                    inert={!active}
                    className="absolute inset-0 select-none overflow-hidden text-left"
                    style={{ background, pointerEvents: active ? "auto" : "none" }}
                >
                    {live || !still ? (
                        <PreviewBoundary key={app} fallback={stillImage}>
                            <Suspense fallback={stillImage}>
                                <App active={active} lang={language} reducedMotion={reducedMotion} />
                            </Suspense>
                        </PreviewBoundary>
                    ) : (
                        stillImage
                    )}
                </div>
                <StatusBar color={chromeColor} />
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-[8px] left-1/2 z-40 h-[5px] w-[134px] -translate-x-1/2 rounded-full"
                    style={{ background: chromeColor, opacity: chrome === "dark" ? 0.3 : 0.75 }}
                />
            </PhoneFrame>
        </div>
    );
};

export default AppPreviewPhone;
