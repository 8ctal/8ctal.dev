import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useLanguage } from "../context/Language";
import { useMotionPreference } from "../context/MotionPreference";
import { lockPageScroll } from "../lib/scrollLock";
import LiveSitePreview from "./LiveSitePreview";

const AppPreviewPhone = lazy(() => import("./app-previews/AppPreviewPhone"));

// Height / width of the phone frame drawing (433 x 882).
const PHONE_RATIO = 882 / 433;

const getPhoneWidth = () => {
    // Stacked above the text on small screens, where the modal scrolls
    // anyway; beside it from md up, where it has to fit the modal's 88vh.
    if (window.innerWidth < 768) return Math.min(280, window.innerWidth - 80);
    return Math.max(200, Math.min(340, Math.floor((window.innerHeight * 0.88 - 48) / PHONE_RATIO)));
};

/** The interactive phone, sized so the modal needs no inner scrolling. */
const PhoneMedia = ({ project }) => {
    const [width, setWidth] = useState(getPhoneWidth);

    useEffect(() => {
        const onResize = () => setWidth(getPhoneWidth());
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    return (
        <Suspense fallback={<div style={{ width, height: width * PHONE_RATIO }} />}>
            <AppPreviewPhone
                app={project.previewApp}
                width={width}
                active
                label={project.title}
                islandColor={project.islandColor}
            />
        </Suspense>
    );
};

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// getClientRects() is empty for anything display:none; `inert` subtrees
// (a phone app's hidden screens) can't take focus either.
const getFocusable = (root) =>
    [...root.querySelectorAll(FOCUSABLE)].filter(
        (el) => el.tabIndex >= 0 && el.getClientRects().length > 0 && !el.closest("[inert]")
    );

/**
 * A floating detail page for one project: dims/blurs the rest of the site
 * behind it and shows the richest media the project has — an interactive
 * phone (`previewApp`), a recorded site preview (`videoPath`), a gif, or
 * just the static screenshot — plus the fuller description, tech stack, and
 * a link out to the live project. Opened from a click on the active card in
 * either CardStack or PhoneCarousel (see ShowcaseSection.jsx).
 *
 * Portalled to <body>, with the same close/focus/scroll-lock conventions as
 * NavBar's mobile overlay: Escape closes it, a click on the backdrop closes
 * it, body scroll is locked while it's open, Tab stays inside it, and it renders even when
 * `project` is null so it can always fade out rather than vanish — the
 * caller just never gets there before `project` is first set.
 */
const ProjectDetailModal = ({ project, onClose }) => {
    const { t } = useLanguage();
    const { reducedMotion } = useMotionPreference();
    const closeButtonRef = useRef(null);
    const dialogRef = useRef(null);
    const isOpen = Boolean(project);

    // The caller passes a new onClose on every render (its carousels keep
    // re-rendering it). Read through a ref so the effect below runs once per
    // opening instead of pulling focus back to the close button each time.
    const onCloseRef = useRef(onClose);
    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        if (!isOpen) return undefined;

        const previousFocus = document.activeElement;
        const unlockScroll = lockPageScroll(dialogRef.current);
        closeButtonRef.current?.focus();

        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                // Escape leaves the player's full screen first, and something
                // inside the phone may have used it (closing its own sheet).
                if (document.fullscreenElement || e.defaultPrevented) return;
                onCloseRef.current();
                return;
            }
            if (e.key !== "Tab" || !dialogRef.current) return;

            // Inside full screen only the player's own controls are visible.
            const items = getFocusable(document.fullscreenElement ?? dialogRef.current);
            if (items.length === 0) return;
            const first = items[0];
            const last = items[items.length - 1];
            const current = document.activeElement;
            // Also covers focus dropped to <body> when a screen inside the
            // phone unmounts the button that was just pressed.
            const outside = !items.includes(current) && !dialogRef.current.contains(current);
            if (e.shiftKey ? outside || current === first : outside || current === last) {
                e.preventDefault();
                (e.shiftKey ? last : first).focus();
            }
        };
        window.addEventListener("keydown", handleKeyDown);

        return () => {
            unlockScroll();
            window.removeEventListener("keydown", handleKeyDown);
            previousFocus?.focus?.({ preventScroll: true });
        };
    }, [isOpen]);

    if (!project) return null;

    const hasVideo = Boolean(project.videoPath);
    const hasGif = !hasVideo && Boolean(project.gifPath);
    const hasLink = project.link && project.link !== "#";

    // Web screenshots are landscape and mobile ones are portrait — one
    // fixed aspect-ratio box cropping both to fit was always going to cut
    // pieces off one of them. Web keeps the media on top the whole width
    // (it's already wide, so full-width top billing is what shows the most
    // of it) with text below; mobile puts the media in a side column,
    // narrower but free to run as tall as the screenshot actually is,
    // alongside the text rather than above it — a portrait screenshot
    // stacked above a paragraph of text would push that text a long way
    // down for no reason.
    const isMobileProject = project.category === "mobile";
    const hasPhone = isMobileProject && Boolean(project.previewApp);
    // A recorded preview gets a wider modal with the text beside it, so the
    // player is large and the description still shows without scrolling.
    const hasSitePreview = !isMobileProject && hasVideo;

    return createPortal(
        <div
            ref={dialogRef}
            // No full-screen blur on phones: it is re-filtered on every frame
            // of the video or app playing on top of it.
            className="fixed inset-0 z-[300] flex items-center justify-center bg-black/85 p-4 md:bg-black/70 md:p-8 md:backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label={project.title}
            onClick={onClose}
        >
            <div
                className={`glass-panel-strong relative flex max-h-[88vh] w-full overflow-hidden rounded-2xl ${
                    hasSitePreview ? "max-w-4xl lg:max-w-7xl" : "max-w-4xl"
                }`}
                onClick={(e) => e.stopPropagation()}
            >
                <button
                    ref={closeButtonRef}
                    type="button"
                    onClick={onClose}
                    aria-label={t.projectModal.close}
                    className="glass-panel absolute right-4 top-4 z-10 flex size-10 items-center justify-center rounded-full text-white-50 transition-colors duration-300 hover:text-white"
                >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                </button>

                {/* Scrolls on its own so the close button above stays put. */}
                <div
                    className={`flex w-full flex-col overflow-y-auto overscroll-contain ${
                        isMobileProject ? "md:flex-row" : ""
                    } ${hasSitePreview ? "lg:flex-row lg:items-center" : ""}`}
                >
                    {/* object-contain, not object-cover: letterboxing beats
                        cropping either shape of screenshot. md:self-start (mobile
                        only) keeps this column from being stretched to match the
                        text column's height, so it's free to size purely off the
                        image's own aspect ratio instead. Web's image gets a
                        max-height so an unusually long full-page screenshot
                        can't dominate the whole modal — mobile deliberately has
                        no such cap, since letting it run "as tall as necessary"
                        is the point of putting it in its own column. */}
                    {hasPhone ? (
                        <div className="flex w-full shrink-0 items-center justify-center px-4 pb-2 pt-16 md:w-[45%] md:py-6">
                            <PhoneMedia key={project.id} project={project} />
                        </div>
                    ) : hasSitePreview ? (
                        <div className="w-full min-w-0 shrink-0 px-3 pt-16 md:px-6 lg:w-auto lg:flex-1 lg:shrink lg:py-6 lg:pr-0">
                            <LiveSitePreview
                                key={project.id}
                                title={project.title}
                                src={project.videoPath}
                                poster={project.posterPath}
                                link={project.link}
                                reducedMotion={reducedMotion}
                                labels={t.livePreview}
                            />
                        </div>
                    ) : (
                        <div
                            className={`relative flex w-full shrink-0 items-center justify-center overflow-hidden bg-black-100 ${
                                isMobileProject ? "md:w-2/5 md:self-start" : ""
                            }`}
                        >
                            {hasVideo ? (
                                <video
                                    src={project.videoPath}
                                    className={`w-full object-contain ${isMobileProject ? "h-auto" : "h-auto max-h-[60vh]"}`}
                                    autoPlay
                                    muted
                                    loop
                                    playsInline
                                />
                            ) : (
                                <img
                                    src={hasGif ? project.gifPath : project.imagePath}
                                    alt={project.title}
                                    className={`w-full object-contain ${isMobileProject ? "h-auto" : "h-auto max-h-[60vh]"}`}
                                    loading="lazy"
                                />
                            )}
                        </div>
                    )}

                    <div
                        className={`flex w-full flex-col gap-5 p-6 md:p-10 ${
                            hasPhone ? "md:w-[55%] md:self-center" : isMobileProject ? "md:w-3/5" : ""
                        } ${hasSitePreview ? "lg:w-[23rem] lg:shrink-0 lg:p-8 lg:pt-16" : ""}`}
                    >
                        <div>
                            <h3 className="text-2xl font-semibold text-white md:text-3xl">{project.title}</h3>
                            {project.subtitle && (
                                <p className="mt-2 text-sm text-blue-50 md:text-base">{project.subtitle}</p>
                            )}
                        </div>

                        <p className="text-white-50 leading-relaxed">{project.description}</p>

                        {project.technologies?.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                                {project.technologies.map((tech) => (
                                    <span
                                        key={tech}
                                        className="rounded-full border border-black-50 bg-black-200 px-3 py-1 text-xs text-white-50"
                                    >
                                        {tech}
                                    </span>
                                ))}
                            </div>
                        )}

                        {hasLink && (
                            <a
                                href={project.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="glass-panel mt-auto inline-flex w-fit items-center gap-2 rounded-lg px-5 py-3 text-sm font-medium text-white-50 transition-colors duration-300 hover:text-white"
                            >
                                {t.projectModal.viewLive}
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M7 17l9.2-9.2M17 17V7H7" />
                                </svg>
                            </a>
                        )}
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default ProjectDetailModal;
