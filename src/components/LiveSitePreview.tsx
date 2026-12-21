import { useEffect, useRef, useState } from "react";
import { Maximize, Minimize, Pause, Play } from "lucide-react";

export interface LiveSitePreviewLabels {
    /** Visible badge. Must say that this is a recording, not an embed. */
    badge: string;
    play: string;
    pause: string;
    seek: string;
    enterFullscreen: string;
    exitFullscreen: string;
    /** Accessible name of the video, built from the project title. */
    video: (title: string) => string;
}

export interface LiveSitePreviewProps {
    title: string;
    src: string;
    poster?: string;
    /** The project's public link; its domain fills the address pill. */
    link?: string;
    reducedMotion: boolean;
    labels: LiveSitePreviewLabels;
}

/** iPhone Safari has no element fullscreen, only this on the <video>. */
type IOSVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

const getDomain = (link: string | undefined, fallback: string) => {
    if (!link || link === "#") return fallback;
    try {
        return new URL(link).hostname.replace(/^www\./, "");
    } catch {
        return fallback;
    }
};

const controlClass =
    "flex size-10 shrink-0 items-center justify-center rounded-full text-white-50 transition-colors duration-300 hover:text-white focus-visible:outline-2 focus-visible:outline-white-50";

/**
 * A recorded walkthrough of a web project inside a minimal browser window.
 * Only mounted while the project modal is open, so nothing is downloaded
 * before that; with reduced motion it waits on its poster for a click.
 */
const LiveSitePreview = ({ title, src, poster, link, reducedMotion, labels }: LiveSitePreviewProps) => {
    const frameRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const barRef = useRef<HTMLDivElement>(null);
    const seekRef = useRef<HTMLInputElement>(null);
    // What the visitor wants, as opposed to what the video is doing right
    // now: a pause caused by scrolling away must not undo their choice.
    const wantsPlayRef = useRef(!reducedMotion);
    const [playing, setPlaying] = useState(false);
    const [fullscreen, setFullscreen] = useState(false);

    // Plays only while on screen: on phones the modal scrolls past the
    // player, and decoding video nobody sees costs battery.
    useEffect(() => {
        const video = videoRef.current;
        if (!video) return undefined;
        wantsPlayRef.current = !reducedMotion;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (!entry.isIntersecting) video.pause();
                // Rejects when the browser blocks autoplay (e.g. iOS low
                // power mode): the poster and play button remain.
                else if (wantsPlayRef.current) video.play().catch(() => {});
            },
            { threshold: 0.15 },
        );
        observer.observe(video);
        return () => {
            observer.disconnect();
            video.pause();
        };
    }, [src, reducedMotion]);

    useEffect(() => {
        const sync = () => setFullscreen(document.fullscreenElement === frameRef.current);
        document.addEventListener("fullscreenchange", sync);
        return () => document.removeEventListener("fullscreenchange", sync);
    }, []);

    const togglePlay = () => {
        const video = videoRef.current;
        if (!video) return;
        wantsPlayRef.current = video.paused;
        if (video.paused) video.play().catch(() => {});
        else video.pause();
    };

    const toggleFullscreen = () => {
        const frame = frameRef.current;
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else if (frame?.requestFullscreen) frame.requestFullscreen().catch(() => {});
        else (videoRef.current as IOSVideo | null)?.webkitEnterFullscreen?.();
    };

    // Written straight to the DOM: timeupdate fires several times a second
    // and nothing else depends on the position.
    const showProgress = () => {
        const video = videoRef.current;
        if (!video?.duration) return;
        const progress = video.currentTime / video.duration;
        if (barRef.current) barRef.current.style.transform = `scaleX(${progress})`;
        if (seekRef.current) seekRef.current.value = String(Math.round(progress * 100));
    };

    const seek = (percent: number) => {
        const video = videoRef.current;
        if (!video?.duration) return;
        video.currentTime = (percent / 100) * video.duration;
        showProgress();
    };

    return (
        <div
            ref={frameRef}
            className={`flex w-full flex-col overflow-hidden bg-black-100 ${
                fullscreen ? "h-full" : "glass-edge rounded-xl"
            }`}
        >
            <div className="flex shrink-0 items-center gap-3 border-b border-glass-border bg-glass-100 px-4 py-2.5">
                <div aria-hidden="true" className="flex gap-1.5">
                    <span className="size-2.5 rounded-full bg-glass-border-strong" />
                    <span className="size-2.5 rounded-full bg-glass-border-strong" />
                    <span className="size-2.5 rounded-full bg-glass-border-strong" />
                </div>
                <div className="mx-auto min-w-0 max-w-sm flex-1 truncate rounded-full border border-glass-border bg-glass-100 px-4 py-1 text-center text-xs text-blue-50">
                    {getDomain(link, title)}
                </div>
                {/* Balances the dots so the pill sits in the true centre. */}
                <span aria-hidden="true" className="w-[42px] shrink-0 max-sm:hidden" />
            </div>

            <video
                ref={videoRef}
                src={src}
                poster={poster}
                aria-label={labels.video(title)}
                className={`block w-full cursor-pointer object-contain ${fullscreen ? "min-h-0 flex-1" : "h-auto"}`}
                preload={reducedMotion ? "none" : "auto"}
                muted
                loop
                playsInline
                onClick={togglePlay}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onTimeUpdate={showProgress}
            />

            <div className="flex shrink-0 items-center gap-2 border-t border-glass-border bg-glass-100 px-2 py-1">
                <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={playing ? labels.pause : labels.play}
                    className={controlClass}
                >
                    {playing ? <Pause aria-hidden="true" className="size-4" /> : <Play aria-hidden="true" className="size-4" />}
                </button>

                {/* A native range (invisible, but taller than the bar) keeps
                    seeking accessible by keyboard and touch. */}
                <div className="relative flex h-10 min-w-0 flex-1 items-center rounded-md focus-within:outline-white-50 has-[:focus-visible]:outline-2">
                    <div aria-hidden="true" className="h-0.5 w-full overflow-hidden rounded-full bg-glass-border">
                        <div ref={barRef} className="h-full origin-left bg-white-50" style={{ transform: "scaleX(0)" }} />
                    </div>
                    <input
                        ref={seekRef}
                        type="range"
                        min={0}
                        max={100}
                        defaultValue={0}
                        aria-label={labels.seek}
                        onChange={(event) => seek(Number(event.target.value))}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                </div>

                <span className="shrink-0 px-2 text-xs text-blue-50">{labels.badge}</span>

                <button
                    type="button"
                    onClick={toggleFullscreen}
                    aria-label={fullscreen ? labels.exitFullscreen : labels.enterFullscreen}
                    className={controlClass}
                >
                    {fullscreen ? (
                        <Minimize aria-hidden="true" className="size-4" />
                    ) : (
                        <Maximize aria-hidden="true" className="size-4" />
                    )}
                </button>
            </div>
        </div>
    );
};

export default LiveSitePreview;
