import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Calendar, ChevronDown } from "lucide-react";

import TimelineLogo from "./TimelineLogo";

/**
 * Ported from ref_components/timeline_02/timeline-02.tsx
 * (https://21st.dev/@shadcnui-blocks/components/timeline-02) — same
 * structure (vertical line, per-entry icon sitting on the line, company row,
 * title, calendar + period, description, tech badges), fed with this site's
 * own localized experience entries instead of the reference's hard-coded
 * `experiences` array, and restyled from shadcn tokens (bg-background,
 * bg-accent, text-muted-foreground, the `secondary` Badge variant) to the
 * project's real black-* / blue-* / white-* / glass-* tokens (see DESIGN.md).
 *
 * Since then it has drifted from the reference on purpose: each entry is a
 * disclosure that shows only the role and the company until its chevron is
 * pressed, and the marker on the line is the company's own round logo
 * rather than a repeated briefcase icon.
 */

/**
 * One entry of `useLanguage().expCards` — i.e. a constants/index.js
 * `expCards` item after Language.jsx's `localize()` has flattened the
 * active language's half (`title`, `employmentType`, `date`, `summary`) onto
 * the shared, language-neutral fields (`id`, `company`, `location`,
 * `logoPath`, `stack`, `images`).
 */
export interface ExperienceEntry {
    id: string;
    company: string;
    title: string;
    date: string;
    summary: string;
    logoPath?: string;
    location?: string;
    employmentType?: string;
    stack?: string[];
    images?: string[];
}

export interface ExperienceTimelineProps {
    entries: ExperienceEntry[];
    /** Already-localized accessible name for an entry's expand button (t.timeline.details). */
    detailsLabel: (title: string, company: string) => string;
    /** Accessible label for the list as a whole. */
    label?: string;
    /** From useMotionPreference(): the logo/ball meeting becomes a plain crossfade. */
    reducedMotion?: boolean;
}

/**
 * Badge — stands in for the reference's shadcn `<Badge variant="secondary">`
 * (ref_components/timeline_02/ui/badge.tsx). That one is a
 * class-variance-authority variant map; only the single `secondary` look is
 * ever used here, so it's a plain styled <span> instead of pulling in cva.
 * Styled per DESIGN.md's Badges/Chips: Slate fill, Signal White text,
 * rounded-full, 1px Graphite border, the smaller `text-xs` tech-badge size.
 */
const Badge = ({ children }: { children: ReactNode }) => (
    <span className="inline-flex items-center rounded-full border border-black-50 bg-black-200 px-2.5 py-0.5 text-xs font-medium text-white-50">
        {children}
    </span>
);

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (v: number) => v * v * (3 - 2 * v);

/**
 * Scroll distance (in px, beyond the point where the two circles would
 * touch) over which a marker gets pocketed into the navbar's 8-ball.
 */
const POCKET_RANGE = 72;

/**
 * Drives everything about the timeline that follows the scroll position,
 * from one passive scroll listener + rAF, writing only transform/opacity:
 *
 * 1. The neon line's fill. It used to be framer-motion's useScroll +
 *    useTransform, but that only recomputed on scroll, so opening or closing
 *    an entry (which changes the list's height without scrolling) left the
 *    fill at a stale length until the next scroll. Here a ResizeObserver on
 *    the list re-runs the same update, so it keeps up frame by frame while a
 *    panel animates. The fill is a full-height element scaled on Y from the
 *    top, which looks identical to growing its height (its gradient is
 *    relative to its own box either way) without relayout.
 *
 * 2. The "pocketing" of the logo markers into the navbar's 8-ball. On phones
 *    (and up to ~1050px, where the max-w-3xl column hasn't moved right yet)
 *    the fixed ball sits at the same x as the markers, so every round logo
 *    used to slide under it and read as two stacked balls. As a marker
 *    approaches, it shrinks, fades and drifts toward the ball's centre, and
 *    is gone before the two circles would touch; the ball does one 360° turn
 *    (so it always ends upright) and a small squash, both pure functions of
 *    the scroll position, so scrolling back up plays it backwards. Whether
 *    it applies at all is decided by geometry, not by a breakpoint: a marker
 *    whose x range doesn't overlap the ball's is left alone. Only markers in
 *    the top part of the viewport are measured (an IntersectionObserver
 *    keeps that set), and nothing runs while the list is off screen. With
 *    reduced motion the marker only fades and the ball stays still.
 */
function useScrollLinkedTimeline(
    listRef: React.RefObject<HTMLOListElement | null>,
    fillRef: React.RefObject<HTMLDivElement | null>,
    entryCount: number,
    reducedMotion: boolean,
) {
    useEffect(() => {
        const list = listRef.current;
        const fill = fillRef.current;
        if (!list || !fill) return;

        const slots = Array.from(list.querySelectorAll<HTMLElement>("[data-marker-slot]"));
        const ballSlot = document.querySelector<HTMLElement>("[data-pocket-ball]");
        const ballImg = ballSlot?.querySelector<HTMLElement>("img") ?? null;

        // Markers currently near the top of the viewport, plus ones that just
        // left that band and still need one last write (a fast fling can skip
        // straight past the frames where they'd have reached 0 or 1).
        const near = new Set<HTMLElement>();
        const dirty = new Set<HTMLElement>();
        const lastProgress = new Map<HTMLElement, number>();
        let ballTouched = false;
        let raf = 0;

        const writeMarker = (slot: HTMLElement, p: number, towardX: number, towardY: number) => {
            if ((lastProgress.get(slot) ?? 0) === p) return;
            lastProgress.set(slot, p);
            const marker = slot.firstElementChild as HTMLElement | null;
            if (!marker) return;
            if (p === 0) {
                marker.style.transform = "";
                marker.style.opacity = "";
                return;
            }
            const e = smoothstep(p);
            marker.style.opacity = String(1 - e);
            marker.style.transform = reducedMotion
                ? ""
                : `translate3d(${towardX * 0.3 * e}px, ${towardY * 0.3 * e}px, 0) scale(${1 - e})`;
        };

        const update = () => {
            raf = 0;
            const vh = window.innerHeight;

            // 1. Line fill — same offsets as the old useScroll call:
            // ["start 75%", "end 60%"].
            const listRect = list.getBoundingClientRect();
            const progress = clamp01((vh * 0.75 - listRect.top) / (vh * 0.15 + listRect.height));
            fill.style.transform = `scaleY(${progress})`;
            fill.style.opacity = String(clamp01(progress / 0.08));

            // 2. Pocketing.
            if (!ballSlot) return;
            const ball = ballSlot.getBoundingClientRect();
            const ballVisible = ball.width > 0;
            const bx = ball.left + ball.width / 2;
            const by = ball.top + ball.height / 2;
            const br = ball.width / 2;

            let spin = 0;
            let gulp = 0;
            const toMeasure = new Set([...near, ...dirty]);
            dirty.clear();
            toMeasure.forEach((slot) => {
                const r = slot.getBoundingClientRect();
                const mr = r.width / 2;
                const dx = r.left + mr - bx;
                const dy = r.top + r.height / 2 - by;
                const touch = br + mr;
                let p = 0;
                if (ballVisible && Math.abs(dx) < touch) {
                    // Vertical centre distance at which the two circles touch.
                    const touchY = Math.sqrt(touch * touch - dx * dx);
                    p = clamp01((touchY + POCKET_RANGE - dy) / POCKET_RANGE);
                }
                writeMarker(slot, p, -dx, -dy);
                if (p > 0 && p < 1) {
                    spin += smoothstep(p) * 360;
                    gulp = Math.max(gulp, Math.sin(Math.PI * p));
                }
            });

            if (!ballImg || reducedMotion) return;
            if (spin === 0 && gulp === 0) {
                if (ballTouched) {
                    ballImg.style.transform = "";
                    ballTouched = false;
                }
                return;
            }
            ballTouched = true;
            // Scale before rotate in the string = squash on the screen's axes
            // (transforms apply right to left), so the ball flattens like a
            // ball instead of skewing into a rotating ellipse.
            ballImg.style.transform = `scale(${1 + 0.06 * gulp}, ${1 - 0.06 * gulp}) rotate(${spin}deg)`;
        };

        const schedule = () => {
            if (!raf) raf = requestAnimationFrame(update);
        };

        const markerObserver = new IntersectionObserver(
            (records) => {
                records.forEach(({ target, isIntersecting }) => {
                    const slot = target as HTMLElement;
                    if (isIntersecting) near.add(slot);
                    else near.delete(slot);
                    dirty.add(slot);
                });
                schedule();
            },
            // From 200px above the viewport down to 60% of its height: the
            // ball lives in the top 100px, so this comfortably covers the
            // pocketing range while ignoring markers further down.
            { rootMargin: "200px 0px -40% 0px" },
        );
        slots.forEach((slot) => markerObserver.observe(slot));

        // Scroll work only while the list is on (or near) screen; one last
        // update on the way out settles the fill at 0 or 1.
        let listening = false;
        const listObserver = new IntersectionObserver(
            ([record]) => {
                if (record.isIntersecting && !listening) {
                    window.addEventListener("scroll", schedule, { passive: true });
                    window.addEventListener("resize", schedule);
                    listening = true;
                } else if (!record.isIntersecting && listening) {
                    window.removeEventListener("scroll", schedule);
                    window.removeEventListener("resize", schedule);
                    listening = false;
                }
                schedule();
            },
            { rootMargin: "50% 0px" },
        );
        listObserver.observe(list);

        // Opening/closing an entry or a language switch changes the list's
        // height without any scroll. Keep the fill and markers in step every
        // frame of that, and once the height settles, have ScrollTrigger
        // re-measure: every trigger further down the page (the entrance
        // animations here and in the following sections) has just moved.
        let refreshTimer = 0;
        let firstResize = true;
        const resizeObserver = new ResizeObserver(() => {
            schedule();
            if (firstResize) {
                firstResize = false;
                return;
            }
            window.clearTimeout(refreshTimer);
            refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 200);
        });
        resizeObserver.observe(list);

        return () => {
            cancelAnimationFrame(raf);
            window.clearTimeout(refreshTimer);
            markerObserver.disconnect();
            listObserver.disconnect();
            resizeObserver.disconnect();
            window.removeEventListener("scroll", schedule);
            window.removeEventListener("resize", schedule);
            slots.forEach((slot) => {
                const marker = slot.firstElementChild as HTMLElement | null;
                if (marker) {
                    marker.style.transform = "";
                    marker.style.opacity = "";
                }
            });
            if (ballImg) ballImg.style.transform = "";
        };
    }, [listRef, fillRef, entryCount, reducedMotion]);
}

const ExperienceTimeline = ({ entries, detailsLabel, label, reducedMotion = false }: ExperienceTimelineProps) => {
    const listRef = useRef<HTMLOListElement>(null);
    const fillRef = useRef<HTMLDivElement>(null);
    // Ids of the open entries; several can be open at once.
    const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());

    useScrollLinkedTimeline(listRef, fillRef, entries.length, reducedMotion);

    const toggle = (id: string) =>
        setOpen((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    // The whole header row is a click target for pointer users; the chevron
    // button inside it is the one real control (keyboard, screen readers).
    // Clicks on the button itself are left to its own handler, and a drag
    // that selected text isn't treated as a click.
    const onRowClick = (id: string) => (event: MouseEvent<HTMLDivElement>) => {
        if ((event.target as Element).closest("button")) return;
        if (window.getSelection()?.toString()) return;
        toggle(id);
    };

    return (
        <div className="mx-auto w-full max-w-3xl">
            <div className="relative ml-4 md:ml-5">
                {/* Timeline line — a dim static track plus the scroll-linked
                    gradient fill on top of it (the site's one sanctioned
                    "spark", see DESIGN.md's "Regla de la Chispa Única").
                    Sits beside the <ol>, not inside it, since an <ol> may
                    only contain <li>s. */}
                <div aria-hidden="true" className="absolute inset-y-0 left-0 w-[2px] -translate-x-1/2">
                    <div className="gradient-track absolute inset-0" />
                    <div
                        ref={fillRef}
                        className="gradient-line absolute inset-0 origin-top"
                        style={{ transform: "scaleY(0)", opacity: 0 }}
                    />
                </div>

                <ol ref={listRef} aria-label={label}>
                    {entries.map(
                        ({ id, company, title, date, summary, logoPath, location, employmentType, stack, images }) => {
                            const isOpen = open.has(id);
                            const panelId = `exp-panel-${id}`;
                            return (
                                <li className="timeline-card relative pb-10 pl-12 last:pb-0 md:pb-14 md:pl-14" key={id}>
                                    {/* Marker on the line: the company's round logo
                                        (TimelineLogo's monogram when there is none or
                                        it fails to load), at the size the old
                                        briefcase circle had. The slot is what gets
                                        measured; the pocketing transform is written
                                        on the disc inside it. Decorative: the company
                                        name is right next to it as text. */}
                                    <div
                                        data-marker-slot
                                        aria-hidden="true"
                                        className="absolute top-0 left-0 size-9 -translate-x-1/2 md:size-10"
                                    >
                                        <div className="size-full overflow-hidden rounded-full bg-black-100 ring-1 ring-glass-border">
                                            <TimelineLogo src={logoPath} alt="" fallbackText={company} />
                                        </div>
                                    </div>

                                    <div className="flex cursor-pointer items-start gap-3" onClick={onRowClick(id)}>
                                        <div className="min-w-0 flex-1">
                                            <h3 className="font-semibold text-xl tracking-[-0.01em] text-white-50 md:text-2xl">
                                                {title}
                                            </h3>
                                            <p className="mt-1 text-sm font-medium text-blue-50 md:text-base">{company}</p>
                                        </div>
                                        <button
                                            type="button"
                                            className="timeline-toggle glass-panel"
                                            aria-expanded={isOpen}
                                            aria-controls={panelId}
                                            aria-label={detailsLabel(title, company)}
                                            onClick={() => toggle(id)}
                                        >
                                            <ChevronDown
                                                aria-hidden="true"
                                                className={`size-5 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`}
                                            />
                                        </button>
                                    </div>

                                    {/* Collapsible part. Height animates with the
                                        grid-template-rows 0fr -> 1fr trick (same as
                                        SkillsToggle); `inert` keeps the hidden content
                                        out of the tab order and the accessibility
                                        tree while closed. */}
                                    <div id={panelId} className={`timeline-panel ${isOpen ? "open" : ""}`} inert={!isOpen}>
                                        <div>
                                            <div className="space-y-3 pt-4">
                                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-blue-50">
                                                    <span className="flex items-center gap-2">
                                                        <Calendar aria-hidden="true" className="size-4 shrink-0" />
                                                        <span>{date}</span>
                                                    </span>
                                                    {(employmentType || location) && (
                                                        <span>{[employmentType, location].filter(Boolean).join(" · ")}</span>
                                                    )}
                                                </div>
                                                <p className="text-pretty text-sm leading-relaxed text-white-50 sm:text-base">
                                                    {summary}
                                                </p>

                                                {/* Optional gallery — inert until an entry in
                                                    constants/index.js's expCards sets `images`. */}
                                                {images && images.length > 0 && (
                                                    <div className="grid grid-cols-2 gap-3 pt-1">
                                                        {images.map((src) => (
                                                            <img
                                                                key={src}
                                                                src={src}
                                                                alt=""
                                                                loading="lazy"
                                                                className="h-32 w-full rounded-xl object-cover md:h-40"
                                                            />
                                                        ))}
                                                    </div>
                                                )}

                                                {stack && stack.length > 0 && (
                                                    <div className="flex flex-wrap gap-2">
                                                        {stack.map((tech) => (
                                                            <Badge key={tech}>{tech}</Badge>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </li>
                            );
                        },
                    )}
                </ol>
            </div>
        </div>
    );
};

export default ExperienceTimeline;
