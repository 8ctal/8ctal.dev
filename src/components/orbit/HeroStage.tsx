import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import HeroExperience from "../models/hero_models/HeroExperience";
import OrbitCard from "./OrbitCard";
import OrbitControls from "./OrbitControls";
import OrbitTour, { OrbitHelp } from "./OrbitTour";
import ProjectCaption from "./ProjectCaption";
import TechFloaters from "./TechFloaters";
import {
    ORBIT_STEP, clamp, depthIndex, frontRestRect, layoutRing, lerp, mod, placeSlot, projectOnDisc, ramp, shadowRadius,
    type OrbitCamera,
} from "./orbitMath";
import { currentWord, emWidth, fillFlyWord, poseFlyWord, pullAngle } from "./stageWord";
import type { OrbitStrings, OrbitTourStrings, Project, ShowcaseStrings } from "./types";
import { useRingDrag } from "./useRingDrag";
import { useTour } from "../tour/useTour";

/** Scroll spent on each part, in viewport heights. */
const INTRO = 1.7;
const STEP = ORBIT_STEP;
/** Rest on the last project before the stage lets go. */
const TAIL = 0.35;

const FOV = 42;
const REST = { distance: 24, elevation: -5.5, roll: -20 };
const CLOSE = { distance: 11.5, elevation: -7, roll: -17 };
const ORBIT = { distance: 22, elevation: -9, roll: -13 };
const ORBIT_CAMERA: OrbitCamera = { ...ORBIT, azimuth: 0, fov: FOV };
const RING_RADIUS = 11;
/** Height kept clear at the bottom for the caption and controls, in px. */
const HUD_HEIGHT = 174;
/** Tallest card (the phone) as a fraction of the ring's width unit; see
 *  .orbit-card--phone in index.css. */
const PHONE_HEIGHT = 0.66;
/** How far past the shadow's edge the hole still covers a card, as a factor. */
const SHADOW_REACH = 1.24;

type HeroStageProps = {
    /** The hero copy: the headline with its word slider, greeting and CTA. */
    children: ReactNode;
    projects: Project[];
    initialIndex: number;
    onIndexChange: (index: number) => void;
    onOpen: (project: Project) => void;
    /** Whether the detail modal is open, which owns the keyboard meanwhile. */
    modalOpen: boolean;
    t: OrbitStrings;
    showcase: ShowcaseStrings;
    tourStrings: OrbitTourStrings;
};

/** Where the hole sits at rest, matching the hero's own responsive layout. */
function restFocus(w: number, h: number): [number, number] {
    // From xl up the scene fills the right 70% of the layout and bleeds 5rem
    // past the edge; below that it spans the width, 14rem further down.
    return w >= 1280 ? [0.3 + 80 / w + 0.7 * 0.72, 0.46] : [0.72, 0.46 + 224 / h];
}

/**
 * The hero and the projects as one scroll-driven stage: the headline leaves,
 * the camera falls toward the black hole, the slider's word lands behind it as
 * a giant lensed one, and the projects unwind from the disc into a ring that
 * scrolling turns.
 *
 * The stage is a tall track with one screen-sized child held in place while it
 * passes. It is held by toggling its position from the scroll offset rather
 * than with `position: sticky`: <body> is its own scroll container here
 * (`overflow-x: hidden` on both html and body), so sticky never engages. The
 * page itself always scrolls natively; nothing here cancels a wheel, touch or
 * key event.
 *
 * Everything per-frame goes through refs from one loop. React only hears about
 * it when a different project reaches the front.
 */
const HeroStage = ({
    children, projects, initialIndex, onIndexChange, onOpen, modalOpen, t, showcase, tourStrings,
}: HeroStageProps) => {
    const n = projects.length;
    const total = 1 + INTRO + STEP * (n - 1) + TAIL;

    const trackRef = useRef<HTMLElement>(null);
    const stageRef = useRef<HTMLDivElement>(null);
    const copyRef = useRef<HTMLDivElement>(null);
    const flyRef = useRef<HTMLSpanElement>(null);
    const ringRef = useRef<HTMLDivElement>(null);
    const hudRef = useRef<HTMLDivElement>(null);
    const hintRef = useRef<HTMLParagraphElement>(null);
    const barRef = useRef<HTMLSpanElement>(null);
    const shadowRef = useRef<HTMLCanvasElement>(null);
    const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const slotRef = useRef<HTMLDivElement>(null);
    /** Read by BlackHoleHeroSection on every frame it draws. */
    const drive = useRef<Record<string, unknown>>({});

    const [active, setActive] = useState(clamp(initialIndex, 0, n - 1));
    /** The front card is at rest and on screen: what TechFloaters waits for. */
    const [settled, setSettled] = useState(false);
    /** What the visitor has done on their own, for the guided tour. */
    const [turns, setTurns] = useState(0);
    const [inspected, setInspected] = useState(0);
    const [demoTile, setDemoTile] = useState<number | null>(null);
    const tour = useTour("orbit", { ready: settled && !modalOpen, known: modalOpen });
    // The ring's pictures wait for the first scroll, or for the hero to have
    // had the network to itself for a while.
    const [loadCards, setLoadCards] = useState(false);
    useEffect(() => {
        const load = () => setLoadCards(true);
        const timer = setTimeout(load, 4000);
        window.addEventListener("scroll", load, { once: true, passive: true });
        return () => {
            clearTimeout(timer);
            window.removeEventListener("scroll", load);
        };
    }, []);

    const motion = useRef({
        scrolledAt: 0,
        /** Full turns the ring is ahead of the scroll position, so that going
         *  from the last project to the first turns one step, not all the way back. */
        wraps: 0,
        dragFrom: 0,
        dragTo: null as number | null,
        pos: null as number | null,
        front: initialIndex,
        /** Scroll offset into the track, in viewport heights. */
        raw: 0,
        phase: "",
        settled: false,
        /** The slider word the giant one started as. */
        from: "",
    });

    const scrollToOffset = useCallback((vh: number) => {
        const track = trackRef.current;
        if (!track) return;
        window.scrollTo({
            top: track.getBoundingClientRect().top + window.scrollY + vh * window.innerHeight,
            behavior: "instant",
        });
    }, []);

    /** Turns the ring to a project the short way round and moves the page with it.
     *  `demo`: it is the guided tour turning it, not the visitor. */
    const goTo = useCallback((index: number, demo = false) => {
        if (!demo) setTurns((count) => count + 1);
        const m = motion.current;
        const from = m.pos ?? 0;
        let turn = mod(index - from, n);
        if (turn > n / 2) turn -= n;
        m.wraps = Math.round((from + turn - index) / n);
        m.dragTo = null;
        scrollToOffset(INTRO + index * STEP);
        m.raw = INTRO + index * STEP; // the scroll event only comes next frame
    }, [n, scrollToOffset]);

    /** One project on from where the ring is heading, not from where it is. */
    const step = useCallback((by: 1 | -1) => {
        const heading = Math.round(clamp((motion.current.raw - INTRO) / STEP, 0, n - 1));
        goTo(mod(heading + by, n));
    }, [goTo, n]);

    const drag = {
        stepPx: () => Math.min(window.innerHeight * 0.55, window.innerWidth * 0.4),
        onStart: () => {
            motion.current.dragFrom = motion.current.pos ?? 0;
        },
        onMove: (turned: number) => {
            motion.current.dragTo = motion.current.dragFrom + turned;
        },
        onEnd: (turned: number, demo = false) => goTo(mod(Math.round(motion.current.dragFrom + turned), n), demo),
    };
    useRingDrag(ringRef, drag);

    useEffect(() => {
        if (modalOpen) return undefined;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            if (e.altKey || e.ctrlKey || e.metaKey || motion.current.phase !== "orbit") return;
            if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
            // The next section can already share the screen with the last beat.
            if (motion.current.raw > total - 1) return;
            step(e.key === "ArrowRight" ? 1 : -1);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [modalOpen, step, total]);

    useEffect(() => {
        const track = trackRef.current;
        const stage = stageRef.current;
        const copy = copyRef.current;
        const fly = flyRef.current;
        const hud = hudRef.current;
        const shadow = shadowRef.current;
        if (!track || !stage || !copy || !fly || !hud || !shadow) return undefined;

        const m = motion.current;
        let W = stage.offsetWidth;
        let H = window.innerHeight;
        let raf = 0;
        let last = 0;
        let intro: number | null = null;
        let slot: { x: number; y: number; h: number } | null = null;
        /** The wider of the two words sets the size of both. */
        const measure = () => Math.max(emWidth(m.from), emWidth(t.word));
        let wordEm = measure();
        document.fonts?.ready.then(() => {
            wordEm = measure();
        });
        drive.current.words = [m.from || t.word, t.word];
        const parts = Array.from(copy.querySelectorAll<HTMLElement>("[data-leave]"));
        const strip = copy.querySelector<HTMLElement>(".wrapper");

        // What puts the hole in front of the cards behind it: the finished frame's
        // own shadow, copied into a small round canvas that is stacked at the
        // hole's depth. Masking the cards instead would repaint each of them on
        // every frame.
        const ink = shadow.getContext("2d");
        const lid = shadow.width / 2;
        const edge = ink?.createRadialGradient(lid, lid, 0, lid, lid, lid);
        edge?.addColorStop(0.84, "#000");
        edge?.addColorStop(1, "transparent");
        drive.current.onFrame = (source: HTMLCanvasElement) => {
            // The first frame is drawn before this loop has posed anything.
            if (!ink || !edge || !m.phase || m.phase === "hero") return;
            const cam = drive.current as unknown as OrbitCamera & { focus: [number, number] };
            const r = shadowRadius(cam, H) * SHADOW_REACH;
            const x = cam.focus[0] * W;
            const y = cam.focus[1] * H;
            const px = source.width / W;
            ink.globalCompositeOperation = "copy";
            ink.drawImage(source, (x - r) * px, (y - r) * px, 2 * r * px, 2 * r * px, 0, 0, 2 * lid, 2 * lid);
            ink.globalCompositeOperation = "destination-in";
            ink.fillStyle = edge;
            ink.fillRect(0, 0, 2 * lid, 2 * lid);
            shadow.style.transform = `translate3d(${x - lid}px, ${y - lid}px, 0) scale(${r / lid})`;
            shadow.style.zIndex = String(depthIndex(cam.distance));
        };

        const readScroll = () => {
            m.raw = -track.getBoundingClientRect().top / H;
            const pin = m.raw <= 0 ? "before" : m.raw >= total - 1 ? "after" : "during";
            if (stage.dataset.pin !== pin) stage.dataset.pin = pin;
        };

        const frame = (now: number) => {
            raf = requestAnimationFrame(frame);
            const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
            last = now;

            /* scroll → timeline ------------------------------------------- */
            // The wheel arrives in lumps; the camera should not.
            const goal = clamp(m.raw / INTRO);
            intro = intro === null ? goal : lerp(intro, goal, 1 - Math.exp(-dt / 0.09));
            if (Math.abs(goal - intro) < 0.0004) intro = goal;
            const p = intro;

            /* the camera -------------------------------------------------- */
            const fall = ramp(p, 0.03, 0.5);
            const back = ramp(p, 0.56, 0.96);
            const mix = (k: "distance" | "elevation" | "roll") =>
                lerp(lerp(REST[k], CLOSE[k], fall), ORBIT[k], back);
            const cam: OrbitCamera = {
                distance: mix("distance"), elevation: mix("elevation"), roll: mix("roll"),
                azimuth: 0, fov: FOV,
            };
            const rest = restFocus(W, H);
            // The ring is wider than a narrow frame can show; pull its
            // projection in so the neighbours still peek at the sides.
            const ringHeight = Math.min(H, W * 0.72);
            // On a rolled ring the front is not straight below the hole. The
            // hole gives way, so the front project lines up with its caption.
            const front0 = projectOnDisc(ORBIT_CAMERA, ringHeight, RING_RADIUS, 0);
            const drift = front0.x / W;
            // Working up from the caption: half a card, then the drop from the
            // hole to the front of the ring.
            const cardUnit = Math.min(0.56 * H, 0.36 * W);
            const orbitY = (H - HUD_HEIGHT - (cardUnit * PHONE_HEIGHT) / 2 - front0.y) / H;
            const focus: [number, number] = [
                lerp(rest[0], 0.5, ramp(p, 0.02, 0.4)) - drift * back,
                lerp(lerp(rest[1], 0.46, fall), orbitY, back),
            ];

            /* the word ---------------------------------------------------- */
            if (p > 0.002 && !slot) {
                const word = currentWord(copy);
                if (word) {
                    const box = stage.getBoundingClientRect();
                    slot = {
                        x: word.rect.left + word.rect.width / 2 - box.left,
                        y: word.rect.top + word.rect.height / 2 - box.top,
                        h: parseFloat(getComputedStyle(copy.querySelector("h1") ?? copy).fontSize),
                    };
                    fillFlyWord(fly, word.text);
                    m.from = word.text;
                    drive.current.words = [word.text, t.word];
                    wordEm = measure();
                }
                if (strip) strip.style.animationPlayState = "paused";
            } else if (p === 0 && slot) {
                slot = null;
                if (strip) strip.style.animationPlayState = "";
            }
            const size = Math.min(0.34 * H, (0.7 * W) / wordEm);
            const flight = ramp(p, 0.03, 0.34);
            const landed = ramp(p, 0.22, 0.36);
            if (slot && p < 0.4) {
                // Deforming on the way in (see poseFlyWord), so the shader's
                // lensed word takes over from a word already in the hole's grip.
                // The pull runs ahead of the flight: the word fades as it lands.
                const pull = ramp(p, 0.03, 0.3);
                poseFlyWord(
                    fly, lerp(slot.x, focus[0] * W, flight), lerp(slot.y, focus[1] * H, flight),
                    lerp(slot.h, size, flight) / 200, // .hero-fly is set at 200px
                    pull, pullAngle(slot.x, slot.y, focus[0] * W, focus[1] * H, cam.roll, pull),
                    ramp(p, 0.01, 0.05) * (1 - landed),
                );
            } else fly.style.opacity = "0";
            if (strip) strip.style.opacity = slot ? String(1 - ramp(p, 0.01, 0.05)) : "";

            const moving = p > 0.03;
            Object.assign(drive.current, cam, {
                focus,
                wordOpacity: landed * lerp(1, 0.02, ramp(p, 0.76, 0.97)),
                wordRoll: ramp(p, 0.4, 0.58),
                wordSize: size / H,
                wordStretch: lerp(1.16, 1, ramp(p, 0.4, 0.68)),
                // Closer and wider means more gas under more pixels, so the
                // frame is drawn smaller; at rest it stays as sharp as it was.
                resolution: moving ? 0.46 : 0.62,
                steps: moving ? 200 : 300,
                // Once settled only the gas moves, and slowly. Half the frames
                // leave the GPU free for the cards.
                maxFps: p === 1 ? 30 : 0,
            });

            /* the headline leaves ----------------------------------------- */
            parts.forEach((part, i) => {
                const out = ramp(p, 0.02 + i * 0.03, 0.2 + i * 0.03);
                part.style.transform = out ? `translate3d(${-90 * out}px, ${-40 * out}px, 0)` : "";
                part.style.opacity = out ? String(1 - out) : "";
                // Its own layer only while it moves: the handwriting is a lot
                // of SVG to repaint per frame.
                part.style.willChange = out > 0 && out < 1 ? "transform, opacity" : "";
            });
            // Hidden, not just transparent: the CTA must leave the tab order.
            copy.style.visibility = p > 0.32 ? "hidden" : "";
            if (hintRef.current) hintRef.current.style.opacity = String(1 - ramp(p, 0, 0.05));

            /* the ring ---------------------------------------------------- */
            const x = clamp((m.raw - INTRO) / STEP, 0, n - 1);
            // Soft snap: the ring leans on whole projects while scrolling and
            // settles on the nearest once it stops. Only the ring does; the
            // page stays exactly where the reader left it.
            const near = now - m.scrolledAt > 140
                ? Math.round(x)
                : Math.floor(x) + ramp(x - Math.floor(x), 0.12, 0.88);
            const want = m.dragTo ?? near + m.wraps * n;
            if (m.pos === null) m.pos = want;
            else m.pos = lerp(m.pos, want, 1 - Math.exp(-dt / (m.dragTo === null ? 0.13 : 0.04)));
            if (Math.abs(want - m.pos) < 0.0005) m.pos = want;
            const front = mod(Math.round(m.pos), n);
            if (front !== m.front) {
                m.front = front;
                setActive(front);
                onIndexChange(front);
            }

            const phase = p > 0.93 ? "orbit" : p > 0.6 ? "emerge" : "hero";
            if (m.phase !== phase) {
                m.phase = phase;
                stage.dataset.phase = phase;
            }
            if (phase !== "hero") {
                layoutRing(cardRefs.current, {
                    cam, cx: focus[0] * W, cy: focus[1] * H,
                    height: ringHeight,
                    radius: RING_RADIUS, pos: m.pos, emerge: ramp(p, 0.62, 0.99), slots: n,
                });
            }
            const hudIn = ramp(p, 0.9, 1);
            hud.style.opacity = String(hudIn);
            hud.style.transform = `translate3d(0, ${((1 - hudIn) * 24).toFixed(1)}px, 0)`;
            if (barRef.current) {
                barRef.current.style.transform = `scaleX(${clamp(m.raw / (total - 1)).toFixed(4)})`;
            }

            /* the front slot ---------------------------------------------- */
            const atRest = phase === "orbit" && p === 1 && m.pos === want && m.dragTo === null
                && now - m.scrolledAt > 140 && m.raw < total - 0.6;
            if (atRest !== m.settled) {
                m.settled = atRest;
                setSettled(atRest);
                const card = cardRefs.current[front];
                if (atRest && card) {
                    placeSlot(slotRef.current, frontRestRect(
                        { cam, cx: focus[0] * W, cy: focus[1] * H, height: ringHeight, radius: RING_RADIUS },
                        card.offsetWidth, card.offsetHeight,
                    ));
                }
            }
        };

        const onScroll = () => {
            m.scrolledAt = performance.now();
            readScroll();
        };
        const onResize = () => {
            // Keep the reader on the same beat: the track is measured in
            // viewport heights, so its beats move when the window does.
            const { raw } = m;
            m.settled = false; // places the front slot again
            W = stage.offsetWidth;
            H = window.innerHeight;
            if (raw > 0 && raw < total - 1) scrollToOffset(raw);
            readScroll();
        };

        // The loop only runs while some part of the track is on screen.
        const io = new IntersectionObserver(([entry]) => {
            cancelAnimationFrame(raf);
            last = 0;
            if (entry.isIntersecting) raf = requestAnimationFrame(frame);
        });
        io.observe(track);
        readScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onResize);
        return () => {
            cancelAnimationFrame(raf);
            io.disconnect();
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("resize", onResize);
        };
    }, [n, onIndexChange, scrollToOffset, t.word, total]);

    return (
        <section id="hero" ref={trackRef} className="hero-track" style={{ height: `${total * 100}vh` }}>
            {/* The anchor sits where the first project has just reached the
                front, so /#work lands on the orbit rather than on the hero. */}
            <div id="work" className="absolute left-0" style={{ top: `${INTRO * 100}vh` }} />

            <div ref={stageRef} className="hero-stage" data-pin="before" data-phase="hero">
                <div className="absolute inset-0">
                    <HeroExperience driveRef={drive} />
                </div>

                <div ref={copyRef} className="absolute inset-0">{children}</div>
                <span ref={flyRef} className="hero-fly" aria-hidden="true" />
                <p ref={hintRef} className="hero-hint" aria-hidden="true">{t.hint}</p>

                <div
                    className="orbit-layer"
                    role="group"
                    aria-roledescription="carousel"
                    aria-label={t.region}
                >
                    <h2 className="sr-only">{showcase.title}</h2>
                    <div ref={ringRef} className="orbit-ring">
                        <canvas ref={shadowRef} width={360} height={360} className="orbit-shadow" aria-hidden="true" />
                        {projects.map((project, index) => (
                            <OrbitCard
                                key={project.id}
                                project={project}
                                isFront={index === active}
                                load={loadCards}
                                label={index === active ? `${showcase.viewDetails}: ${project.title}` : t.goTo(project.title)}
                                onSelect={() => (index === active ? onOpen(project) : goTo(index))}
                                cardRef={(el) => {
                                    cardRefs.current[index] = el;
                                }}
                            />
                        ))}
                    </div>
                    <div ref={slotRef} className="orbit-front-slot">
                        <TechFloaters technologies={projects[active].technologies ?? []} visible={settled} demoIndex={demoTile} onInspect={() => setInspected((count) => count + 1)} />
                    </div>
                    <div ref={hudRef} className="orbit-hud">
                        <div aria-live={tour.open ? "off" : "polite"}>
                            <ProjectCaption
                                key={projects[active].id}
                                project={projects[active]}
                                onViewDetails={onOpen}
                                t={showcase}
                                className="orbit-caption"
                            />
                        </div>
                        <OrbitControls projects={projects} active={active} onGo={(index) => goTo(index)} onStep={step} t={t} />
                    </div>
                    <div className="orbit-links">
                        <a href="/#counter" className="orbit-skip">{t.skip}</a>
                        <OrbitHelp onClick={tour.start} label={tourStrings.help} />
                    </div>
                </div>
                {tour.open && (
                    <OrbitTour
                        slotRef={slotRef}
                        unit={() => Math.min(0.56 * window.innerHeight, 0.36 * window.innerWidth)}
                        below={0.34}
                        isPhone={projects[active].category === "mobile"}
                        hasTileNames
                        drag={{ px: drag.stepPx, start: drag.onStart, move: drag.onMove, end: (turned) => drag.onEnd(turned, true) }}
                        onStep={step}
                        onTile={setDemoTile}
                        turns={turns}
                        inspected={inspected}
                        onClose={tour.close}
                        t={tourStrings}
                    />
                )}

                <span className="hero-progress" aria-hidden="true"><span ref={barRef} /></span>
            </div>
        </section>
    );
};

export default HeroStage;
