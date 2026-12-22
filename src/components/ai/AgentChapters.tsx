import { Suspense, lazy, useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import AgentScene from "./AgentScene";
import { ParticleAgent, type ParticleAgentState } from "./ParticleAgent";
import { predecodeSceneImages, useSceneBeats } from "./sceneScript";

// The harness chapter's glass cube: its own chunk, loaded on desktop only.
const GlassCube = lazy(() => import("./GlassCube"));

export interface AgentChapter {
    id: string;
    state: ParticleAgentState;
    label: string;
    title: string;
    /** One short sentence: the scene carries the rest. */
    line: string;
}

export interface AgentChaptersStrings {
    region: string;
    chapters: string;
    chapterOf: (n: number, total: number) => string;
    skip: string;
    prev: string;
    next: string;
    hint: string;
}

interface AgentChaptersProps {
    chapters: AgentChapter[];
    t: AgentChaptersStrings;
    reduced: boolean;
}

/** The site's standard tile size (the project orbit's TechFloaters uses the same). */
const TILE = { phone: 100, desk: 104 };

/** Screen heights of scrolling per chapter on the pinned stage. */
const STEP = 0.7;

/** The harness chapter, and its blocks on the cube: the five parts the scene
 *  wires round the agent first (same order as its tiles), then three more. */
const HARNESS_ID = "harness";
const CUBE_BLOCKS = ["settings", "database", "list-checks", "repeat", "terminal", "search", "shield", "lock"].map((name) => ({
    image: `/images/tech3d/concept-${name}.webp`,
    label: name,
}));

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const pad = (n: number) => String(n).padStart(2, "0");

function useMedia(query: string) {
    const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
    useEffect(() => {
        const list = window.matchMedia(query);
        const onChange = () => setMatches(list.matches);
        onChange();
        list.addEventListener("change", onChange);
        return () => list.removeEventListener("change", onChange);
    }, [query]);
    return matches;
}

/**
 * Whether the element is within `margin` of the viewport. With the default
 * margin it gates the agent's WebGL context: created on the way in, handed
 * back once the reader has moved well past (the engine itself also pauses
 * its loop whenever the canvas is off screen). With "0px" it says whether the
 * scene is actually on screen, which is when its loop plays.
 */
function useNear<T extends Element>(margin = "80% 0px") {
    const ref = useRef<T>(null);
    const [near, setNear] = useState(false);
    useEffect(() => {
        if (near) predecodeSceneImages();
    }, [near]);
    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        const io = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: margin });
        io.observe(el);
        return () => io.disconnect();
    }, [margin]);
    return [ref, near] as const;
}

function usePageVisible() {
    const [visible, setVisible] = useState(() => !document.hidden);
    useEffect(() => {
        const onChange = () => setVisible(!document.hidden);
        document.addEventListener("visibilitychange", onChange);
        return () => document.removeEventListener("visibilitychange", onChange);
    }, []);
    return visible;
}

/**
 * The scene's clock: a new run whenever the chapter changes or the scene
 * comes back on screen, so its props (keyed on it) and the agent's beats
 * start over together instead of drifting apart while paused.
 */
function useRun(id: string, playing: boolean) {
    const [run, setRun] = useState(0);
    useEffect(() => {
        if (playing) setRun((r) => r + 1);
    }, [id, playing]);
    return run;
}

/** One chapter's text. All of them share one grid cell, so the box is as tall
 *  as the longest chapter and never changes size when the chapter does. */
const ChapterText = ({ chapter, index, total, active }: {
    chapter: AgentChapter;
    index: number;
    total: number;
    active: boolean;
}) => (
    <article className="ai-chapter" data-active={active || undefined} aria-hidden={!active} id={`ai-chapter-${chapter.id}`}>
        <p className="ai-kicker">
            <span>{pad(index + 1)} / {pad(total)}</span>
            <span className="ai-kicker-state">{chapter.state}</span>
        </p>
        <h3 className="ai-title">{chapter.title}</h3>
        <p className="ai-line">{chapter.line}</p>
    </article>
);

/* ───────────────────────── Pinned (desktop) ───────────────────────── */

/**
 * Desktop: a tall track with one screen held in place while it passes, the
 * same way the hero stage is held (HeroStage.tsx: position toggled from the
 * scroll offset, since sticky never engages while html and body both set
 * `overflow-x: hidden`). The page scrolls natively the whole time; scrolling
 * only decides which chapter is showing.
 */
const PinnedChapters = ({ chapters, t }: Omit<AgentChaptersProps, "reduced">) => {
    const n = chapters.length;
    const total = 1 + STEP * n;
    const [trackRef, near] = useNear<HTMLDivElement>();
    const [stageRef, onScreen] = useNear<HTMLDivElement>("0px");
    const barRef = useRef<HTMLSpanElement>(null);
    const [active, setActive] = useState(0);
    const activeRef = useRef(0);
    const [cubeFailed, setCubeFailed] = useState(false);

    const chapter = chapters[active];
    const pageVisible = usePageVisible();
    const playing = onScreen && pageVisible;
    const run = useRun(chapter.id, playing);
    const beat = useSceneBeats(chapter.id, chapter.state, playing, run);

    const scrollToOffset = useCallback((vh: number) => {
        const track = trackRef.current;
        if (!track) return;
        window.scrollTo({
            top: track.getBoundingClientRect().top + window.scrollY + vh * window.innerHeight,
            behavior: "smooth",
        });
    }, [trackRef]);

    useEffect(() => {
        const track = trackRef.current;
        const stage = stageRef.current;
        if (!track || !stage) return undefined;
        const read = () => {
            const raw = -track.getBoundingClientRect().top / window.innerHeight;
            const pin = raw <= 0 ? "before" : raw >= total - 1 ? "after" : "during";
            if (stage.dataset.pin !== pin) stage.dataset.pin = pin;
            if (barRef.current) barRef.current.style.transform = `scaleY(${clamp(raw / (total - 1), 0, 1).toFixed(4)})`;
            const next = clamp(Math.floor(raw / STEP), 0, n - 1);
            if (next !== activeRef.current) {
                activeRef.current = next;
                setActive(next);
            }
        };
        read();
        window.addEventListener("scroll", read, { passive: true });
        window.addEventListener("resize", read);
        return () => {
            window.removeEventListener("scroll", read);
            window.removeEventListener("resize", read);
        };
    }, [n, total, trackRef, stageRef]);

    // The cube is a second WebGL context, so it exists only while its chapter
    // is within two of the one showing (its shader takes a moment to build).
    const harnessAt = chapters.findIndex((c) => c.id === HARNESS_ID);
    const cubeNear = near && !cubeFailed && harnessAt >= 0 && Math.abs(active - harnessAt) <= 2;
    const cubeShown = chapter.id === HARNESS_ID;

    return (
        <div ref={trackRef} className="ai-track" style={{ height: `${total * 100}vh` }}>
            <div ref={stageRef} className="ai-stage" data-pin="before" role="region" aria-label={t.region}>
                {cubeNear && (
                    <div className="ai-cube ai-figure-slot" data-shown={cubeShown || undefined} aria-hidden="true">
                        <Suspense fallback={null}>
                            <GlassCube
                                palette="signal"
                                theme="dark"
                                interactive={false}
                                wheelZoom={false}
                                blocks={CUBE_BLOCKS}
                                highlight={cubeShown ? beat.index : null}
                                maxDpr={1.5}
                                onUnsupported={() => setCubeFailed(true)}
                                onSlow={() => setCubeFailed(true)}
                                className="ai-cube-canvas"
                                style={{ background: "#000" }}
                            />
                        </Suspense>
                    </div>
                )}

                {near && (
                    <ParticleAgent
                        state={beat.state}
                        gaze={beat.gaze}
                        particles={60000}
                        maxDpr={2}
                        className="absolute inset-0"
                        slotClassName="ai-figure-slot"
                    />
                )}
                <AgentScene key={`${chapter.id}-${run}`} id={chapter.id} still={!playing} className="ai-figure-slot" tile={TILE.desk} />

                <nav className="ai-rail" aria-label={t.chapters}>
                    <span className="ai-rail-track" aria-hidden="true"><span ref={barRef} /></span>
                    <ol>
                        {chapters.map((item, index) => (
                            <li key={item.id}>
                                <button
                                    type="button"
                                    aria-current={index === active ? "step" : undefined}
                                    onClick={() => scrollToOffset(index * STEP + 0.02)}
                                >
                                    <span className="ai-rail-num">{pad(index + 1)}</span>
                                    <span className="ai-rail-label">{item.label}</span>
                                </button>
                            </li>
                        ))}
                    </ol>
                </nav>

                <div className="ai-copy" aria-live="polite">
                    {chapters.map((item, index) => (
                        <ChapterText key={item.id} chapter={item} index={index} total={n} active={index === active} />
                    ))}
                </div>

                <p className="ai-hint" data-hidden={active > 0 || undefined} aria-hidden="true">{t.hint}</p>
                <button type="button" className="ai-skip" onClick={() => scrollToOffset(total)}>
                    {t.skip}
                </button>
            </div>
        </div>
    );
};

/* ───────────────────── Stepper (phones, reduced motion) ───────────────────── */

/**
 * Phones, tablets and reduced motion: no pin, no scroll track. One chapter
 * at a time, changed by swiping, the arrows, the dots or (wide screens) the
 * chapter list. The scene is the hero; under it, the controls and a text
 * block of one fixed height, so a chapter reads on one screen. Nothing
 * changes chapter on its own; with reduced motion each scene is a still.
 */
const StepperChapters = ({ chapters, t, reduced, wide, phone }: AgentChaptersProps & { wide: boolean; phone: boolean }) => {
    const n = chapters.length;
    const [rootRef, near] = useNear<HTMLDivElement>();
    const [figureRef, onScreen] = useNear<HTMLDivElement>("0px");
    const [active, setActive] = useState(0);
    const go = useCallback((index: number) => setActive(clamp(index, 0, n - 1)), [n]);
    const swipe = useRef<{ x: number; y: number; id: number } | null>(null);

    const chapter = chapters[active];
    const pageVisible = usePageVisible();
    const playing = !reduced && onScreen && pageVisible;
    const run = useRun(chapter.id, playing);
    const beat = useSceneBeats(chapter.id, chapter.state, playing, run);

    const onPointerDown = (e: ReactPointerEvent) => {
        if (e.pointerType === "mouse") return;
        swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const onPointerUp = (e: ReactPointerEvent) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s || s.id !== e.pointerId) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) go(active + (dx < 0 ? 1 : -1));
    };

    // Under the figure on narrow screens, so the agent stays in view while
    // the chapters are stepped through; under the text beside it on wide ones.
    const controls = (
        <div className="ai-controls">
            <button type="button" className="ai-arrow" onClick={() => go(active - 1)} disabled={active === 0} aria-label={t.prev}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <div className="ai-dots" role="group" aria-label={t.chapters}>
                {chapters.map((item, index) => (
                    <button
                        key={item.id}
                        type="button"
                        aria-label={`${t.chapterOf(index + 1, n)}: ${item.label}`}
                        aria-current={index === active ? "step" : undefined}
                        onClick={() => go(index)}
                    />
                ))}
            </div>
            <button type="button" className="ai-arrow" onClick={() => go(active + 1)} disabled={active === n - 1} aria-label={t.next}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            </button>
        </div>
    );

    return (
        <div
            ref={rootRef}
            className="ai-stepper"
            data-wide={wide || undefined}
            role="region"
            aria-label={t.region}
            onKeyDown={(e) => {
                if (e.key === "ArrowRight") go(active + 1);
                else if (e.key === "ArrowLeft") go(active - 1);
            }}
        >
            <div
                ref={figureRef}
                className="ai-stepper-figure"
                onPointerDown={onPointerDown}
                onPointerUp={onPointerUp}
                onPointerCancel={() => (swipe.current = null)}
            >
                {/* Phones and reduced motion get the cube as a still: a second
                    WebGL context is not worth it on a phone. */}
                <div className="ai-cube ai-stepper-slot" data-shown={chapter.id === HARNESS_ID || undefined} aria-hidden="true">
                    <img src="/images/ai/harness-cube.webp" alt="" draggable={false} decoding="async" loading="lazy" />
                </div>
                {near && (
                    <ParticleAgent
                        state={beat.state}
                        gaze={beat.gaze}
                        reduced={reduced}
                        particles={phone ? 16000 : 34000}
                        maxDpr={phone ? 1.5 : 2}
                        className="absolute inset-0"
                        slotClassName="ai-stepper-slot"
                    />
                )}
                <AgentScene key={`${chapter.id}-${run}`} id={chapter.id} still={!playing} className="ai-stepper-slot" tile={phone ? TILE.phone : TILE.desk} />
            </div>

            <div className="ai-stepper-side">
                {!wide && controls}
                {wide && (
                    <ol className="ai-list" aria-label={t.chapters}>
                        {chapters.map((item, index) => (
                            <li key={item.id}>
                                <button
                                    type="button"
                                    aria-current={index === active ? "step" : undefined}
                                    aria-controls={`ai-chapter-${item.id}`}
                                    onClick={() => go(index)}
                                    onFocus={() => go(index)}
                                >
                                    <span className="ai-rail-num">{pad(index + 1)}</span>
                                    <span className="ai-rail-label">{item.label}</span>
                                </button>
                            </li>
                        ))}
                    </ol>
                )}

                <div className="ai-copy ai-copy--stepper" aria-live="polite" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
                    {chapters.map((item, index) => (
                        <ChapterText key={item.id} chapter={item} index={index} total={n} active={index === active} />
                    ))}
                </div>

                {wide && controls}
            </div>
        </div>
    );
};

/**
 * The particle agent telling AI-native development as a sequence of
 * chapters, each a skill shown by a scene around the agent.
 */
const AgentChapters = ({ chapters, t, reduced }: AgentChaptersProps) => {
    // The pinned stage needs room for the rail, the figure and the text side
    // by side; anything narrower, or shorter than a laptop, gets the stepper.
    const desktop = useMedia("(min-width: 1024px) and (min-height: 600px)");
    const phone = useMedia("(max-width: 640px)");
    if (desktop && !reduced) return <PinnedChapters chapters={chapters} t={t} />;
    return <StepperChapters chapters={chapters} t={t} reduced={reduced} wide={desktop} phone={phone} />;
};

export default AgentChapters;
