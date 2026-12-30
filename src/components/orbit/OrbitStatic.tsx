import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import TitleHeader from "../TitleHeader";
import OrbitCard from "./OrbitCard";
import OrbitControls from "./OrbitControls";
import OrbitTour, { OrbitHelp } from "./OrbitTour";
import ProjectCaption from "./ProjectCaption";
import TechFloaters from "./TechFloaters";
import { clamp, frontRestRect, layoutRing, lerp, mod, placeSlot, projectOnDisc, ringOffset, type OrbitCamera } from "./orbitMath";
import type { OrbitStrings, OrbitTourStrings, Project, ShowcaseStrings } from "./types";
import { useRingDrag } from "./useRingDrag";
import { useTour } from "../tour/useTour";

const CAMERA: OrbitCamera = { distance: 22, elevation: -9, roll: -16, azimuth: 0, fov: 42 };
const RING_RADIUS = 11;

type OrbitStaticProps = {
    projects: Project[];
    initialIndex: number;
    onIndexChange: (index: number) => void;
    onOpen: (project: Project) => void;
    modalOpen: boolean;
    reducedMotion: boolean;
    /** Phones and tablets: the floating tech icons get the smaller layout. */
    compact?: boolean;
    t: OrbitStrings;
    showcase: ShowcaseStrings & { sub: string };
    tourStrings: OrbitTourStrings;
};

/**
 * The orbit without the scroll stage, for phones and for reduced motion: a
 * picture of the same hole, a small ring around it, and an ordinary section
 * that scrolls past. No WebGL, no pin. Only the cards near the front are
 * mounted, and the animation loop exists only while the ring is turning.
 */
const OrbitStatic = ({
    projects, initialIndex, onIndexChange, onOpen, modalOpen, reducedMotion, compact = false, t, showcase, tourStrings,
}: OrbitStaticProps) => {
    const n = projects.length;
    const start = clamp(initialIndex, 0, n - 1);
    const ringRef = useRef<HTMLDivElement>(null);
    const cardRefs = useRef<(HTMLButtonElement | null)[]>(Array(n).fill(null));
    const slotRef = useRef<HTMLDivElement>(null);
    /** Measures the card unit (--orbit-w) where the layout fills the screen; 0 elsewhere. */
    const unitRef = useRef<HTMLSpanElement>(null);
    const holeRef = useRef<HTMLImageElement>(null);
    /** The ring is at rest and in view: what TechFloaters waits for. */
    const [settled, setSettled] = useState(true);
    const [inView, setInView] = useState(false);
    const [active, setActive] = useState(start);
    /** What the visitor has done on their own, for the guided tour. */
    const [turns, setTurns] = useState(0);
    const [inspected, setInspected] = useState(0);
    const [demoTile, setDemoTile] = useState<number | null>(null);
    const tour = useTour("orbit", { ready: settled && inView && !modalOpen, known: modalOpen });
    /** Set once the section is close to the screen, to start its downloads. */
    const [near, setNear] = useState(false);
    const motion = useRef({ pos: start, want: start, from: 0, raf: 0, last: 0, front: start });

    const draw = useCallback(() => {
        const ring = ringRef.current;
        if (!ring) return;
        const W = ring.offsetWidth;
        const H = ring.offsetHeight;
        const height = Math.min(H * 1.5, W * 1.05);
        // The front of a rolled ring is off to one side of the hole; the
        // ring shifts so the front card stays over its caption.
        const front = projectOnDisc(CAMERA, height, RING_RADIUS, 0);
        const cx = W / 2 - front.x;
        // Up to tablets the ring fills the screen between heading and caption
        // (index.css): the tallest card (a phone, PHONE_CARD in
        // phoneStageMath.ts, one card unit tall) rests right above the
        // caption, wherever the hole has to go for that.
        const unit = unitRef.current?.offsetWidth ?? 0;
        const cy = unit ? H - unit / 2 - front.y - 12 : H * 0.36;
        if (holeRef.current) holeRef.current.style.top = unit ? `${cy.toFixed(1)}px` : "";
        layoutRing(cardRefs.current, {
            cam: CAMERA, cx, cy, height,
            radius: RING_RADIUS, pos: motion.current.pos, emerge: 1, slots: n,
        });
        const { pos, want } = motion.current;
        const card = cardRefs.current[mod(Math.round(pos), n)];
        if (pos === want && card) {
            // The ring sits inside the section below its heading; the slot is
            // the ring's sibling, so it is offset by the ring's own position.
            const rect = frontRestRect({ cam: CAMERA, cx, cy, height, radius: RING_RADIUS }, card.offsetWidth, card.offsetHeight);
            placeSlot(slotRef.current, { ...rect, x: rect.x + ring.offsetLeft, y: rect.y + ring.offsetTop });
        }
    }, [n]);

    const turnTo = useCallback((want: number) => {
        const m = motion.current;
        m.want = want;
        if (m.raf) return;
        const tick = (now: number) => {
            const dt = m.last ? Math.min(0.05, (now - m.last) / 1000) : 0.016;
            m.last = now;
            m.pos = reducedMotion ? m.want : lerp(m.pos, m.want, 1 - Math.exp(-dt / 0.1));
            if (Math.abs(m.want - m.pos) < 0.002) m.pos = m.want;
            draw();
            const front = mod(Math.round(m.pos), n);
            if (front !== m.front) {
                m.front = front;
                setActive(front);
                onIndexChange(front);
            }
            m.raf = m.pos === m.want ? 0 : requestAnimationFrame(tick);
            setSettled(!m.raf);
            if (!m.raf) m.last = 0;
        };
        m.raf = requestAnimationFrame(tick);
    }, [draw, n, onIndexChange, reducedMotion]);

    const goTo = useCallback((index: number) => {
        setTurns((count) => count + 1);
        const { pos } = motion.current;
        let turn = mod(index - pos, n);
        if (turn > n / 2) turn -= n;
        turnTo(Math.round(pos + turn));
    }, [n, turnTo]);

    const step = useCallback((by: 1 | -1) => {
        setTurns((count) => count + 1);
        turnTo(Math.round(motion.current.want) + by);
    }, [turnTo]);

    const drag = {
        stepPx: () => (ringRef.current?.offsetWidth ?? 390) * 0.55,
        onStart: () => {
            motion.current.from = motion.current.pos;
        },
        // With motion reduced a swipe still works, but only its result shows.
        onMove: (turned: number) => {
            if (!reducedMotion) turnTo(motion.current.from + turned);
        },
        /** `demo`: it is the guided tour turning the ring, not the visitor. */
        onEnd: (turned: number, demo = false) => {
            if (!demo) setTurns((count) => count + 1);
            turnTo(Math.round(motion.current.from + turned));
        },
    };
    useRingDrag(ringRef, drag);

    // A neighbour that has just been mounted has no transform yet, so the ring
    // is laid out again before the browser paints it.
    useLayoutEffect(draw, [active, draw]);
    useEffect(() => {
        const ring = ringRef.current;
        const m = motion.current;
        if (!ring) return undefined;
        const ro = new ResizeObserver(draw);
        ro.observe(ring);
        const io = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            setNear(true);
            io.disconnect();
        }, { rootMargin: "600px" });
        io.observe(ring);
        const seen = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.5 });
        seen.observe(ring);
        return () => {
            ro.disconnect();
            io.disconnect();
            seen.disconnect();
            cancelAnimationFrame(m.raf);
            m.raf = 0;
        };
    }, [draw]);

    return (
        <section id="work" className="orbit-static" data-in-view={inView}>
            <TitleHeader title={showcase.title} sub={showcase.sub} />
            <OrbitHelp onClick={tour.start} label={tourStrings.help} />
            <div
                className="orbit-static-body"
                role="group"
                aria-roledescription="carousel"
                aria-label={t.region}
                onKeyDown={(e) => {
                    if (e.key === "ArrowRight") step(1);
                    if (e.key === "ArrowLeft") step(-1);
                }}
            >
                <div ref={ringRef} className="orbit-ring">
                    <img
                        src="/images/hero-blackhole-mobile.jpg"
                        alt=""
                        ref={holeRef}
                        className="orbit-static-hole"
                        loading="lazy"
                        draggable={false}
                    />
                    <span ref={unitRef} className="orbit-static-unit" aria-hidden="true" />
                    {projects.map((project, index) =>
                        Math.abs(ringOffset(index, active, n)) <= 2 ? (
                            <OrbitCard
                                key={project.id}
                                project={project}
                                isFront={index === active}
                                load={near}
                                label={index === active ? `${showcase.viewDetails}: ${project.title}` : t.goTo(project.title)}
                                onSelect={() => (index === active ? onOpen(project) : goTo(index))}
                                cardRef={(el) => {
                                    cardRefs.current[index] = el;
                                }}
                            />
                        ) : null
                    )}
                </div>
                <div ref={slotRef} className="orbit-front-slot">
                    <TechFloaters technologies={projects[active].technologies ?? []} visible={settled && inView} compact={compact} demoIndex={demoTile} onInspect={() => setInspected((count) => count + 1)} />
                </div>
                <div aria-live={tour.open ? "off" : "polite"}>
                    <ProjectCaption
                        key={projects[active].id}
                        project={projects[active]}
                        onViewDetails={onOpen}
                        t={showcase}
                        className="orbit-caption"
                    />
                </div>
                <OrbitControls projects={projects} active={active} onGo={goTo} onStep={step} t={t} />
                {/* Inside the section's body: its arrow keys work from the tour's card. */}
                {tour.open && (
                    <OrbitTour
                        slotRef={slotRef}
                        unit={() => unitRef.current?.offsetWidth || Math.min(0.7 * window.innerWidth, 432)}
                        below={compact ? 0.54 : 0.36}
                        isPhone={projects[active].category === "mobile"}
                        hasTileNames={!compact}
                        drag={{ px: drag.stepPx, start: drag.onStart, move: drag.onMove, end: (turned) => drag.onEnd(turned, true) }}
                        onStep={step}
                        onTile={setDemoTile}
                        turns={turns}
                        inspected={inspected}
                        scrolls
                        reducedMotion={reducedMotion}
                        onClose={tour.close}
                        t={tourStrings}
                    />
                )}
            </div>
        </section>
    );
};

export default OrbitStatic;
