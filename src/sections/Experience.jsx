import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { useLanguage } from "../context/Language";
import { useMotionPreference } from "../context/MotionPreference";
import TitleHeader from "../components/TitleHeader";
import ExperienceTimeline from "../components/ExperienceTimeline";

gsap.registerPlugin(ScrollTrigger);

const Experience = () => {
    const { expCards, t } = useLanguage();
    const { reducedMotion } = useMotionPreference();
    const sectionRef = useRef(null);

    useGSAP(
        () => {
            // Each timeline entry rises in from the left and fades in as it
            // scrolls into view — one authored moment per entry, on top of
            // the timeline's own scroll-linked line fill (which tracks the
            // whole list's scroll progress, not any single entry). With
            // reduced motion there is no entrance at all: relying on
            // MotionPreference's global timeScale fast-forward left these
            // `from` tweens reporting progress 1 while the cards stayed at
            // opacity 0 (every entry invisible), and a still list is the
            // calmer result anyway.
            if (reducedMotion) return;
            gsap.utils.toArray(".timeline-card", sectionRef.current).forEach((card) => {
                gsap.from(card, {
                    xPercent: -8,
                    opacity: 0,
                    duration: 1,
                    ease: "power2.out",
                    scrollTrigger: {
                        trigger: card,
                        start: "top 80%",
                    },
                });
            });
        },
        { scope: sectionRef, dependencies: [reducedMotion], revertOnUpdate: true },
    );

    return (
        <section
            id="experience"
            ref={sectionRef}
            className="flex-center md:mt-40 mt-20 section-padding xl:px-0"
        >
            <div className="w-full h-full md:px-20 px-5">
                <TitleHeader
                    title={t.experience.title}
                    sub={t.experience.sub}
                />
                <div className="mt-20 md:mt-32">
                    <ExperienceTimeline
                        entries={expCards}
                        detailsLabel={t.timeline.details}
                        label={t.experience.title}
                        reducedMotion={reducedMotion}
                    />
                </div>
            </div>
        </section>
    );
};

export default Experience;
