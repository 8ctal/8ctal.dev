import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { LOOP_ANGLES, SCENES } from "./sceneScript";
import "./agentScene.css";

/*
 * The props around the particle agent, one scene per chapter, so a chapter
 * can be understood without reading it. Every prop is a DOM layer over the
 * figure's box (the same box the figure is fitted to).
 *
 * TWO KINDS OF SIZE, ON PURPOSE. The 3D tiles, the hand and the cards are the
 * site's standard tile size (`tile`: 104 px, 100 px on phones, the same as
 * the project orbit's TechFloaters), whatever size the figure is drawn at. The
 * places they go are measured on the figure, which scales with its box: the
 * figure is drawn by ParticleAgent's UNITS_PER_SLOT, so in hundredths of the
 * box's height (`c` below) the middle of the head is 25.6 from the top, the
 * head is about ±19 wide, the chin at 47.8, the chest about 64 and the
 * shoulders about ±44. So each scene is laid out in pixels from the measured
 * box, and every resting prop is pulled back inside the box (which is the
 * screen's width on phones), so nothing runs off screen.
 *
 * Motion is CSS keyframes on transform and opacity only, one loop of the
 * scene's `dur` (sceneScript.ts, which also moves the agent in step); the
 * distances a prop travels are handed to its keyframes as CSS variables. An
 * element's own style, with no animation, is its pose in the still picture:
 * with reduced motion the animations are switched off and every scene shows
 * its key moment.
 */

const src = (name: string) => `/images/tech3d/${name}.webp`;

type Vars = Record<`--${string}`, string | number>;

/** The measured box and the tile size: everything a layout needs. */
interface Box {
    w: number;
    h: number;
    /** One hundredth of the box's height, in px. */
    c: number;
    T: number;
    /** Keeps a prop of size `s` centred at `x` inside the box. */
    fit: (x: number, s: number) => number;
}

const px = (n: number) => `${n.toFixed(1)}px`;

/** A prop centred at (x, y) px from the top middle of the box, `s` px wide (`hgt` tall). */
const At = ({ x, y, s, hgt, className, children, style }: {
    x: number;
    y: number;
    s: number;
    hgt?: number;
    className: string;
    children?: ReactNode;
    style?: Vars;
}) => (
    <span
        className={`as-at ${className}`}
        style={{
            left: `calc(50% + ${px(x)})`,
            top: px(y),
            width: px(s),
            height: px(hgt ?? s),
            marginLeft: px(-s / 2),
            marginTop: px(-(hgt ?? s) / 2),
            ...style,
        } as CSSProperties}
    >
        {children}
    </span>
);

const Img = ({ name }: { name: string }) => <img src={src(name)} alt="" draggable={false} decoding="async" className="as-img" />;

const Tile = ({ name, ...props }: Omit<Parameters<typeof At>[0], "children"> & { name: string }) => (
    <At {...props}>
        <Img name={name} />
    </At>
);

/** A thin line between two points (px), drawn out from its start. */
const Line = ({ from, to, className, style }: { from: [number, number]; to: [number, number]; className: string; style?: Vars }) => {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    return (
        <span
            className={`as-line ${className}`}
            style={{
                left: `calc(50% + ${px(from[0])})`,
                top: px(from[1]),
                width: px(Math.hypot(dx, dy)),
                rotate: `${((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1)}deg`,
                ...style,
            } as CSSProperties}
        />
    );
};

/** Offsets handed to keyframes. */
const off = (name: string, x: number, y: number): Vars => ({ [`--${name}x`]: px(x), [`--${name}y`]: px(y) });

/** Where the head and body are, from the box. */
const anchors = ({ c }: Box) => ({ headY: 25.6 * c, headR: 19 * c, chinY: 47.8 * c, chestY: 64 * c, shoulder: 44 * c });

/* ── 1. Agentic development: a goal appears; he looks at it, then at you. ── */
const Agentic = ({ box }: { box: Box }) => {
    const { T, fit } = box;
    const { headY, headR } = anchors(box);
    const gx = fit(headR + 0.95 * T, T);
    return (
        <>
            <Line from={[0, headY]} to={[gx, headY]} className="s1-tether" />
            <At x={gx} y={headY} s={1.5 * T} className="as-ring s1-ring" />
            <At x={gx} y={headY} s={1.5 * T} className="as-ring s1-ring s1-ring--late" />
            <Tile name="concept-target" x={gx} y={headY} s={T} className="s1-goal" />
        </>
    );
};

/* ── 2. Tool selection: tools orbit; one is tried and sent back, one kept. ── */
const ORBIT = ["googlegemini", "huggingface", "langchain", "modelcontextprotocol"];
/** A ring round the head: wider than the head, but never past the box's sides. */
const ringOf = (box: Box) => {
    const { headY, headR } = anchors(box);
    return { cy: headY + 4 * box.c, r: Math.min(headR + 0.85 * box.T, box.w / 2 - 0.5 * box.T - 4) };
};
const Literacy = ({ box }: { box: Box }) => {
    const { T, fit } = box;
    const { cy, r } = ringOf(box);
    // Tried below the ring, where nothing orbits.
    const iy = cy + r + 0.55 * T;
    const vx = fit(1.08 * T, T);
    return (
        <>
            <At x={0} y={cy} s={2 * r} className="s2-orbit">
                {ORBIT.map((name, i) => {
                    const a = (i / ORBIT.length) * Math.PI * 2 - Math.PI / 4;
                    return (
                        <At key={name} x={Math.cos(a) * r} y={r + Math.sin(a) * r} s={T} className="s2-slot">
                            <span className="s2-counter">
                                <Img name={name} />
                            </span>
                        </At>
                    );
                })}
            </At>
            <At x={0} y={iy} s={2.4 * T} className="as-glow s2-glow" />
            <Tile name="ollama" x={0} y={iy} s={T} className="s2-a" style={{ ...off("f", -r, cy - r - iy), ...off("e", r, cy - r - iy) }} />
            <Tile name="concept-x" x={vx} y={iy} s={T} className="s2-ax" />
            <Tile name="claude" x={0} y={iy} s={T} className="s2-b" style={off("f", r, cy - r - iy)} />
            <Tile name="concept-check" x={vx} y={iy} s={T} className="s2-bcheck" />
        </>
    );
};

/* ── 3. Context engineering: scraps fly in; noise falls, three cards stay. ── */
const SCRAPS = [
    { side: -1, fy: -0.6, good: true, delay: 0 },
    { side: 1, fy: -0.3, good: false, delay: 0.6 },
    { side: -1, fy: 0.5, good: false, delay: 1.2 },
    { side: 1, fy: 0.6, good: true, delay: 1.8 },
    { side: -1, fy: -1.1, good: false, delay: 2.4 },
    { side: 1, fy: -1, good: true, delay: 3 },
];
const CARDS = ["concept-target", "concept-file-text", "concept-list-checks"];
const Context = ({ box }: { box: Box }) => {
    const { T, w, h, fit } = box;
    const { headY } = anchors(box);
    const ry = headY + 0.25 * T;
    const rowY = Math.max(64 * box.c, ry + 1.25 * T);
    let good = 0;
    return (
        <>
            {SCRAPS.map((s, i) => {
                const card = s.good ? good++ : -1;
                const rx = s.side * 0.12 * T;
                const cx = fit((card - 1) * 1.08 * T, T);
                const from = off("f", s.side * (w / 2 + T) - rx, s.fy * T);
                return (
                    <span key={i}>
                        <At
                            x={rx}
                            y={ry}
                            s={T}
                            hgt={1.2 * T}
                            className={`as-paper ${s.good ? "s3-good" : "s3-noise"}`}
                            style={{ ...from, "--fall": px(h * 0.55), "--delay": `${s.delay}s` }}
                        >
                            <i />
                            <i />
                            <i />
                        </At>
                        {s.good && (
                            <Tile
                                name={CARDS[card]}
                                x={cx}
                                y={rowY}
                                s={T}
                                className="s3-card"
                                style={{ "--delay": `${s.delay}s`, ...off("f", rx - cx, ry - rowY) }}
                            />
                        )}
                    </span>
                );
            })}
        </>
    );
};

/* ── 4. Harness engineering: tools, memory, evals, loop and logs wired round him. ── */
const HARNESS = ["concept-settings", "concept-database", "concept-list-checks", "concept-repeat", "concept-terminal"];
const Harness = ({ box }: { box: Box }) => {
    const { T, c, fit } = box;
    const { headY, headR, shoulder } = anchors(box);
    const side = fit(headR + 0.85 * T, T);
    const low = fit(shoulder * 0.7 + 0.3 * T, T);
    const lowY = 66 * c;
    const hub: [number, number] = [0, 60 * c];
    const spots: [number, number][] = [
        [-side, headY],
        [side, headY],
        [-low, lowY],
        [low, lowY],
        [0, headY - 22 * c - 0.62 * T],
    ];
    const left = Math.max(-box.w / 2 + 2, -Math.max(side, low) - 0.62 * T);
    const top = spots[4][1] - 0.62 * T;
    const bottom = lowY + 0.75 * T;
    return (
        <>
            <At x={0} y={(top + bottom) / 2} s={-2 * left} hgt={bottom - top} className="s4-frame" />
            {spots.map((p, i) => (
                <Line key={`l${i}`} from={p} to={hub} className="s4-spoke" style={{ "--i": i }} />
            ))}
            {spots.map((p, i) => (
                <span key={HARNESS[i]}>
                    <At x={p[0]} y={p[1]} s={1.8 * T} className={i === 0 ? "as-glow s4-halo s4-first" : "as-glow s4-halo"} style={{ "--i": i }} />
                    <Tile name={HARNESS[i]} x={p[0]} y={p[1]} s={T} className={i === 0 ? "s4-tile s4-first" : "s4-tile"} style={{ "--i": i }} />
                </span>
            ))}
        </>
    );
};

/* ── 5. Delegation: two helpers split off, work in parallel, results merge. ── */
const Delegation = ({ box }: { box: Box }) => {
    const { T, c, fit } = box;
    // The helpers are copies of the figure: they scale with it, but never
    // below a tile.
    const mini = Math.max(T, 30 * c);
    const mx = fit(44 * c, mini);
    const my = 52 * c;
    const ty = my - mini * 0.5 - 0.45 * T;
    const hub: [number, number] = [0, 62 * c];
    return (
        <>
            {[-1, 1].map((side) => {
                const x = side * mx;
                return (
                    <span key={side} className={side < 0 ? "s5-l" : "s5-r"}>
                        <At x={x} y={my} s={mini} className="s5-mini" style={off("f", -x * 0.7, 0)}>
                            <img src="/images/ai/mini-agent.webp" alt="" draggable={false} decoding="async" className="as-img" />
                        </At>
                        <Tile name={side < 0 ? "concept-terminal" : "concept-search"} x={x} y={ty} s={T} className="s5-task" style={off("f", hub[0] - x, hub[1] - ty)} />
                        <At x={x} y={my + mini * 0.5 + 10} s={T} hgt={6} className="s5-bar">
                            <i />
                        </At>
                        <Tile name="concept-check" x={x} y={ty} s={T} className="s5-done" style={off("t", hub[0] - x, hub[1] - ty)} />
                    </span>
                );
            })}
            <Tile name="concept-git-merge" x={hub[0]} y={hub[1]} s={T} className="s5-merge" />
        </>
    );
};

/* ── 6. Human approval: the deploy waits at a locked gate until a hand taps it. ── */
const Checkpoints = ({ box }: { box: Box }) => {
    const { T, c, w } = box;
    const gy = 56 * c;
    const gx = Math.min(w / 2 - 0.55 * T - 4, 0.85 * 44 * c + 0.3 * T);
    const rx = gx - 1.05 * T;
    const hand = 1.3 * T;
    // The fingertip is near the bottom right of the picture.
    const hx = gx - 0.3 * hand;
    const hy = gy - 0.42 * hand;
    return (
        <>
            <At x={gx} y={gy - 0.5 * T} s={0.36 * T} hgt={0.9 * T} className="s6-door s6-door--top" style={{ "--open": px(0.95 * T) }} />
            <At x={gx} y={gy + 0.5 * T} s={0.36 * T} hgt={0.9 * T} className="s6-door s6-door--bottom" style={{ "--open": px(0.95 * T) }} />
            <At x={rx} y={gy} s={1.5 * T} className="as-ring s6-wait" />
            <Tile name="concept-rocket" x={rx} y={gy} s={T} className="s6-rocket" style={{ ...off("f", -rx, 8 * c), ...off("g", gx - rx, 0), ...off("u", gx - rx, -gy - T) }} />
            <Tile name="concept-lock" x={gx} y={gy} s={T} className="s6-lock" />
            <Tile name="concept-check" x={gx} y={gy} s={T} className="s6-ok" />
            <At x={hx} y={hy} s={hand} className="s6-hand" style={{ "--lift": px(-1.6 * T) }}>
                <img src="/images/billiards/hand-point-down.webp" alt="" draggable={false} decoding="async" className="as-img" />
            </At>
        </>
    );
};

/* ── 7. Verification: a beam reads the output; one invented line is struck out. ── */
const ROWS = [0.92, 0.7, 0.84, 0.6];
const Verification = ({ box }: { box: Box }) => {
    const { T, c, fit } = box;
    const { headR } = anchors(box);
    const cw = 2.1 * T;
    const ch = 2.2 * T;
    const cx = fit(headR + 0.45 * cw, cw);
    const cy = 54 * c;
    const sx = fit(cx + cw / 2 - 0.15 * T, T);
    return (
        <>
            <At x={cx} y={cy} s={cw} hgt={ch} className="s7-card" style={{ "--beam": px(ch) }}>
                {ROWS.map((wid, i) => (
                    <span key={i} className={`s7-row s7-row--${i}`} data-bad={i === 2 || undefined}>
                        <span className="s7-bar" style={{ width: `${wid * 100}%` }}>
                            {i === 2 && <i className="s7-strike" />}
                        </span>
                        <i className={`s7-mark s7-mark--${i}`} data-x={i === 2 || undefined} />
                    </span>
                ))}
                <i className="s7-beam" />
            </At>
            <Tile name="concept-check" x={sx} y={cy - ch / 2} s={T} className="s7-stamp" />
        </>
    );
};

/* ── 8. Guardrails: a dangerous command hits the shield and bounces back. ── */
const Guardrails = ({ box }: { box: Box }) => {
    const { T, c, fit } = box;
    const { headY, headR } = anchors(box);
    const shield = 1.15 * T;
    const sx = fit(headR + 0.95 * T, shield);
    const sy = headY;
    // At rest (the still): just bounced off, below and inside the shield.
    const bx = sx - 1.05 * T;
    const by = sy + 1.05 * T;
    return (
        <>
            <At x={sx} y={sy} s={2.2 * T} className="as-glow s8-flare" />
            <Tile name="concept-shield" x={sx} y={sy} s={shield} className="s8-shield" />
            <At
                x={bx}
                y={by}
                s={T}
                className="s8-bad"
                style={{ ...off("f", -bx, 62 * c - by), ...off("i", sx - 0.8 * T - bx, sy + 0.1 * T - by), ...off("o", -0.5 * T, 1.2 * T) }}
            >
                <i className="s8-aura" />
                <Img name="concept-terminal" />
                <img src={src("concept-x")} alt="" draggable={false} className="s8-x" />
            </At>
        </>
    );
};

/* ── 9. Automation: trigger, work, tool, result, and round again. ── */
const LOOP = ["telegram", "concept-settings", "odoo", "concept-check"];
const Automation = ({ box }: { box: Box }) => {
    const { T } = box;
    const { cy, r } = ringOf(box);
    return (
        <>
            <At x={0} y={cy} s={2 * r} className="s9-ring" />
            <At x={0} y={cy} s={2 * r} className="s9-orbit">
                <i className="s9-packet" />
            </At>
            {LOOP.map((name, i) => {
                const a = (LOOP_ANGLES[i] * Math.PI) / 180;
                return (
                    <Tile
                        key={name}
                        name={name}
                        x={Math.cos(a) * r}
                        y={cy + Math.sin(a) * r}
                        s={T}
                        className="s9-tile"
                        style={{ "--phase": ((LOOP_ANGLES[i] + 90) / 360).toFixed(3) }}
                    />
                );
            })}
        </>
    );
};

const BODIES: Record<string, (props: { box: Box }) => ReactNode> = {
    agentic: Agentic,
    literacy: Literacy,
    context: Context,
    harness: Harness,
    delegation: Delegation,
    checkpoints: Checkpoints,
    verification: Verification,
    guardrails: Guardrails,
    automation: Automation,
};

/**
 * The scene for chapter `id`, laid over the figure's box (`className` places
 * it the same way as the figure's slot). `tile`: the standard tile size in
 * px. `still`: the key moment, no motion.
 */
const AgentScene = ({ id, still, className, tile }: { id: string; still: boolean; className: string; tile: number }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [size, setSize] = useState<{ w: number; h: number } | null>(null);

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        const read = () => {
            const w = el.offsetWidth;
            const h = el.offsetHeight;
            setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
        };
        read();
        const ro = new ResizeObserver(read);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    const Body = BODIES[id];
    if (!Body) return null;
    const box: Box | null = size && {
        ...size,
        c: size.h / 100,
        T: tile,
        fit: (x, s) => Math.max(-size.w / 2 + s / 2 + 4, Math.min(size.w / 2 - s / 2 - 4, x)),
    };
    return (
        <div
            ref={ref}
            className={`as-scene as-scene--${id} ${className}`}
            data-still={still || undefined}
            style={{ "--dur": `${SCENES[id]?.dur ?? 8000}ms`, "--T": `${tile}px` } as CSSProperties}
            aria-hidden="true"
        >
            {box && box.w > 0 && <Body box={box} />}
        </div>
    );
};

export default AgentScene;
