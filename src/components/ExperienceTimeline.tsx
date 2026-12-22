import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Calendar, ChevronDown } from "lucide-react";

import TimelineLogo from "./TimelineLogo";
import BilliardShot from "./experience/BilliardShot";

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
 * rather than a repeated briefcase icon. The line's fill is drawn by the
 * navbar's 8-ball, shot onto the line and rolled down it with the scroll
 * (see experience/BilliardShot.tsx, which also owns the fill's transform).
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
    /** From useMotionPreference(): no cue, hand or travelling ball, the navbar ball just fades. */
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

const ExperienceTimeline = ({ entries, detailsLabel, label, reducedMotion = false }: ExperienceTimelineProps) => {
    const listRef = useRef<HTMLOListElement>(null);
    const fillRef = useRef<HTMLDivElement>(null);
    // Ids of the open entries; several can be open at once.
    const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());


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

                <BilliardShot
                    listRef={listRef}
                    fillRef={fillRef}
                    reducedMotion={reducedMotion}
                    contentKey={String(entries.length)}
                />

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
                                        measured; the knock when the ball reaches it
                                        is animated on the disc inside it. Decorative:
                                        the company name is right next to it as text. */}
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
