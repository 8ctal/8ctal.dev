import { useLayoutEffect, useRef, useState } from "react";

import type { Project, ShowcaseStrings } from "./types";

type ProjectCaptionProps = {
    project?: Project;
    onViewDetails?: (project: Project) => void;
    t: ShowcaseStrings;
    className?: string;
    showTech?: boolean;
};

const EMPTY_TECHNOLOGIES: string[] = [];

/** Title, optional tech badges, a "Ver detalles" button and a direct project link. */
const ProjectCaption = ({ project, onViewDetails, t, className = "mt-6", showTech = false }: ProjectCaptionProps) => {
    const tagRowRef = useRef<HTMLDivElement>(null);
    const tagMeasureRef = useRef<HTMLDivElement>(null);
    const technologies = project?.technologies ?? EMPTY_TECHNOLOGIES;
    const [tagLayout, setTagLayout] = useState({ visibleCount: technologies.length, truncateSingle: false });

    useLayoutEffect(() => {
        if (!showTech) return undefined;

        const row = tagRowRef.current;
        const measure = tagMeasureRef.current;
        if (!row || !measure) return undefined;

        const layoutTags = () => {
            const available = row.getBoundingClientRect().width;
            const badges = Array.from(measure.children).slice(0, technologies.length);
            const widths = badges.map((badge) => badge.getBoundingClientRect().width);

            if (widths.length === 0) {
                setTagLayout((current) => current.visibleCount === 0 && !current.truncateSingle
                    ? current
                    : { visibleCount: 0, truncateSingle: false });
                return;
            }

            if (widths.length === 1) {
                const truncateSingle = widths[0] > available;
                setTagLayout((current) => current.visibleCount === 1 && current.truncateSingle === truncateSingle
                    ? current
                    : { visibleCount: 1, truncateSingle });
                return;
            }

            const gap = Number.parseFloat(window.getComputedStyle(measure).columnGap) || 0;
            const moreWidth = measure.lastElementChild?.getBoundingClientRect().width ?? 0;
            const totalWidth = widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1);
            if (totalWidth <= available) {
                setTagLayout((current) => current.visibleCount === widths.length && !current.truncateSingle
                    ? current
                    : { visibleCount: widths.length, truncateSingle: false });
                return;
            }

            let visibleCount = 0;
            let visibleWidth = 0;
            for (let count = 1; count < widths.length; count += 1) {
                visibleWidth += widths[count - 1];
                if (visibleWidth + moreWidth + gap * count > available) break;
                visibleCount = count;
            }
            setTagLayout((current) => current.visibleCount === visibleCount && !current.truncateSingle
                ? current
                : { visibleCount, truncateSingle: false });
        };

        layoutTags();
        const observer = new ResizeObserver(layoutTags);
        observer.observe(row);
        observer.observe(measure);
        return () => observer.disconnect();
    }, [technologies, showTech]);

    if (!project) return null;
    const href = project.link && project.link !== "#" ? project.link : undefined;
    const visibleTechnologies = technologies.slice(0, tagLayout.visibleCount);
    const hiddenTechnologies = technologies.slice(tagLayout.visibleCount);
    const hiddenNames = hiddenTechnologies.join(", ");
    const techBadgeClass = "project-caption-tag bg-black-200 text-white-50 text-xs px-3 py-1 rounded-full border border-blue-50/20";

    return (
        <div className={`text-center ${className}`}>
            <p className="orbit-caption-title text-white font-semibold text-lg">{project.title}</p>
            {showTech && (
                <div ref={tagRowRef} className="project-caption-tags mt-3">
                    {visibleTechnologies.map((tech, index) => (
                        <span
                            key={tech}
                            className={`${techBadgeClass}${tagLayout.truncateSingle && index === 0 ? " project-caption-tag--truncate" : ""}`}
                        >
                            {tech}
                        </span>
                    ))}
                    {hiddenTechnologies.length > 0 && (
                        <span
                            className={techBadgeClass}
                            role="img"
                            aria-label={hiddenNames}
                            title={hiddenNames}
                        >
                            +{hiddenTechnologies.length}
                        </span>
                    )}
                    <div ref={tagMeasureRef} className="project-caption-tags-measure" aria-hidden="true">
                        {technologies.map((tech) => (
                            <span
                                key={tech}
                                className={techBadgeClass}
                            >
                                {tech}
                            </span>
                        ))}
                        <span className={techBadgeClass}>+{technologies.length}</span>
                    </div>
                </div>
            )}
            <div className="mt-4 flex items-center justify-center gap-4">
                <button
                    type="button"
                    onClick={() => onViewDetails?.(project)}
                    className="glass-panel rounded-lg px-4 py-2 text-sm font-medium text-white-50 transition-colors duration-300 hover:text-white"
                >
                    {t.viewDetails}
                </button>
                {href && (
                    <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block text-blue-50 hover:text-white-50 text-sm transition-colors"
                    >
                        {t.viewProject}
                    </a>
                )}
            </div>
        </div>
    );
};

export default ProjectCaption;
