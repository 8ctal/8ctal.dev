import { useMemo, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useMediaQuery } from "react-responsive";

import { useLanguage } from "../context/Language";
import TitleHeader from "../components/TitleHeader";
import CertificationGrid from "../components/CertificationGrid";

gsap.registerPlugin(ScrollTrigger);

const ALL_TECH = "all";

const Certifications = () => {
    const { certifications, t } = useLanguage();
    // CertificationGrid (a light grid of logos) on every screen size; it
    // replaced CertificationScrollStack's stacked cards on phones and
    // CertificationGallery on desktop. Below this breakpoint a tile opens a
    // bottom sheet, above it the tile grows into a centred panel.
    const isMobile = useMediaQuery({ query: "(max-width: 768px)" });
    const [activeTech, setActiveTech] = useState(ALL_TECH);

    // A flat, deduplicated list of every technology tag across all certs —
    // this is what the filter row is built from, so adding a cert with a
    // new tag (constants/index.js) is the only thing needed to grow it.
    const technologies = useMemo(() => {
        const set = new Set();
        certifications.forEach((cert) => cert.technologies?.forEach((tech) => set.add(tech)));
        return Array.from(set).sort();
    }, [certifications]);

    const filtered = useMemo(() => {
        if (activeTech === ALL_TECH) return certifications;
        return certifications.filter((cert) => cert.technologies?.includes(activeTech));
    }, [certifications, activeTech]);

    useGSAP(() => {
        gsap.fromTo(
            "#certifications .cert-stack",
            { yPercent: 15, opacity: 0 },
            {
                yPercent: 0,
                opacity: 1,
                duration: 0.8,
                ease: "power2.out",
                scrollTrigger: {
                    trigger: "#certifications .cert-stack",
                    start: "top 85%",
                },
            }
        );
    }, []);

    return (
        <section
            id="certifications"
            className="flex-center md:mt-40 mt-20 section-padding xl:px-0"
        >
            <div className="w-full h-full md:px-20 px-5">
                <TitleHeader
                    title={t.certifications.title}
                    sub={t.certifications.sub}
                />

                {/* Only worth showing once there's more than one tag to
                    choose between — with today's handful of certs "All" vs
                    one other tag isn't a real choice yet, but this grows on
                    its own as more certifications (and tags) get added. */}
                {technologies.length > 1 && (
                    // On phones the chips scroll sideways in one row instead
                    // of wrapping into three rows above a two-row grid.
                    <div className="cert-filter mt-10 flex items-center gap-2 md:flex-wrap md:justify-center">
                        <button
                            type="button"
                            onClick={() => setActiveTech(ALL_TECH)}
                            className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-300 ${
                                activeTech === ALL_TECH
                                    ? "glass-panel text-white"
                                    : "text-blue-50 hover:text-white-50"
                            }`}
                        >
                            {t.certifications.filterAll}
                        </button>
                        {technologies.map((tech) => (
                            <button
                                key={tech}
                                type="button"
                                onClick={() => setActiveTech(tech)}
                                className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-300 ${
                                    activeTech === tech
                                        ? "glass-panel text-white"
                                        : "text-blue-50 hover:text-white-50"
                                }`}
                            >
                                {tech}
                            </button>
                        ))}
                    </div>
                )}

                <div className="cert-stack mt-10 md:mt-16">
                    <CertificationGrid
                        items={filtered}
                        labels={t.certificationGrid}
                        variant={isMobile ? "sheet" : "expand"}
                    />
                </div>
            </div>
        </section>
    );
};

export default Certifications;
