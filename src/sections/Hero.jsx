import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useMediaQuery } from "react-responsive";

import HandwritingText from "../components/HandwritingText";
import ProjectDetailModal from "../components/ProjectDetailModal";
import { useLanguage } from "../context/Language";
import { useMotionPreference } from "../context/MotionPreference";
import HeroExperience from "../components/models/hero_models/HeroExperience";
import HeroStage from "../components/orbit/HeroStage";
import OrbitStatic from "../components/orbit/OrbitStatic";
import PhoneStage from "../components/orbit/PhoneStage";
import { ORBIT_STEP } from "../components/orbit/orbitMath";

/** Headline, greeting and CTA. The [data-leave] blocks are what HeroStage
 * slides away, one after another, as the camera starts to fall. */
const HeroCopy = () => {
    const { words, t } = useLanguage();

    useGSAP(() => {
        gsap.fromTo(
            ".hero-text h1",
            { y: 50, opacity: 0 },
            { y: 0, opacity: 1, stagger: 0.2, duration: 1, ease: "power2.inOut" }
        );
    });

    return (
        <header className="flex flex-col justify-center md:w-full w-screen md:px-20 px-5">
            <div className="flex flex-col gap-7">
                <div className="hero-text" data-leave>
                    <h1>
                        {t.hero.titlePrefix}
                        <span className="slide">
                            <span className="wrapper">
                                {words.map((word, index) => (
                                    <span
                                        key={index}
                                        className="flex items-center md:gap-3 gap-1 pb-2"
                                    >
                                        <img
                                            src={word.imgPath}
                                            alt="person"
                                            className="xl:size-12 md:size-10 size-7 md:p-2 p-1 rounded-full bg-white-50"
                                        />
                                        <span>{word.text}</span>
                                    </span>
                                ))}
                            </span>
                        </span>
                    </h1>
                    <h1>{t.hero.titleLine1}</h1>
                    <h1>{t.hero.titleLine2}</h1>
                </div>

                {/* The handwriting accent lives on the greeting, not
                    the headline — a short phrase keeps the SVG run
                    legible at this width; the full sentence would
                    have to shrink too far to still read as cursive. */}
                <div className="w-full max-w-full space-y-1 overflow-hidden sm:space-y-0" data-leave>
                    <p className="w-full max-w-full text-xs leading-relaxed text-white-50 sm:text-sm md:text-xl relative z-10 pointer-events-none">
                        <HandwritingText
                            text={t.hero.greeting1}
                            height="clamp(1.75em, 7vw, 2.5em)"
                            duration={2.6}
                        />
                    </p>
                    <p className="w-full max-w-full text-xs leading-relaxed text-white-50 sm:text-sm md:text-xl relative z-10 pointer-events-none">
                        {/* Starts once the first line is mostly written,
                            so the two lines read as written one after
                            the other rather than scribbled at once. */}
                        <HandwritingText
                            text={t.hero.greeting2}
                            height="clamp(1.75em, 7vw, 2.5em)"
                            duration={2.4}
                            delay={1.6}
                        />
                    </p>
                </div>

                {/* Same look as <Button>, but a plain anchor: that component
                    always scrolls to #counter, which now sits after the
                    projects this button promises. */}
                <div data-leave>
                    <a href="/#work" className="cta-wrapper block md:w-80 md:h-16 w-60 h-12">
                        <span className="cta-button glass-panel group">
                            <span className="text">{t.hero.cta}</span>
                            <span className="arrow-wrapper">
                                <img src="/images/arrow-right.svg" alt="" />
                            </span>
                        </span>
                    </a>
                </div>
            </div>
        </header>
    );
};

const HeroBackdrop = () => (
    <div className="absolute top-0 left-0 z-10">
        <img src="/images/bg.png" alt="" />
    </div>
);

/**
 * The hero and the projects. On desktop they are one scroll-driven stage
 * (HeroStage); phones get the same stage built from stills of the shader
 * instead of WebGL (PhoneStage). Reduced motion, and the widths between a
 * phone and a desktop, get the plain hero followed by an ordinary section with
 * the same projects on a small ring (OrbitStatic).
 */
const Hero = () => {
    const { projects, t, words } = useLanguage();
    // Stable across renders: PhoneStage's scroll effect depends on it.
    const sliderWords = useMemo(() => [...new Set(words.map((word) => word.text))], [words]);
    const { reducedMotion } = useMotionPreference();
    const isMobile = useMediaQuery({ query: "(max-width: 768px)" });
    // Portrait phones. The stills are framed for one, and drawn for up to a
    // 430px-wide screen at 2x; wider than this they would be blown up.
    const isPhone = useMediaQuery({ query: "(max-width: 540px)" });
    const isStatic = reducedMotion || (isMobile && !isPhone);

    const [openProject, setOpenProject] = useState(null);
    // Survives a switch between the two versions, so toggling reduced motion
    // or rotating a tablet stays on the same project.
    const indexRef = useRef(0);
    const rememberIndex = useCallback((index) => {
        indexRef.current = index;
    }, []);
    const closeProject = useCallback(() => setOpenProject(null), []);

    // The versions differ in height by several screens. Without this,
    // switching in the middle of the projects drops the reader somewhere else.
    const mode = isStatic ? "static" : isPhone ? "phone" : "stage";
    const wasMode = useRef(mode);
    const inOrbit = useRef(false);
    useEffect(() => {
        const onScroll = () => {
            const work = document.getElementById("work")?.getBoundingClientRect().top ?? 1;
            const after = document.getElementById("counter")?.getBoundingClientRect().top ?? 0;
            inOrbit.current = work < window.innerHeight * 0.5 && after > window.innerHeight * 0.5;
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, []);
    useEffect(() => {
        if (wasMode.current === mode) return;
        wasMode.current = mode;
        const work = document.getElementById("work");
        if (!inOrbit.current || !work) return;
        // On the stage each project is a scroll position; in the plain section
        // they all share one.
        const project = isStatic ? 0 : indexRef.current * ORBIT_STEP * window.innerHeight;
        window.scrollTo({
            top: work.getBoundingClientRect().top + window.scrollY + project,
            behavior: "instant",
        });
    }, [isStatic, mode]);

    const orbit = {
        projects,
        initialIndex: indexRef.current,
        onIndexChange: rememberIndex,
        onOpen: setOpenProject,
        t: t.orbit,
        showcase: t.showcase,
        tourStrings: t.tour,
        modalOpen: openProject !== null,
    };

    return (
        <>
            {isStatic ? (
                <>
                    <section id="hero" className="relative overflow-hidden">
                        <HeroBackdrop />
                        <div className="hero-layout">
                            {/* LEFT: Hero Content */}
                            <HeroCopy />

                            {/* RIGHT: 3D Model or Visual */}
                            <figure>
                                <div className="hero-3d-layout">
                                    <HeroExperience paused={reducedMotion} />
                                </div>
                            </figure>
                        </div>
                    </section>
                    <OrbitStatic {...orbit} reducedMotion={reducedMotion} compact={isMobile} />
                </>
            ) : isPhone ? (
                <PhoneStage {...orbit} phone={t.heroPhone} sliderWords={sliderWords}>
                    <HeroBackdrop />
                    <div className="hero-layout">
                        <HeroCopy />
                    </div>
                </PhoneStage>
            ) : (
                <HeroStage {...orbit}>
                    <HeroBackdrop />
                    <div className="hero-layout">
                        <HeroCopy />
                    </div>
                </HeroStage>
            )}
            <ProjectDetailModal project={openProject} onClose={closeProject} />
        </>
    );
};

export default Hero;
