import { useCallback, useRef, useState, lazy, Suspense } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import ProjectCaption from "../components/orbit/ProjectCaption";
import ProjectDetailModal from "../components/ProjectDetailModal";
import { useLanguage } from "../context/Language";
import { useMotionPreference } from "../context/MotionPreference";

// Below the fold, and pulls in its own real dependencies (lucide-react, the
// in-phone app previews): code-split so that weight only downloads once
// someone scrolls this far, instead of blocking the initial bundle.
const PhoneCarousel = lazy(() => import("../components/PhoneCarousel"));

const StackFallback = ({ height = 380 }) => (
    <div
        className="glass-panel rounded-2xl animate-pulse"
        style={{ height }}
        aria-hidden="true"
    />
);

gsap.registerPlugin(ScrollTrigger);

/**
 * The mobile apps, running in a phone. The rest of the portfolio (and the
 * #work anchor) lives in the hero's project orbit; see sections/Hero.jsx.
 */
const AppShowcase = () => {
    const sectionRef = useRef(null);
    const { reducedMotion } = useMotionPreference();
    const { projects, t } = useLanguage();
    const [activeProject, setActiveProject] = useState(null);
    const closeProject = useCallback(() => setActiveProject(null), []);

    useGSAP(() => {
        // Animation for the main section
        gsap.fromTo(
            sectionRef.current,
            { opacity: 0 },
            { opacity: 1, duration: 1.5 }
        );
    }, []);

    const mobileProjects = projects.filter((project) => project.category === "mobile");
    const [activeMobileIndex, setActiveMobileIndex] = useState(0);

    if (mobileProjects.length === 0) return null;

    return (
        <div ref={sectionRef} className="app-showcase">
            <div className="w-full">
                <h2 className="text-3xl md:text-5xl font-semibold mb-2 text-center">
                    {t.showcase.mobileApps}
                </h2>
                <Suspense fallback={<StackFallback height={410} />}>
                    <PhoneCarousel
                        projects={mobileProjects}
                        onChangeIndex={setActiveMobileIndex}
                        forceReducedMotion={reducedMotion}
                    />
                </Suspense>
                <ProjectCaption
                    project={mobileProjects[activeMobileIndex]}
                    onViewDetails={setActiveProject}
                    t={t.showcase}
                    showTech
                />
            </div>

            <ProjectDetailModal project={activeProject} onClose={closeProject} />
        </div>
    );
};

export default AppShowcase;
