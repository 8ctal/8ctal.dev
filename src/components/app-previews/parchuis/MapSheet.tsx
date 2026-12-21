import { animate, AnimatePresence, motion, useMotionValue, useTransform } from "framer-motion";
import { Check, ChevronRight, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";

import type { MapPick } from "./CampusMap";
import { ASSETS, EVENTS, FRIENDS, KINDS, ME, placeById, PLACES, type CampusEvent, type Lang } from "./data";
import Keyboard from "./Keyboard";
import { VIEW_H } from "./mapCamera";
import type { Strings } from "./strings";

export type Snap = "low" | "half" | "full";
export type Filter = "now" | "today" | "friends";

/** Top of the sheet at each stop. At "low" only its search field shows, as
 * the floating bar above the tabs. */
const TOP: Record<Snap, number> = { low: 652, half: 415, full: 62 };
const TABS_TOP = 744;

interface EventRowProps {
    event: CampusEvent;
    t: Strings;
    lang: Lang;
    theme: "dark" | "light";
    joined: boolean;
    onOpen: () => void;
}

export const EventRow = ({ event, t, lang, theme, joined, onOpen }: EventRowProps) => {
    const Icon = KINDS[event.icon].icon;
    return (
        <button type="button" className="pch-row" onClick={onOpen}>
            <span className="pch-row-icon" style={{ color: KINDS[event.icon][theme] }}><Icon size={20} /></span>
            <span className="pch-row-text">
                <b>{event.title[lang]}</b>
                <small>{event.time[lang]} · {placeById(event.place).name}</small>
            </span>
            {joined ? <em className="pch-tagged"><Check size={13} strokeWidth={3} />{t.joined}</em> : <small className="pch-count">{t.going(event.going)}</small>}
        </button>
    );
};

interface MapSheetProps {
    t: Strings;
    lang: Lang;
    theme: "dark" | "light";
    reducedMotion: boolean;
    snap: Snap;
    filter: Filter;
    joined: string[];
    onSnap: (snap: Snap) => void;
    onFilter: (filter: Filter) => void;
    onPick: (pick: MapPick) => void;
    onProfile: () => void;
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const MapSheet = ({ t, lang, theme, reducedMotion, snap, filter, joined, onSnap, onFilter, onPick, onProfile }: MapSheetProps) => {
    const y = useMotionValue(TOP[snap]);
    const reveal = useTransform(y, [TOP.half, TOP.low - 60, TOP.low], [1, 0.35, 0]);
    const input = useRef<HTMLInputElement>(null);
    const [query, setQuery] = useState("");
    const [typing, setTyping] = useState(false);
    const drag = useRef<{ id: number; from: number; at: number; scale: number; v: number; last: number; t: number } | null>(null);
    const dragged = useRef(false);

    const settle = (to: Snap) => {
        const run = animate(y, TOP[to], reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 38 });
        return () => run.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => settle(snap), [snap, reducedMotion]);

    const close = () => {
        setQuery("");
        setTyping(false);
        input.current?.blur();
    };
    const go = (next: Snap) => {
        if (next !== "full") close();
        if (next === snap) settle(next);
        onSnap(next);
    };
    const pick = (p: MapPick) => {
        close();
        onPick(p);
    };

    const down = (e: PointerEvent<HTMLElement>) => {
        // The shell draws the phone scaled, so measure how much
        const box = e.currentTarget.getBoundingClientRect();
        drag.current = { id: e.pointerId, from: y.get(), at: e.clientY, scale: box.width / e.currentTarget.offsetWidth || 1, v: 0, last: e.clientY, t: e.timeStamp };
        dragged.current = false;
        e.stopPropagation();
    };
    const move = (e: PointerEvent<HTMLElement>) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const dy = (e.clientY - d.at) / d.scale;
        if (!dragged.current) {
            if (Math.abs(dy) < 6) return;
            dragged.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
        }
        d.v = (e.clientY - d.last) / d.scale / Math.max(1, e.timeStamp - d.t);
        d.last = e.clientY;
        d.t = e.timeStamp;
        y.set(Math.min(TOP.low + 10, Math.max(TOP.full - 10, d.from + dy)));
    };
    const up = () => {
        const d = drag.current;
        drag.current = null;
        if (!d || !dragged.current) return;
        const goal = y.get() + d.v * 180;
        const near = (Object.keys(TOP) as Snap[]).reduce((a, b) => (Math.abs(TOP[b] - goal) < Math.abs(TOP[a] - goal) ? b : a));
        go(near);
    };
    /** Swallows the click that ends a drag. */
    const tap = (act: () => void) => () => {
        if (dragged.current) dragged.current = false;
        else act();
    };
    const handle = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up };

    const q = plain(query.trim());
    const found = q ? PLACES.filter((p) => plain(`${p.name} ${KINDS[p.kind].label[lang]}`).includes(q)) : [];
    const open = snap !== "low";
    const spring = reducedMotion ? { duration: 0 } : { type: "spring" as const, stiffness: 320, damping: 34 };

    // Escape lowers the sheet before it closes the project modal around the
    // phone (which skips a defaultPrevented key). On the document, because the
    // button that opens the sheet unmounts and drops focus to <body>.
    const sheet = useRef<HTMLDivElement>(null);
    const goRef = useRef(go);
    useEffect(() => {
        goRef.current = go;
    });
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e: KeyboardEvent) => {
            const el = sheet.current;
            if (e.key !== "Escape" || e.defaultPrevented || !el?.checkVisibility() || el.closest("[inert]")) return;
            const focused = document.activeElement;
            if (focused && focused !== document.body && !el.closest(".pch")?.contains(focused)) return;
            e.preventDefault();
            goRef.current("low");
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [open]);

    return (
        <>
            <motion.div ref={sheet} className="pch-sheet" style={{ y }} data-open={open}>
                <motion.div className="pch-sheet-bg" style={{ opacity: reveal }} />
                <motion.button type="button" className="pch-grab" style={{ opacity: reveal }} aria-label={t.dragSheet} tabIndex={open ? 0 : -1}
                    {...handle} onClick={tap(() => go(snap === "full" ? "half" : "low"))}><i /></motion.button>

                <div className="pch-search" {...handle}>
                    <Search size={22} aria-hidden="true" />
                    <input
                        ref={input} type="text" inputMode="none" autoComplete="off" spellCheck={false} aria-label={t.search} placeholder={t.search}
                        value={query} tabIndex={open ? 0 : -1}
                        onFocus={() => { setTyping(true); onSnap("full"); }}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && found[0]) pick({ type: "place", id: found[0].id });
                            if (e.key === "Escape") {
                                e.stopPropagation();
                                go("half");
                            }
                        }}
                    />
                    {!open && <button type="button" className="pch-search-open" aria-label={t.openSheet} onClick={tap(() => go("half"))} />}
                    {query && <button type="button" className="pch-clear" aria-label={t.clear} onClick={() => { setQuery(""); input.current?.focus({ preventScroll: true }); }}><X size={16} /></button>}
                    <button type="button" className="pch-me" aria-label={t.tabs.profile} onClick={tap(onProfile)}>{ME.initial}</button>
                </div>

                <motion.div className="pch-sheet-body" style={{ opacity: reveal, height: TABS_TOP - TOP[open ? snap : "half"] - 83 }} inert={!open}>
                    {q ? (
                        <div className="pch-list" style={{ paddingBottom: typing ? 230 : 12 }}>
                            {found.map((p) => {
                                const Icon = p.icon ?? KINDS[p.kind].icon;
                                return (
                                    <button key={p.id} type="button" className="pch-row" onClick={() => pick({ type: "place", id: p.id })}>
                                        <span className="pch-row-icon" style={{ color: KINDS[p.kind][theme] }}><Icon size={20} /></span>
                                        <span className="pch-row-text"><b>{p.name}</b><small>{KINDS[p.kind].label[lang]} · {p.hours[lang]}</small></span>
                                        <ChevronRight size={18} className="pch-dim" />
                                    </button>
                                );
                            })}
                            {found.length === 0 && <div className="pch-empty"><b>{t.noResults}</b><small>{t.noResultsText}</small></div>}
                        </div>
                    ) : (
                        <>
                            <div className="pch-drag-zone" {...handle}>
                                <div className="pch-chips" role="group" aria-label={t.today}>
                                    {(["now", "today", "friends"] as Filter[]).map((f) => (
                                        <button key={f} type="button" aria-pressed={filter === f} onClick={tap(() => onFilter(f))}>
                                            {filter === f && <Check size={15} strokeWidth={2.6} />}{t.filters[f]}
                                        </button>
                                    ))}
                                </div>
                                <div className="pch-head">
                                    <strong>{filter === "friends" ? t.friendsTitle : t.today}</strong>
                                    {filter === "now" && <button type="button" className="pch-link" onClick={tap(() => { onFilter("today"); go("full"); })}>{t.seeAll}</button>}
                                </div>
                            </div>
                            {filter === "now" && (
                                <div className="pch-empty pch-empty-box">
                                    <b>{t.empty}</b>
                                    <button type="button" className="pch-btn pch-btn-white" onClick={() => onFilter("today")}>{t.seeToday}</button>
                                </div>
                            )}
                            {filter === "today" && (
                                <div className="pch-list">
                                    {EVENTS.map((e) => <EventRow key={e.id} event={e} t={t} lang={lang} theme={theme} joined={joined.includes(e.id)} onOpen={() => pick({ type: "event", id: e.id })} />)}
                                </div>
                            )}
                            {filter === "friends" && (
                                <div className="pch-list">
                                    {FRIENDS.map((f) => (
                                        <button key={f.id} type="button" className="pch-row" onClick={() => pick({ type: "friend", id: f.id })}>
                                            <img src={ASSETS + f.img} alt="" className="pch-face" draggable={false} />
                                            <span className="pch-row-text"><b>{f.name}</b><small>{f.doing[lang]}</small></span>
                                            <ChevronRight size={18} className="pch-dim" />
                                        </button>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </motion.div>
            </motion.div>

            <AnimatePresence>
                {typing && (
                    <motion.div className="pch-kb-slot pch-kb-top" initial={{ y: 320 }} animate={{ y: 0 }} exit={{ y: 320 }} transition={spring}>
                        <Keyboard
                            layout="text"
                            onKey={(c) => setQuery(query + c)}
                            onDelete={() => setQuery(query.slice(0, -1))}
                            onEnter={() => (found[0] ? pick({ type: "place", id: found[0].id }) : go("half"))}
                            onHide={() => { setTyping(false); input.current?.blur(); }}
                        />
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
};

export default MapSheet;
