import type { Project, ShowcaseStrings } from "./types";

type ProjectCaptionProps = {
    project?: Project;
    onViewDetails?: (project: Project) => void;
    t: ShowcaseStrings;
    className?: string;
};

/** Title, tech badges, a "Ver detalles" button (opens ProjectDetailModal)
 * and a direct "Ver proyecto" link, for whichever project is currently
 * active in the orbit or the PhoneCarousel above it. */
const ProjectCaption = ({ project, onViewDetails, t, className = "mt-6" }: ProjectCaptionProps) => {
    if (!project) return null;
    const href = project.link && project.link !== "#" ? project.link : undefined;

    return (
        <div className={`text-center ${className}`}>
            <p className="text-white font-semibold text-lg">{project.title}</p>
            {project.technologies && project.technologies.length > 0 && (
                <div className="flex flex-wrap justify-center gap-2 mt-3">
                    {project.technologies.map((tech) => (
                        <span
                            key={tech}
                            className="bg-black-200 text-white-50 text-xs px-3 py-1 rounded-full border border-blue-50/20"
                        >
                            {tech}
                        </span>
                    ))}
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
