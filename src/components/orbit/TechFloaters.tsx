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

/** Share of the 192px picture the tile's face covers (the rest is margin
 *  for its shadow and tilt). */
const FACE = 0.64;
const EDGE = 8;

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
    /** The phone stage's "skip projects" link, which the tiles keep clear of. */
    skip: { left: number; bottom: number } | null;
};

// Above the card: the tiles leave the card alone and fill the free sky over
// it as a loose constellation. Their size is one constant per device class,
// whatever the project, card shape, count or label: a band too small for
// every tile shows fewer of them (the caption badges list them all), never
// smaller ones.
const SKY_SIZE = { phone: 100, desk: 104 };
/** Fixed per-position depth, nearly 1 so every tile reads the same size. */
const SKY_DEPTH = [1.03, 0.97, 1, 0.96, 1.04, 0.98];
/** The sky starts under the navbar and the "skip" link... */
const SKY_TOP = 132;
/** Phones: the navbar's ball and buttons end about here. */
const NAV_CLEAR = 86;
/** ...and stops this far above the front card. */
const SKY_GAP = 18;
/** Desktop: how tall the band of sky over the card may get. */
const DESK_SKY = 230;
/** ...and how wide, at least. */
const DESK_MIN_W = 540;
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
                    const sk = rootRef.current?.closest(".hero-stage")?.querySelector(".orbit-skip")?.getBoundingClientRect();
                    const skip = sk && sk.width ? { left: sk.left, bottom: sk.bottom } : null;
                    const next = { left: r.left, top: r.top, w: r.width, h: r.height, vw: window.innerWidth, skyTop, narrowSky: !!ring, skip };
                    setBox((b) =>
                        b && Math.abs(b.left - next.left) < 1 && Math.abs(b.top - next.top) < 1 && b.w === next.w && b.h === next.h && b.vw === next.vw && Math.abs(b.skyTop - next.skyTop) < 1 && b.skip?.bottom === next.skip?.bottom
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
                // Alternate tiles move a little more, as if nearer.
                const k = i % 2 ? 8 : 12;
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

        // Nothing to place until the card box has been measured (that happens
        // just before the tiles come out).
        return box ? skyLayout(icons, box, compact) : { sky: true as const, tiles: [] as Tile[] };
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
            {layout.sky && compact && <span className="tf-label">{icon.label}</span>}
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
 * Spreads the tiles over the free sky above the card. Positions are relative
 * to the card's box, since that is what the tiles live in.
 */
function skyLayout(all: Icon[], box: Box, compact: boolean): { sky: true; tiles: Tile[] } {
    const size = compact ? SKY_SIZE.phone : SKY_SIZE.desk;
    const face = size * FACE;
    const cellW = face + (compact ? 22 : 30);
    const labelH = compact ? 18 : 0;
    const cellH = face + labelH + 12;

    // Phones use the screen's width; desktop a band centred on the card, at
    // least DESK_MIN_W wide, so a narrow phone-shaped card gets the same room.
    let x0 = EDGE + 4;
    let x1 = box.vw - EDGE - 4;
    if (!compact || box.narrowSky) {
        const half = Math.max((box.w * 1.24) / 2, compact ? 0 : DESK_MIN_W / 2);
        const mid = box.left + box.w / 2;
        x0 = Math.max(x0, mid - half);
        x1 = Math.min(x1, mid + half);
    }
    const y1 = box.top - SKY_GAP;
    let y0 = compact ? box.skyTop : Math.max(box.skyTop, y1 - DESK_SKY);
    if (compact && box.skip) {
        y0 = Math.max(y0, box.skip.bottom + 8);
        // Too short under the link (a tall card on a small phone): rise into
        // the strip beside it instead, under the navbar. Fewer tiles fit.
        if (y1 - y0 < cellH) {
            y0 = NAV_CLEAR;
            x1 = Math.min(x1, box.skip.left - 8);
        }
    }
    // No sky at all: one row just above the card, rather than none.
    if (y1 - y0 < cellH) y0 = y1 - cellH;
    const w = x1 - x0;
    const h = y1 - y0;

    const maxCols = Math.max(1, Math.floor(w / cellW));
    const maxRows = Math.max(1, Math.floor(h / cellH));
    const count = Math.min(all.length, 6, maxCols * maxRows);
    const icons = all.slice(0, count);
    let rows = Math.ceil(count / maxCols);
    // Two staggered rows read as a constellation rather than a shelf.
    if (rows === 1 && count > 3 && maxRows >= 2) rows = 2;

    const tiles: Tile[] = [];
    let i = 0;
    for (let k = 0; k < rows; k++) {
        const m = Math.ceil((count - i) / (rows - k));
        const band = h / rows;
        for (let j = 0; j < m; j++, i++) {
            const depth = SKY_DEPTH[i % SKY_DEPTH.length];
            // Even spacing across the band, rows nudged opposite ways, and a
            // small fixed vertical jitter so it is not a grid.
            const stagger = rows > 1 ? (k % 2 ? 1 : -1) * (w / m / 4) : 0;
            let cx = x0 + (w * (j + 0.5)) / m + stagger;
            cx = Math.min(x1 - cellW / 2, Math.max(x0 + cellW / 2, cx));
            let cy = y0 + band * (k + 0.5) + (j % 2 ? 1 : -1) * band * 0.12 - labelH / 2;
            cy = Math.min(y1 - face / 2 - labelH, Math.max(y0 + face / 2, cy));
            const vx = box.left + box.w / 2 - cx;
            const vy = box.top + box.h / 2 - cy;
            const len = Math.hypot(vx, vy) || 1;
            const style = {
                left: `${(cx - box.left).toFixed(1)}px`,
                top: `${(cy - box.top).toFixed(1)}px`,
                "--tf-size": `${size}px`,
                "--tf-depth": depth,
                "--tf-alpha": depth < 0.98 ? 0.9 : 1,
                "--tf-dx": `${((vx / len) * TRAVEL).toFixed(1)}px`,
                "--tf-dy": `${((vy / len) * TRAVEL).toFixed(1)}px`,
                "--tf-r0": `${i % 2 ? 10 : -10}deg`,
                "--tf-delay": `${i * 70}ms`,
                "--tf-label-top": `${(FACE_BOTTOM * 100).toFixed(0)}%`,
                "--tf-label-w": `${Math.round(cellW - 6)}px`,
                // Idle float (desktop only; phones hold still).
                "--tf-bob": `${3.4 + ((i * 0.7) % 1.6)}s`,
                "--tf-swayd": `${4.6 + ((i * 1.1) % 2)}s`,
                "--tf-phase": `${-i * 1.3}s`,
            } as CSSProperties;
            tiles.push({ icon: icons[i], style, far: depth < 0.98 });
        }
    }
    return { sky: true, tiles };
}

export default TechFloaters;
