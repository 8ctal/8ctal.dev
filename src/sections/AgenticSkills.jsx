import AgentChapters from "../components/ai/AgentChapters";
import TitleHeader from "../components/TitleHeader";
import { useLanguage } from "../context/Language";
import { useMotionPreference } from "../context/MotionPreference";

// AI-native development, told by the particle agent: one chapter per skill,
// each shown by the agent state that means it (see constants/aiSkills.js).
// Sits right under the tech stack, so the nav's "Habilidades" (#skills)
// still lands on the top of the skills area. Hooks are read here and passed
// down as props, the way Experience.jsx feeds ExperienceTimeline.tsx.
const AgenticSkills = () => {
    const { aiSkills, t } = useLanguage();
    const { reducedMotion } = useMotionPreference();

    return (
        <section id="ai-dev" className="md:mt-40 mt-20">
            <div className="px-5 md:px-10">
                <TitleHeader title={t.aiDev.title} sub={t.aiDev.sub} />
                <p className="ai-intro">{t.aiDev.intro}</p>
            </div>
            <AgentChapters chapters={aiSkills} t={t.aiDev} reduced={reducedMotion} />
        </section>
    );
};

export default AgenticSkills;
