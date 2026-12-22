import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { useLanguage } from "../context/Language";
import { useMotionPreference } from "../context/MotionPreference";
import TitleHeader from "../components/TitleHeader";
import ExperienceTimeline from "../components/ExperienceTimeline";

// The entries no longer have a GSAP entrance of their own: the billiards
// shot (components/experience/BilliardShot.tsx) reveals each one as the ball
// reaches it, and a scroll-triggered fade on top of that would fight it.
// ScrollTrigger stays registered here because BilliardShot refreshes it
// when the list changes height.
gsap.registerPlugin(ScrollTrigger);

const Experience = () => {
    const { expCards, t } = useLanguage();
    const { reducedMotion } = useMotionPreference();

    return (
        <section
            id="experience"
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
