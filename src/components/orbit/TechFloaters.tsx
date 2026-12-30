import {
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties,
    type KeyboardEvent as ReactKeyboardEvent,
    type PointerEvent as ReactPointerEvent,
} from "react";
import { getTechIcon, techIcons } from "../../constants/techIcons";
import { useLanguage } from "../../context/Language";
import { useMotionPreference } from "../../context/MotionPreference";
import "./techFloaters.css";

export interface TechFloatersProps {
    /** The front project's `technologies`, as written in constants/index.js. */
    technologies: string[];
    /** True once the ring has settled on this project; false while it turns. */
    visible: boolean;
    /** Smaller layout for phones: every tile has its name under it, so only
     *  the "+N" tile, whose names are not on screen, answers a tap. */
    compact?: boolean;
    /** Tile whose label the guided tour is showing (see OrbitTour.tsx). */
    demoIndex?: number | null;
    /** The visitor opened a tile's label themselves. */
    onInspect?: () => void;
}

// MotionPreference.jsx and Language.jsx are untyped JS whose contexts default
// to null; see AppPreviewPhone.tsx for the same casts.
const useSiteMotion = useMotionPreference as unknown as () => { reducedMotion: boolean };
const useSiteLanguage = useLanguage as unknown as () => { language: "es" | "en" };

const STRINGS = {
    es: {
        group: "Tecnologías",
        more: "más",
        moreAria: (names: string[]) => `+${names.length} tecnologías más: ${names.join(", ")}`,
    },
    en: {
        group: "Technologies",
        more: "more",
        moreAria: (names: string[]) => `+${names.length} more technologies: ${names.join(", ")}`,
    },
};

/** Share of the 192px picture the tile's face covers (the rest is margin
 *  for its shadow and tilt). */
const FACE = 0.64;
const EDGE = 8;
/** Viewport margin kept clear around an open glass label. */
const TIP_EDGE = 12;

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
    /** The phone stage's "skip projects" and help links, which the tiles keep clear of. */
    skip: { left: number; bottom: number } | null;
};

// Above the card: the tiles leave the card alone and fill the free sky over
// it as a loose constellation. Their size is one constant per device class,
// whatever the project, card shape, count or label: when a band is too small
// for every tile, the last visible slot becomes a "+N" tile in the same size
// and style so every technology stays reachable without shrinking tiles.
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
/** How long a tapped tile's glass label stays visible on a touch screen wide
 *  enough for the desktop layout. */
const TAP_BRIEF_MS = 1800;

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

const TechFloaters = ({ technologies, visible, compact = false, demoIndex = null, onInspect }: TechFloatersProps) => {
    const { reducedMotion } = useSiteMotion();
    const { language } = useSiteLanguage();
    const strings = STRINGS[language === "en" ? "en" : "es"];

    const rootRef = useRef<HTMLDivElement>(null);
    const slotRefs = useRef<(HTMLSpanElement | null)[]>([]);
    const parRefs = useRef<(HTMLSpanElement | null)[]>([]);
    const hitRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const tipRefs = useRef<(HTMLSpanElement | null)[]>([]);
    /** Distinguishes pointer clicks from keyboard focus so clicking a tile on
     *  desktop does not leave its tooltip pinned after the pointer leaves. */
    const pointerFocusRef = useRef(false);
    const lastPointerTypeRef = useRef<string>("mouse");
    const tapTimerRef = useRef<number>(0);

    const key = technologies.join("|");
    // The set on screen lags the prop: a new project's set only swaps in once
    // the old one has tucked away.
    const [shownKey, setShownKey] = useState(key);
    const [isIn, setIsIn] = useState(false);
    const [onScreen, setOnScreen] = useState(true);
    // The card box on screen, measured each time the tiles come out (the
    // stage moves it with a transform, which no observer would report).
    const [box, setBox] = useState<Box | null>(null);

    // Three separate activation sources so hover, keyboard focus and touch tap
    // never fight each other (e.g. no sticky hover after a phone tap).
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
    const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
    const [tappedIndex, setTappedIndex] = useState<number | null>(null);
    // Single tab stop for the whole tile group; arrow keys move it across tiles.
    const [rovingIndex, setRovingIndex] = useState(0);

    useEffect(preloadAll, []);

    // Reset interaction state whenever the tiles tuck away or swap projects.
    useEffect(() => {
        if (!visible || shownKey !== key) {
            window.clearTimeout(tapTimerRef.current);
            setHoveredIndex(null);
            setFocusedIndex(null);
            setTappedIndex(null);
            if (shownKey !== key) setRovingIndex(0);
        }
    }, [visible, key, shownKey]);

    useEffect(() => () => window.clearTimeout(tapTimerRef.current), []);

    // Track whether the most recent input was keyboard so focus from Tab/arrows
    // opens the glass label while focus from a mouse click does not pin it.
    useEffect(() => {
        const onKey = () => {
            pointerFocusRef.current = false;
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    }, []);

    // Close any tap-opened label/popover when tapping outside the tile group.
    useEffect(() => {
        if (tappedIndex === null) return undefined;
        const onOutside = (e: PointerEvent) => {
            if (e.target instanceof Node && rootRef.current?.contains(e.target)) return;
            window.clearTimeout(tapTimerRef.current);
            setTappedIndex(null);
        };
        document.addEventListener("pointerdown", onOutside, { passive: true });
        return () => document.removeEventListener("pointerdown", onOutside);
    }, [tappedIndex]);

    const measureBox = () => {
        const r = rootRef.current?.getBoundingClientRect();
        if (!r) return;
        // The pinned phone stage owns the whole screen, so its sky
        // starts under the navbar. OrbitStatic scrolls with a title
        // above it, so there the sky is the ring's own top strip.
        const ring = rootRef.current?.closest(".orbit-static")?.querySelector(".orbit-ring");
        const skyTop = ring ? ring.getBoundingClientRect().top : SKY_TOP;
        const sk = rootRef.current?.closest(".hero-stage")?.querySelector(".orbit-links")?.getBoundingClientRect();
        const skip = sk && sk.width ? { left: sk.left, bottom: sk.bottom } : null;
        const next: Box = {
            left: r.left,
            top: r.top,
            w: r.width,
            h: r.height,
            vw: window.innerWidth,
            skyTop,
            narrowSky: !!ring,
            skip,
        };
        setBox((b) =>
            b &&
            Math.abs(b.left - next.left) < 1 &&
            Math.abs(b.top - next.top) < 1 &&
            b.w === next.w &&
            b.h === next.h &&
            b.vw === next.vw &&
            Math.abs(b.skyTop - next.skyTop) < 1 &&
            b.skip?.bottom === next.skip?.bottom
                ? b
                : next,
        );
    };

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
                measureBox();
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

    // Keep layout fresh if the viewport resizes while OrbitStatic stays visible.
    useEffect(() => {
        if (!visible) return undefined;
        let raf = 0;
        const onResize = () => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(measureBox);
        };
        window.addEventListener("resize", onResize);
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener("resize", onResize);
        };
    }, [visible]);

    // Pause the idle float whenever the stage is scrolled away.
    useEffect(() => {
        const el = rootRef.current;
        if (!el || !("IntersectionObserver" in window)) return;
        const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { rootMargin: "120px" });
        io.observe(el);
        return () => io.disconnect();
    }, []);

    const layout = useMemo(() => {
        const names = shownKey ? shownKey.split("|") : [];
        // Spelling variants (NextJS / Next.js) share one label; show it once.
        // Distinct labels that reuse the same icon (React vs React Native)
        // both stay reachable.
        const seen = new Set<string>();
        const icons = names
            .map((n) => getTechIcon(n) as Icon)
            .filter((ic) => !seen.has(ic.label) && seen.add(ic.label));

        // Nothing to place until the card box has been measured (that happens
        // just before the tiles come out).
        return box ? skyLayout(icons, box, compact) : { sky: true as const, tiles: [] as Tile[] };
    }, [shownKey, compact, box]);

    const tileCount = layout.tiles.length;
    const safeRoving = tileCount > 0 ? Math.min(rovingIndex, tileCount - 1) : 0;
    const rawActive = hoveredIndex ?? focusedIndex ?? tappedIndex ?? demoIndex;
    const activeIndex = rawActive !== null && rawActive < tileCount ? rawActive : null;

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
            for (let i = 0; i < tileCount; i++) {
                const el = parRefs.current[i];
                if (!el) continue;
                // Alternate tiles move a little more, as if nearer.
                const k = i % 2 ? 8 : 12;
                el.style.transform = `translate3d(${(px * k).toFixed(2)}px, ${(py * k).toFixed(2)}px, 0)`;
            }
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
    }, [parallax, tileCount]);

    // Position the active glass label above or below whichever stays clear of
    // the navbar/header and viewport edges, and clamp it horizontally in screen
    // space before paint so long names or "+N" lists never clip off-screen.
    useLayoutEffect(() => {
        if (activeIndex === null) return;
        const slotEl = slotRefs.current[activeIndex];
        const hitEl = hitRefs.current[activeIndex];
        const tipEl = tipRefs.current[activeIndex];
        const tile = layout.tiles[activeIndex];
        if (!slotEl || !hitEl || !tipEl || !tile) return;

        tipEl.style.setProperty("--tf-tip-x", "0px");
        const hitRect = hitEl.getBoundingClientRect();
        const tipRect = tipEl.getBoundingClientRect();

        const ring = rootRef.current?.closest(".orbit-static")?.querySelector(".orbit-ring");
        const navClear = compact ? 76 : 84;
        const safeTop = Math.max(navClear, ring ? ring.getBoundingClientRect().top : 0);
        const gap = 16;
        const needed = tipRect.height + gap;
        const roomAbove = hitRect.top - safeTop;
        const roomBelow = window.innerHeight - hitRect.bottom;
        const place: "above" | "below" = roomAbove >= needed || roomAbove >= roomBelow ? "above" : "below";
        slotEl.dataset.place = place;

        const centerX = hitRect.left + hitRect.width / 2;
        const halfW = tipRect.width / 2;
        const minX = TIP_EDGE;
        const maxX = window.innerWidth - TIP_EDGE;
        let shiftX = 0;
        if (centerX - halfW < minX) shiftX = minX - (centerX - halfW);
        else if (centerX + halfW > maxX) shiftX = maxX - (centerX + halfW);
        tipEl.style.setProperty("--tf-tip-x", `${(shiftX / tile.depth).toFixed(1)}px`);
    }, [activeIndex, compact, layout.tiles]);

    const handleGroupKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
        if (!tileCount) return;
        if (e.key === "Escape") {
            if (activeIndex !== null) {
                e.preventDefault();
                e.stopPropagation();
                e.nativeEvent.stopPropagation();
                window.clearTimeout(tapTimerRef.current);
                setHoveredIndex(null);
                setFocusedIndex(null);
                setTappedIndex(null);
            }
            return;
        }
        // Phones have one interactive tile at most: the arrows turn the ring.
        if (compact) return;

        let next: number | null = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (safeRoving + 1) % tileCount;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (safeRoving - 1 + tileCount) % tileCount;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = tileCount - 1;

        if (next === null) return;
        // Stop both React (OrbitStatic) and native window (HeroStage/PhoneStage)
        // arrow listeners so roving across tiles never turns the project ring.
        e.preventDefault();
        e.stopPropagation();
        e.nativeEvent.stopPropagation();
        pointerFocusRef.current = false;
        setRovingIndex(next);
        setFocusedIndex(next);
        hitRefs.current[next]?.focus();
    };

    const handlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
        pointerFocusRef.current = true;
        lastPointerTypeRef.current = e.pointerType || "mouse";
    };

    const handlePointerEnter = (i: number, e: ReactPointerEvent<HTMLButtonElement>) => {
        if (e.pointerType === "touch") return;
        setHoveredIndex(i);
        onInspect?.();
    };

    const handlePointerLeave = (i: number, e: ReactPointerEvent<HTMLButtonElement>) => {
        if (e.pointerType === "touch") return;
        setHoveredIndex((cur) => (cur === i ? null : cur));
    };

    const handleFocus = (i: number) => {
        setRovingIndex(i);
        if (pointerFocusRef.current) return;
        setFocusedIndex(i);
        onInspect?.();
    };

    const handleBlur = (i: number) => {
        setFocusedIndex((cur) => (cur === i ? null : cur));
    };

    const handleClick = (tile: Tile, i: number) => {
        window.clearTimeout(tapTimerRef.current);
        onInspect?.();
        if (tile.kind === "more") {
            // "+N" toggles open/closed on tap or click so every hidden name
            // stays readable without timing out mid-read.
            setTappedIndex((cur) => (cur === i ? null : i));
            return;
        }
        // Touch has no hover: a tap shows the label briefly instead.
        if (lastPointerTypeRef.current === "touch") {
            setTappedIndex((cur) => {
                if (cur === i) return null;
                tapTimerRef.current = window.setTimeout(() => {
                    setTappedIndex((now) => (now === i ? null : now));
                }, TAP_BRIEF_MS);
                return i;
            });
        }
    };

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

    const interactive = visible && tileCount > 0;

    const renderTile = (tile: Tile, i: number) => {
        const isActive = activeIndex === i;
        const isMore = tile.kind === "more";
        const ariaLabel = isMore
            ? strings.moreAria(tile.hidden.map((h) => h.label))
            : tile.icon.label;
        const underLabel = isMore ? strings.more : tile.icon.label;
        // Its name is already written under it, so there is nothing to open.
        const isPlain = compact && !isMore;

        const visual = (
            <span className="tf-visual">
                <span className="tf-lift">
                    <span className="tf-bob">
                        <span className="tf-sway">
                            {isMore ? (
                                <span className="tf-text tf-more" aria-hidden="true">
                                    +{tile.hidden.length}
                                </span>
                            ) : tile.icon.src ? (
                                <img
                                    className="tf-img"
                                    src={tile.icon.src}
                                    alt=""
                                    draggable={false}
                                    decoding="async"
                                />
                            ) : (
                                <span className="tf-text" aria-hidden="true">
                                    {tile.icon.label}
                                </span>
                            )}
                        </span>
                    </span>
                </span>
            </span>
        );

        return (
            <span
                key={tile.key}
                ref={(el) => {
                    slotRefs.current[i] = el;
                }}
                className="tf-slot"
                style={tile.style}
                data-far={tile.far || undefined}
                data-active={isActive || undefined}
                data-place={tile.defaultPlace}
            >
                <span
                    className="tf-par"
                    ref={(el) => {
                        parRefs.current[i] = el;
                    }}
                >
                    {isPlain ? (
                        <span className="tf-face" role="img" aria-label={ariaLabel}>
                            {visual}
                        </span>
                    ) : (
                        <>
                            <button
                                ref={(el) => {
                                    hitRefs.current[i] = el;
                                }}
                                type="button"
                                className="tf-face tf-hit"
                                tabIndex={interactive && (compact || i === safeRoving) ? 0 : -1}
                                aria-label={ariaLabel}
                                aria-expanded={isMore ? isActive : undefined}
                                onPointerDown={handlePointerDown}
                                onPointerEnter={(e) => handlePointerEnter(i, e)}
                                onPointerLeave={(e) => handlePointerLeave(i, e)}
                                onFocus={() => handleFocus(i)}
                                onBlur={() => handleBlur(i)}
                                onClick={() => handleClick(tile, i)}
                            >
                                {visual}
                            </button>
                            <span
                                ref={(el) => {
                                    tipRefs.current[i] = el;
                                }}
                                className={isMore ? "tf-tip tf-tip--more" : "tf-tip"}
                                aria-hidden="true"
                            >
                                {isMore ? (
                                    <span className="tf-tip-list">
                                        {tile.hidden.map((h) => (
                                            <span key={h.label} className="tf-tip-item">
                                                {h.label}
                                            </span>
                                        ))}
                                    </span>
                                ) : (
                                    tile.icon.label
                                )}
                            </span>
                        </>
                    )}
                </span>
                {layout.sky && compact && (
                    <span className="tf-label" aria-hidden="true">
                        {underLabel}
                    </span>
                )}
            </span>
        );
    };

    return (
        <div
            ref={rootRef}
            className={cls}
            role={interactive ? "group" : undefined}
            aria-label={interactive ? strings.group : undefined}
            aria-hidden={!interactive || undefined}
            onKeyDown={handleGroupKeyDown}
        >
            {layout.tiles.map(renderTile)}
        </div>
    );
};

type Icon = { slug: string; label: string; src: string | null };
type TileBase = {
    key: string;
    style: CSSProperties;
    far: boolean;
    depth: number;
    defaultPlace: "above" | "below";
};
type TechTile = TileBase & { kind: "tech"; icon: Icon };
type MoreTile = TileBase & { kind: "more"; hidden: Icon[] };
type Tile = TechTile | MoreTile;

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
    const capacity = Math.min(6, maxCols * maxRows);

    // Every technology stays reachable: if the band cannot hold all of them,
    // the last visible slot becomes a "+N" tile carrying the hidden names.
    type Entry = { kind: "tech"; icon: Icon } | { kind: "more"; hidden: Icon[] };
    let entries: Entry[];
    if (all.length <= capacity) {
        entries = all.map((icon) => ({ kind: "tech", icon }));
    } else {
        const visibleCount = Math.max(0, capacity - 1);
        entries = [
            ...all.slice(0, visibleCount).map((icon) => ({ kind: "tech" as const, icon })),
            { kind: "more", hidden: all.slice(visibleCount) },
        ];
    }

    const count = entries.length;
    let rows = Math.ceil(count / maxCols);
    // Two staggered rows read as a constellation rather than a shelf.
    if (rows === 1 && count > 3 && maxRows >= 2) rows = 2;

    const safeTop = Math.max(compact ? 76 : 84, box.narrowSky ? box.skyTop : 0);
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
            const entry = entries[i];
            const estTipH = entry.kind === "more" ? 20 + entry.hidden.length * 20 : 38;
            const defaultPlace: "above" | "below" = cy - face / 2 - safeTop >= estTipH ? "above" : "below";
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
            const base: TileBase = {
                key: entry.kind === "more" ? "more" : entry.icon.label,
                style,
                far: depth < 0.98,
                depth,
                defaultPlace,
            };
            tiles.push(entry.kind === "more" ? { ...base, kind: "more", hidden: entry.hidden } : { ...base, kind: "tech", icon: entry.icon });
        }
    }
    return { sky: true, tiles };
}

export default TechFloaters;
