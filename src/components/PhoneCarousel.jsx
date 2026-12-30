import * as React from "react";
import { ChevronLeft, ChevronRight, CircleHelp, Hand, Pause, Play } from "lucide-react";

import { useLanguage } from "../context/Language";
import { cn } from "../lib/cn";
import AppPreviewPhone from "./app-previews/AppPreviewPhone";
import PhoneFrame, { PHONE_ASPECT_RATIO } from "./app-previews/ui/PhoneFrame";
import PhonesTour from "./tour/PhonesTour";
import { useTour } from "./tour/useTour";

const MOBILE_BREAKPOINT = 768;
const AUTO_ADVANCE_MS = 5000;

function useIsMobile() {
    // Read synchronously: a wrong first guess would mount the live app at one
    // size and immediately rescale it.
    const [isMobile, setIsMobile] = React.useState(() => window.innerWidth < MOBILE_BREAKPOINT);

    React.useEffect(() => {
        const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
        const onChange = () => setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
        mql.addEventListener("change", onChange);
        onChange();
        return () => mql.removeEventListener("change", onChange);
    }, []);

    return isMobile;
}

/** `near`: within a screen of the viewport, worth loading the app.
 * `visible`: actually on screen, worth running it.
 * `centred`: most of it on screen, worth explaining. */
function useProximity(ref) {
    const [state, setState] = React.useState({ near: false, visible: false, centred: false });

    React.useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        const nearObserver = new IntersectionObserver(
            ([entry]) => setState((prev) => ({ ...prev, near: prev.near || entry.isIntersecting })),
            { rootMargin: "400px 0px" }
        );
        const visibleObserver = new IntersectionObserver(
            ([entry]) => setState((prev) => ({ ...prev, visible: entry.isIntersecting })),
            { threshold: 0.15 }
        );
        const centredObserver = new IntersectionObserver(
            ([entry]) => setState((prev) => ({ ...prev, centred: entry.isIntersecting })),
            { threshold: 0.6 }
        );
        nearObserver.observe(el);
        visibleObserver.observe(el);
        centredObserver.observe(el);
        return () => {
            nearObserver.disconnect();
            visibleObserver.disconnect();
            centredObserver.disconnect();
        };
    }, [ref]);

    return state;
}

/** A small rounded glass icon-button — replaces the shadcn <Button> the
 * reference component used, on the same Liquid Glass language as the mobile
 * nav toggle (see DESIGN.md § Material). */
const CarouselButton = ({ onClick, label, children }) => (
    <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className="glass-panel flex items-center justify-center size-10 rounded-full text-white-50 hover:text-white transition-colors duration-300"
    >
        {children}
    </button>
);

/**
 * An auto-rotating carousel of phones, with previous/next/pause controls
 * below it (not overlapping — see the stage height comment). The centre phone
 * runs a live recreation of the project's app (`project.previewApp`); the side
 * ones only show its still image, so at most two apps are ever mounted (the
 * current one, plus the one that is still sliding away). Projects without a
 * recreation fall back to `imagePath`, which should then be a portrait
 * screenshot close to the screen's 0.4618:1 ratio.
 *
 * There is no swipe-to-change on purpose: gestures inside the live phone
 * belong to the app.
 */
export const PhoneCarousel = ({ projects, className, onChangeIndex, forceReducedMotion = false }) => {
    const { t } = useLanguage();
    const count = projects?.length ?? 0;
    const [{ current, leaving }, setPosition] = React.useState({ current: 0, leaving: null });
    const [isPaused, setIsPaused] = React.useState(false);
    const [isHovering, setIsHovering] = React.useState(false);
    const [isFocused, setIsFocused] = React.useState(false);
    const [hasInteracted, setHasInteracted] = React.useState(false);
    const isMobile = useIsMobile();
    const stageRef = React.useRef(null);
    const controlsRef = React.useRef(null);
    const { near, visible, centred } = useProximity(stageRef);
    // For the guided tour: how many times the visitor has used the app, and
    // has chosen another one.
    const [used, setUsed] = React.useState(0);
    const [chosen, setChosen] = React.useState(0);
    const [knows, setKnows] = React.useState(false);
    const tour = useTour("phones", { ready: centred, known: knows });

    const goTo = React.useCallback(
        (getNext) =>
            setPosition((prev) => {
                const next = (getNext(prev.current) + count) % count;
                return next === prev.current ? prev : { current: next, leaving: prev.current };
            }),
        [count]
    );

    React.useEffect(() => {
        onChangeIndex?.(current);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [current]);

    // Unmount the outgoing app once its slide (700ms) is over.
    React.useEffect(() => {
        if (leaving === null) return undefined;
        const timeout = window.setTimeout(() => setPosition((prev) => ({ ...prev, leaving: null })), 750);
        return () => window.clearTimeout(timeout);
    }, [leaving]);

    React.useEffect(() => {
        if (!visible || isPaused || isHovering || isFocused || forceReducedMotion || count <= 1) return undefined;
        const interval = window.setInterval(() => goTo((index) => index + 1), AUTO_ADVANCE_MS);
        return () => window.clearInterval(interval);
    }, [visible, isPaused, isHovering, isFocused, forceReducedMotion, count, goTo]);

    // The carousel holds still from the tour on: moving by itself would take
    // the app away from someone who has just been shown how to use it.
    React.useEffect(() => {
        if (tour.open) setIsPaused(true);
    }, [tour.open]);

    if (!count) return null;

    // Choosing a phone by hand also ends the auto-advance: it would take the
    // app away from someone who just asked to see it. Only the play button
    // starts it again.
    const choose = (getNext) => {
        setIsPaused(true);
        setChosen((times) => times + 1);
        goTo(getNext);
    };

    const handleAppInteraction = () => {
        setIsPaused(true);
        setHasInteracted(true);
        if (tour.open) setUsed((times) => times + 1);
        else setKnows(true); // no tour needed: they are already playing with it
    };

    const phoneWidth = isMobile ? 280 : 350;
    // The stage is sized to the phone frame's real rendered height (from its
    // own SVG proportions) instead of a guessed fixed pixel value that used
    // to run ~160-200px short — that mismatch was clipping the phone and
    // sitting the controls on top of it instead of below it.
    const phoneHeight = Math.round(phoneWidth * PHONE_ASPECT_RATIO);

    return (
        <div
            role="region"
            className={cn("relative w-full py-6 md:py-10", className)}
            aria-label={t.phoneCarousel.region}
        >
            {/* Stage: overflow-hidden lives here, and only here, so it crops
                the peeking prev/next phones without also clipping the
                controls row below (a sibling, unaffected by this). */}
            <div
                ref={stageRef}
                className="relative flex justify-center w-full overflow-hidden"
                style={{ height: phoneHeight }}
                // Pointer events, not mouse ones: a tap fires a compatibility
                // mouseenter that would leave the carousel "hovered" forever.
                onPointerEnter={(event) => event.pointerType === "mouse" && setIsHovering(true)}
                onPointerLeave={() => setIsHovering(false)}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
            >
                {projects.map((project, index) => {
                    const isActive = index === current;
                    const isPrevious = !isActive && index === (current - 1 + count) % count;
                    const isNext = !isActive && !isPrevious && index === (current + 1) % count;
                    const isSide = isPrevious || isNext;

                    return (
                        <div
                            key={project.id}
                            data-active={isActive}
                            className={cn(
                                "absolute left-1/2 top-0 transition-[transform,opacity] duration-700 ease-in-out",
                                isActive ? "z-20 opacity-100" : isSide ? "z-10 opacity-30 hover:opacity-50" : "opacity-0 pointer-events-none"
                            )}
                            style={{
                                // -50% first to center the phone itself on the
                                // container's midline, then layer the prev/next
                                // offset and scale on top of that anchor.
                                transform: `translateX(-50%) translateX(${isPrevious ? "-60%" : isNext ? "60%" : "0%"}) scale(${isActive ? 1 : 0.9})`,
                            }}
                        >
                            <div
                                inert={!isActive}
                                onPointerDownCapture={handleAppInteraction}
                                onKeyDownCapture={(event) => event.key !== "Tab" && handleAppInteraction()}
                            >
                                {near && (isActive || isSide || index === leaving) ? (
                                    project.previewApp ? (
                                        <AppPreviewPhone
                                            app={project.previewApp}
                                            width={phoneWidth}
                                            active={isActive && visible}
                                            live={isActive || index === leaving}
                                            label={project.title}
                                            islandColor={project.islandColor}
                                        />
                                    ) : (
                                        <PhoneFrame width={phoneWidth} islandColor={project.islandColor}>
                                            <img
                                                src={project.imagePath}
                                                alt={project.title}
                                                draggable={false}
                                                className="absolute inset-0 h-full w-full object-contain bg-[#F5F5F5]"
                                            />
                                        </PhoneFrame>
                                    )
                                ) : (
                                    <PhoneFrame width={phoneWidth} />
                                )}
                            </div>
                            {/* A side phone is one big button. It sits over the
                                inert phone instead of wrapping it, since a
                                button can't contain the app's own controls. */}
                            {isSide && (
                                <button
                                    type="button"
                                    aria-label={t.phoneCarousel.goTo(project.title)}
                                    onClick={() => choose(() => index)}
                                    className="absolute inset-0 rounded-[3.5rem] cursor-pointer"
                                />
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Opens the guided tour. Fixed-height row, so the text changing
                doesn't shift the page. */}
            <div className="mt-5 flex h-8 items-center justify-center">
                <button
                    type="button"
                    onClick={tour.start}
                    className="flex h-full cursor-pointer items-center gap-2 px-3 text-sm font-medium text-white-50 transition-colors duration-300 hover:text-white"
                >
                    {hasInteracted ? (
                        <CircleHelp className="size-4" aria-hidden="true" />
                    ) : (
                        <Hand className="size-4" aria-hidden="true" />
                    )}
                    {hasInteracted ? t.tour.help : t.phoneCarousel.hint}
                </button>
            </div>

            {count > 1 && (
                <div ref={controlsRef} className="mx-auto mt-3 flex w-fit justify-center items-center gap-4">
                    <CarouselButton onClick={() => choose((index) => index - 1)} label={t.phoneCarousel.previous}>
                        <ChevronLeft className="h-5 w-5" />
                    </CarouselButton>
                    <CarouselButton
                        onClick={() => setIsPaused((prev) => !prev)}
                        label={isPaused ? t.carousel.resume : t.carousel.pause}
                    >
                        {isPaused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
                    </CarouselButton>
                    <CarouselButton onClick={() => choose((index) => index + 1)} label={t.phoneCarousel.next}>
                        <ChevronRight className="h-5 w-5" />
                    </CarouselButton>
                </div>
            )}

            {tour.open && (
                <PhonesTour
                    stageRef={stageRef}
                    controlsRef={controlsRef}
                    phoneWidth={phoneWidth}
                    onNext={() => goTo((index) => index + 1)}
                    used={used}
                    chosen={chosen}
                    reducedMotion={forceReducedMotion}
                    onClose={tour.close}
                    t={t.tour}
                />
            )}
        </div>
    );
};

export default PhoneCarousel;
