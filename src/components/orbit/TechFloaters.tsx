import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { getTechIcon, techIcons } from "../../constants/techIcons";
import { useMotionPreference } from "../../context/MotionPreference";
import "./techFloaters.css";

export interface TechFloatersProps {
    /** The front project's `technologies`, as written in constants/index.js. */
    technologies: string[];
    /** True once the ring has settled on this project; false while it turns. */
    visible: boolean;
    /** Smaller layout for phones. */
    compact?: boolean;
}

// MotionPreference.jsx is untyped JS whose context defaults to null; see
// AppPreviewPhone.tsx for the same cast.
const useSiteMotion = useMotionPreference as unknown as () => { reducedMotion: boolean };

type Slot = {
    /** Anchor on the card box, as a fraction of its width / height. */
    x: number;
    y: number;
    /** Offset from that anchor in "reach" units: half a tile's visible face
     *  plus a gap, so 1 puts the tile's face just clear of that edge. */
    dx: number;
    dy: number;
    /** Scale for depth: above 1 is nearer, below 1 farther (and dimmer). */
    depth: number;
};

// Tried in order; a slot whose tile would leave the screen (or reach the
// navbar) is skipped, so a wide card on a phone falls back to the arc above
// it while a narrow phone-shaped card keeps its sides. Every slot keeps the
// tile's face off the card and away from its lower half, where the caption,
// dots and buttons sit.
const SLOTS: Slot[] = [
    { x: 1, y: 0, dx: 1, dy: -0.9, depth: 1.08 },
    { x: 0, y: 0.04, dx: -1, dy: -0.8, depth: 0.96 },
    { x: 1, y: 0.42, dx: 1.15, dy: 0, depth: 0.84 },
    { x: 0, y: 0.46, dx: -1.15, dy: 0, depth: 0.9 },
    { x: 0.68, y: 0, dx: 0, dy: -1.9, depth: 0.8 },
    { x: 0.32, y: 0, dx: 0, dy: -2.05, depth: 0.98 },
    // Fallbacks in an arc above the card, for when the sides have no room.
    { x: 0.9, y: 0, dx: 0, dy: -1.2, depth: 1.04 },
    { x: 0.1, y: 0, dx: 0, dy: -1.2, depth: 0.96 },
    { x: 0.5, y: 0, dx: 0, dy: -1.7, depth: 0.86 },
    { x: 0.3, y: 0, dx: 0, dy: -2.6, depth: 0.82 },
    { x: 0.7, y: 0, dx: 0, dy: -2.7, depth: 0.8 },
];

/** Share of the 192px picture the tile's face covers (the rest is margin
 *  for its shadow and tilt). */
const FACE = 0.64;
const GAP = 8;
const EDGE = 8;
/** Below the navbar (and the phone's "skip" link under it). */
const TOP_CLEAR = 120;

type Box = {
    left: number;
    top: number;
    w: number;
    h: number;
    vw: number;
    /** Where the free sky above the card starts, on screen. */
    skyTop: number;
    /** OrbitStatic: keep the sky over the front card, off its neighbours. */
    narrowSky: boolean;
};

// Phones: the tiles leave the card alone and fill the empty sky between the
// "skip" link and the hole, as a loose constellation. Centres as fractions of
// that region, one layout per count, with a depth each (nearer = larger).
const SKY: [number, number, number][][] = [
    [],
    [[0.5, 0.5, 1.05]],
    [[0.3, 0.4, 1.05], [0.7, 0.62, 0.9]],
    [[0.18, 0.36, 1], [0.5, 0.64, 1.08], [0.82, 0.34, 0.88]],
    [[0.16, 0.3, 1.04], [0.6, 0.24, 0.86], [0.38, 0.74, 0.94], [0.84, 0.7, 1.06]],
    [[0.14, 0.3, 1.02], [0.5, 0.2, 0.86], [0.86, 0.32, 1.06], [0.3, 0.76, 0.92], [0.7, 0.78, 1]],
    [[0.08, 0.24, 1.04], [0.5, 0.18, 0.86], [0.92, 0.28, 0.98], [0.12, 0.76, 0.9], [0.5, 0.8, 1.08], [0.88, 0.74, 0.88]],
];
/** The sky starts under the navbar and the "skip" link... */
const SKY_TOP = 110;
/** ...and stops this far above the front card. */
const SKY_GAP = 18;
/** Where the face's lower edge sits in the 192px picture, for the label. */
const FACE_BOTTOM = 0.8;

const TUCK_MS = 200;
const TRAVEL = 18;

// Every tile is ~4 KB, so warming the whole set once (when the browser is
// idle) covers the neighbouring projects without tracking which ones they are.
let preloaded = false;
const preloadAll = () => {
    if (preloaded) return;
    preloaded = true;
    const run = () => {
        const seen = new Set<string>();
        for (const { src } of Object.values(techIcons) as { src: string }[]) {
            if (seen.has(src)) continue;
            seen.add(src);
            const img = new Image();
            img.decoding = "async";
            img.src = src;
        }
    };
    if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 3000 });
    else setTimeout(run, 1200);
};

const TechFloaters = ({ technologies, visible, compact = false }: TechFloatersProps) => {
    const { reducedMotion } = useSiteMotion();
    const rootRef = useRef<HTMLDivElement>(null);
    const parRefs = useRef<(HTMLSpanElement | null)[]>([]);
    const depthsRef = useRef<number[]>([]);

    const key = technologies.join("|");
    // The set on screen lags the prop: a new project's set only swaps in once
    // the old one has tucked away.
    const [shownKey, setShownKey] = useState(key);
    const [isIn, setIsIn] = useState(false);
    const [onScreen, setOnScreen] = useState(true);
    // The card box on screen, measured each time the tiles come out (the
    // stage moves it with a transform, which no observer would report).
    const [box, setBox] = useState<Box | null>(null);

    useEffect(preloadAll, []);

    useEffect(() => {
        let raf = 0;
        let timer = 0;
        if (!visible) {
            setIsIn(false);
            if (shownKey !== key) timer = window.setTimeout(() => setShownKey(key), TUCK_MS);
        } else if (shownKey !== key) {
            setIsIn(false);
            timer = window.setTimeout(() => setShownKey(key), isIn ? TUCK_MS : 0);
        } else {
            // Two frames so the tucked styles are committed before the
            // transition to the shown ones starts (also on first mount).
            raf = requestAnimationFrame(() => {
                const r = rootRef.current?.getBoundingClientRect();
                if (r) {
                    // The pinned phone stage owns the whole screen, so its sky
                    // starts under the navbar. OrbitStatic scrolls with a title
                    // above it, so there the sky is the ring's own top strip.
                    const ring = rootRef.current?.closest(".orbit-static")?.querySelector(".orbit-ring");
                    const skyTop = ring ? ring.getBoundingClientRect().top : SKY_TOP;
                    const next = { left: r.left, top: r.top, w: r.width, h: r.height, vw: window.innerWidth, skyTop, narrowSky: !!ring };
                    setBox((b) =>
                        b && Math.abs(b.left - next.left) < 1 && Math.abs(b.top - next.top) < 1 && b.w === next.w && b.h === next.h && b.vw === next.vw && Math.abs(b.skyTop - next.skyTop) < 1
                            ? b
                            : next,
                    );
                }
                raf = requestAnimationFrame(() => setIsIn(true));
            });
        }
        return () => {
            cancelAnimationFrame(raf);
            clearTimeout(timer);
        };
        // isIn is read only to pick the delay; reacting to it would loop.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible, key, shownKey]);

    // Pause the idle float whenever the stage is scrolled away.
    useEffect(() => {
        const el = rootRef.current;
        if (!el || !("IntersectionObserver" in window)) return;
        const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { rootMargin: "120px" });
        io.observe(el);
        return () => io.disconnect();
    }, []);

    // Slight pointer parallax on desktop: one rAF per pointer move, written
    // straight to the tiles' parallax layer, nearer tiles moving more.
    const parallax = isIn && onScreen && !compact && !reducedMotion;
    useEffect(() => {
        if (!parallax || !window.matchMedia("(pointer: fine)").matches) return;
        let raf = 0;
        let px = 0;
        let py = 0;
        const apply = () => {
            raf = 0;
            parRefs.current.forEach((el, i) => {
                if (!el) return;
                const k = (depthsRef.current[i] ?? 1) * 10;
                el.style.transform = `translate3d(${(px * k).toFixed(2)}px, ${(py * k).toFixed(2)}px, 0)`;
            });
        };
        const onMove = (e: PointerEvent) => {
            px = e.clientX / window.innerWidth - 0.5;
            py = e.clientY / window.innerHeight - 0.5;
            if (!raf) raf = requestAnimationFrame(apply);
        };
        window.addEventListener("pointermove", onMove, { passive: true });
        return () => {
            window.removeEventListener("pointermove", onMove);
            cancelAnimationFrame(raf);
        };
    }, [parallax]);

    const layout = useMemo(() => {
        const names = shownKey ? shownKey.split("|") : [];
        // Spelling variants (NextJS / Next.js) share one tile; show it once.
        const seen = new Set<string>();
        const icons = names
            .map((n) => getTechIcon(n) as { slug: string; label: string; src: string | null })
            .filter((ic) => !seen.has(ic.slug) && seen.add(ic.slug));

        if (compact && box) {
            const sky = skyLayout(icons.slice(0, 6), box);
            if (sky) return sky;
        }
        const max = compact ? 4 : 6;
        const size = compact ? 64 : 104;
        icons.splice(max);

        const picked: { s: Slot; cx: number; cy: number; ax: number; ay: number; half: number }[] = [];
        for (const s of SLOTS) {
            if (picked.length === icons.length) break;
            const half = (size * FACE * s.depth) / 2;
            const reach = half + GAP;
            const cx = s.dx * reach;
            const cy = s.dy * reach;
            // Where it lands in the box (or on screen, once measured).
            const w = box?.w ?? 300;
            const h = box?.h ?? 300;
            const ax = (box?.left ?? 0) + s.x * w + cx;
            const ay = (box?.top ?? 0) + s.y * h + cy;
            if (box) {
                // Room for the face plus its idle bob and sway.
                const pad = half + 6;
                if (ax - pad < EDGE || ax + pad > box.vw - EDGE || ay - pad < TOP_CLEAR) continue;
            }
            // Never on top of a tile already placed.
            if (picked.some((p) => Math.hypot(p.ax - ax, p.ay - ay) < p.half + half + GAP)) continue;
            picked.push({ s, cx, cy, ax, ay, half });
        }

        depthsRef.current = picked.map(({ s }) => s.depth);
        const out = picked.map(({ s, cx, cy }, i) => {
            const icon = icons[i];
            // Tucked position: a few px back toward the card's centre.
            const vx = (s.x - 0.5) * (box?.w ?? 300) + cx;
            const vy = (s.y - 0.5) * (box?.h ?? 300) + cy;
            const len = Math.hypot(vx, vy) || 1;
            const style = {
                left: `calc(${s.x * 100}% + ${cx.toFixed(1)}px)`,
                top: `calc(${s.y * 100}% + ${cy.toFixed(1)}px)`,
                "--tf-size": `${size}px`,
                "--tf-depth": s.depth,
                "--tf-alpha": s.depth < 0.88 ? 0.9 : 1,
                "--tf-dx": `${((-vx / len) * TRAVEL).toFixed(1)}px`,
                "--tf-dy": `${((-vy / len) * TRAVEL).toFixed(1)}px`,
                "--tf-r0": `${i % 2 ? 10 : -10}deg`,
                "--tf-delay": `${i * 70}ms`,
                "--tf-bob": `${3.4 + ((i * 0.7) % 1.6)}s`,
                "--tf-swayd": `${4.6 + ((i * 1.1) % 2)}s`,
                "--tf-phase": `${-i * 1.3}s`,
            } as CSSProperties;
            return { icon, style, far: s.depth < 0.88 };
        });
        return { sky: false, tiles: out };
    }, [shownKey, compact, box]);

    // Phones skip the idle float: measured at 4x CPU throttle on the phone
    // stage it added several ms per frame while the ring settled.
    // (Drifting three group layers instead of every tile was tried for the
    // sky layout too: still 2-4 ms per frame at rest, so phones stay still.)
    const idle = isIn && onScreen && !reducedMotion && !compact;
    const cls = [
        "tf-root",
        isIn && "is-in",
        idle && "is-live",
        compact && "is-compact",
        layout.sky && "is-sky",
        reducedMotion && "is-still",
    ]
        .filter(Boolean)
        .join(" ");

    const renderTile = ({ icon, style, far }: Tile, i: number) => (
        <span key={icon.slug} className="tf-slot" style={style} data-far={far || undefined}>
            <span
                className="tf-par"
                ref={(el) => {
                    parRefs.current[i] = el;
                }}
            >
                <span className="tf-bob">
                    <span className="tf-sway">
                        {icon.src ? (
                            <img className="tf-img" src={icon.src} alt="" draggable={false} decoding="async" />
                        ) : (
                            <span className="tf-text">{icon.label}</span>
                        )}
                    </span>
                </span>
            </span>
            {layout.sky && <span className="tf-label">{icon.label}</span>}
        </span>
    );

    return (
        <div ref={rootRef} className={cls} aria-hidden="true">
            {layout.tiles.map(renderTile)}
        </div>
    );
};

type Icon = { slug: string; label: string; src: string | null };
type Tile = { icon: Icon; style: CSSProperties; far: boolean };

/**
 * Phones: spreads the tiles over the free sky above the card, or returns
 * null when that strip is too short (then they go around the card). Positions
 * are relative to the card's box, since that is what the tiles live in.
 */
function skyLayout(icons: Icon[], box: Box): { sky: true; tiles: Tile[] } | null {
    const n = icons.length;
    if (!n) return { sky: true, tiles: [] };
    const spread = box.w * 0.06;
    const x0 = Math.max(EDGE + 4, box.narrowSky ? box.left - spread : 0);
    const x1 = Math.min(box.vw - EDGE - 4, box.narrowSky ? box.left + box.w + spread : Infinity);
    const y0 = box.skyTop;
    const y1 = box.top - SKY_GAP;
    const w = x1 - x0;
    const h = y1 - y0;
    // A tile's footprint is its face plus the label under it.
    // One row packs tighter: its labels have no row under them to clash with.
    const fit = (rows: number) => Math.min(116, h / rows / 1.05, w / Math.ceil(n / rows) / (rows === 1 ? 1 : 1.12));
    let rows = n > 3 ? 2 : 1;
    let size = fit(rows);
    let spots = SKY[n];
    if (size < 84 && rows === 2) {
        // A short sky (small phones): one wavy row, if the tiles still read.
        rows = 1;
        size = fit(1);
        spots = icons.map((_, i) => [0.04 + (0.92 * i) / (n - 1), i % 2 ? 0.66 : 0.34, i % 2 ? 0.9 : 1.04]);
        if (size < 66) return null;
    } else if (size < 76) return null;

    const tiles = spots.map(([fx, fy, depth], i) => {
        const s = size * depth;
        // Keep the whole face and label inside the region.
        const half = (s * FACE) / 2;
        const cx = x0 + half + fx * (w - 2 * half);
        const cy = y0 + half + fy * (h - 2 * half - s * 0.24);
        const left = cx - box.left;
        const top = cy - box.top;
        // Tucked: a few px down toward the card.
        const vx = box.left + box.w / 2 - cx;
        const vy = box.top + box.h / 2 - cy;
        const len = Math.hypot(vx, vy) || 1;
        const style = {
            left: `${left.toFixed(1)}px`,
            top: `${top.toFixed(1)}px`,
            "--tf-size": `${size.toFixed(1)}px`,
            "--tf-depth": depth,
            "--tf-alpha": depth < 0.9 ? 0.88 : 1,
            "--tf-dx": `${((vx / len) * TRAVEL).toFixed(1)}px`,
            "--tf-dy": `${((vy / len) * TRAVEL).toFixed(1)}px`,
            "--tf-r0": `${i % 2 ? 10 : -10}deg`,
            "--tf-delay": `${i * 70}ms`,
            "--tf-label-top": `${(FACE_BOTTOM * 100).toFixed(0)}%`,
        } as CSSProperties;
        return { icon: icons[i], style, far: depth < 0.9 };
    });
    return { sky: true, tiles };
}

export default TechFloaters;
