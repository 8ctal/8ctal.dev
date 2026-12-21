import { ChevronLeft, ChevronRight } from "lucide-react";

import type { OrbitStrings, Project } from "./types";

type OrbitControlsProps = {
    projects: Project[];
    active: number;
    onGo: (index: number) => void;
    /** Relative to where the ring is heading, so quick clicks all count. */
    onStep: (by: 1 | -1) => void;
    t: OrbitStrings;
};

/** Previous / position / next. The ring closes on itself, so neither end stops. */
const OrbitControls = ({ projects, active, onGo, onStep, t }: OrbitControlsProps) => {
    return (
        <div className="orbit-controls">
            <button
                type="button"
                className="orbit-step glass-panel"
                aria-label={t.previous}
                onClick={() => onStep(-1)}
            >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="flex items-center">
                {projects.map((project, index) => (
                    <button
                        key={project.id}
                        type="button"
                        className="orbit-dot"
                        aria-label={t.goTo(project.title)}
                        aria-current={index === active ? "true" : undefined}
                        onClick={() => onGo(index)}
                    />
                ))}
            </div>
            <button
                type="button"
                className="orbit-step glass-panel"
                aria-label={t.next}
                onClick={() => onStep(1)}
            >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
        </div>
    );
};

export default OrbitControls;
