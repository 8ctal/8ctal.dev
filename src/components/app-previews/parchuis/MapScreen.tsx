import { AnimatePresence, motion } from "framer-motion";
import { Check, Clock, EyeOff, Eye, Layers, Locate, MapPin, MessageSquare, Navigation, Rotate3d, Route, Users, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from "react";

import CampusMap, { type MapHandle, type MapPick, type MapTheme } from "./CampusMap";
import { ASSETS, EVENTS, FRIENDS, KINDS, placeById, PUCK, routeTo, type Lang } from "./data";
import type { Cam } from "./mapCamera";
import MapSheet, { type Filter, type Snap } from "./MapSheet";
import type { Strings } from "./strings";

interface MapScreenProps {
    t: Strings;
    lang: Lang;
    /** False on the other tabs too: nothing behind them keeps drawing. */
    live: boolean;
    theme: MapTheme;
    reducedMotion: boolean;
    engaged: RefObject<boolean>;
    ghost: boolean;
    joined: string[];
    /** Something another tab asked the map to open. */
    request: MapPick | "today" | null;
    onRequestDone: () => void;
    onGhost: () => void;
    onTheme: () => void;
    onJoin: (id: string) => void;
    onProfile: () => void;
    onChat: (id: string) => void;
}

const HOME: Partial<Cam> = { x: 24, z: 6, d: 500, p: 67, b: -14, oy: 40 };

const MapScreen = ({ t, lang, live, theme, reducedMotion, engaged, ghost, joined, request, onRequestDone, onGhost, onTheme, onJoin, onProfile, onChat }: MapScreenProps) => {
    const map = useRef<MapHandle>(null);
    const needle = useRef<HTMLElement>(null);
    const [pick, setPick] = useState<MapPick | null>(null);
    const [routeId, setRouteId] = useState<string | null>(null);
    const [snap, setSnap] = useState<Snap>("low");
    const [filter, setFilter] = useState<Filter>("now");
    const [outside, setOutside] = useState(false);
    const [toast, setToast] = useState<string | null>(null);
    const arrived = useRef(false);

    // First time on the map: drop from above the city down to the campus, and
    // then say you are outside of it, as the app does.
    useEffect(() => {
        if (!live || arrived.current) return;
        const id = setTimeout(() => {
            arrived.current = true;
            map.current?.flyTo(HOME, 2600);
            setOutside(true);
        }, reducedMotion ? 0 : 500);
        return () => clearTimeout(id);
    }, [live, reducedMotion]);

    useEffect(() => {
        if (!toast || !live) return;
        const id = setTimeout(() => setToast(null), 2400);
        return () => clearTimeout(id);
    }, [toast, live]);

    const open = useCallback((next: MapPick | null) => {
        setPick(next);
        setSnap("low");
        if (!next) return;
        setOutside(false);
        const keep = { b: map.current?.goal().b ?? 0, oy: 110 };
        if (next.type === "friend") {
            const [x, z] = map.current?.friendAt(next.id) ?? [0, 0];
            map.current?.flyTo({ ...keep, x, z, d: 190, p: 60 });
            return;
        }
        const place = placeById(next.type === "event" ? (EVENTS.find((e) => e.id === next.id)?.place ?? "uis") : next.id);
        map.current?.flyTo({ ...keep, x: place.x, z: place.z, d: place.id === "uis" ? 460 : 235, p: 61 });
    }, []);

    useEffect(() => {
        if (!request || !live) return;
        arrived.current = true;
        if (request === "today") {
            setPick(null);
            setFilter("today");
            setSnap("half");
        } else {
            open(request);
        }
        onRequestDone();
    }, [request, live, open, onRequestDone]);

    const route = useMemo(() => (routeId ? routeTo(placeById(routeId)) : null), [routeId]);
    const minutes = useMemo(() => {
        if (!route) return 0;
        const metres = route.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - route[i][0], p[1] - route[i][1]), 0);
        return Math.max(1, Math.round(metres / 78));
    }, [route]);

    const toggleRoute = (id: string) => {
        if (routeId === id) {
            setRouteId(null);
            return;
        }
        setRouteId(id);
        const p = placeById(id);
        const span = Math.hypot(p.x - PUCK.x, p.z - PUCK.z);
        map.current?.flyTo({ x: (p.x + PUCK.x) / 2, z: (p.z + PUCK.z) / 2, d: span * 2.1 + 260, p: 46, b: 0, oy: 125 });
    };

    // Compass: a tap turns the map a quarter, a drag spins and tilts it.
    const orbit = useRef<{ x: number; y: number; moved: boolean } | null>(null);
    const compass = {
        onPointerDown: (e: PointerEvent<HTMLElement>) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            orbit.current = { x: e.clientX, y: e.clientY, moved: false };
        },
        onPointerMove: (e: PointerEvent<HTMLElement>) => {
            const o = orbit.current;
            if (!o) return;
            const dx = e.clientX - o.x;
            const dy = e.clientY - o.y;
            if (!o.moved && Math.hypot(dx, dy) < 5) return;
            orbit.current = { x: e.clientX, y: e.clientY, moved: true };
            map.current?.orbitBy(dx * 0.8, -dy * 0.5);
        },
        onPointerUp: () => setTimeout(() => (orbit.current = null)),
        onPointerCancel: () => (orbit.current = null),
        onClick: () => {
            if (orbit.current?.moved) return;
            map.current?.flyTo({ b: (map.current.goal().b ?? 0) + 45 }, 600);
        },
    };
    const onCam = useCallback((cam: Cam) => {
        if (needle.current) needle.current.style.transform = `rotateX(${(cam.p * 0.6).toFixed(0)}deg) rotate(${(-cam.b).toFixed(1)}deg)`;
    }, []);

    const event = pick?.type === "event" ? EVENTS.find((e) => e.id === pick.id) : undefined;
    const friend = pick?.type === "friend" ? FRIENDS.find((f) => f.id === pick.id) : undefined;
    const place = pick ? placeById(event?.place ?? friend?.near ?? pick.id) : undefined;
    const KindIcon = place ? (event ? KINDS[event.icon].icon : (place.icon ?? KINDS[place.kind].icon)) : MapPin;
    const spring = reducedMotion ? { duration: 0 } : { type: "spring" as const, stiffness: 340, damping: 32 };
    const card = { initial: { y: 60, opacity: 0 }, animate: { y: 0, opacity: 1 }, exit: { y: 60, opacity: 0 }, transition: spring };

    return (
        <div className="pch-mapscreen">
            <CampusMap
                ref={map} live={live} theme={theme} lang={lang} reducedMotion={reducedMotion} ghost={ghost} showEvents={filter === "today"}
                selected={pick} route={route} label={t.mapLabel} puckLabel={t.puck} engaged={engaged} onPick={open} onCam={onCam}
            />

            <button type="button" className="pch-ghost" aria-pressed={ghost} onClick={() => { onGhost(); setToast(ghost ? t.ghostOff : t.ghostOn); }}>
                {ghost ? <Eye size={21} /> : <EyeOff size={21} />}{t.ghost}
            </button>
            <div className="pch-tools">
                <button type="button" aria-label={t.layers} onClick={onTheme}><Layers size={21} /></button>
                <button type="button" aria-label={t.locate} onClick={() => { open(null); map.current?.flyTo({ x: PUCK.x, z: PUCK.z, d: 330, p: 56, b: 0, oy: 40 }, 1900); }}><Locate size={21} /></button>
                <button type="button" aria-label={t.tilt} onClick={() => map.current?.flyTo({ p: map.current.goal().p > 35 ? 0 : 66 }, 800)}><Rotate3d size={21} /></button>
            </div>
            <button type="button" className="pch-compass" aria-label={t.compass} {...compass}>
                <i ref={needle}><Navigation size={18} fill="currentColor" /></i>
            </button>

            <AnimatePresence>
                {toast && <motion.p key={toast} className="pch-toast" role="status" initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={spring}>{toast}</motion.p>}
            </AnimatePresence>

            <AnimatePresence>
                {outside && !pick && snap === "low" && (
                    <motion.div key="out" className="pch-card" role="status" {...card}>
                        <strong>{t.outTitle}</strong>
                        <p>{t.outText}</p>
                        <button type="button" className="pch-btn pch-btn-soft pch-card-ok" onClick={() => setOutside(false)}>{t.ok}</button>
                    </motion.div>
                )}
                {place && pick && snap === "low" && (
                    <motion.div key={`${pick.type}${pick.id}`} className="pch-card" role="dialog" aria-label={event?.title[lang] ?? friend?.name ?? place.name} {...card}>
                        <div className="pch-card-top">
                            {friend
                                ? <img src={ASSETS + friend.img} alt="" className="pch-face" draggable={false} />
                                : <span className="pch-row-icon" style={{ color: KINDS[event?.icon ?? place.kind][theme] }}><KindIcon size={21} /></span>}
                            <div>
                                <strong>{event?.title[lang] ?? friend?.name ?? place.name}</strong>
                                <small>{friend ? `${t.near} ${place.name}` : event ? place.name : KINDS[place.kind].label[lang]}</small>
                            </div>
                            <button type="button" className="pch-round pch-round-s" aria-label={t.close} onClick={() => setPick(null)}><X size={17} /></button>
                        </div>
                        <p>{friend?.doing[lang] ?? (event ? null : place.note[lang])}
                            {event && <span className="pch-meta"><span><Clock size={14} />{event.time[lang]}</span><span><Users size={14} />{t.going(event.going + (joined.includes(event.id) ? 1 : 0))}</span></span>}
                            {!friend && !event && <span className="pch-meta"><span><Clock size={14} />{place.hours[lang]}</span>{routeId === place.id && <span><Route size={14} />{t.walk(minutes)}</span>}</span>}
                        </p>
                        <div className="pch-card-actions">
                            {event && (
                                <button type="button" className={`pch-btn ${joined.includes(event.id) ? "pch-btn-on" : "pch-btn-white"}`} aria-pressed={joined.includes(event.id)} onClick={() => onJoin(event.id)}>
                                    {joined.includes(event.id) ? <><Check size={18} strokeWidth={3} />{t.joined}</> : t.join}
                                </button>
                            )}
                            {friend && <button type="button" className="pch-btn pch-btn-white" onClick={() => onChat(friend.id)}><MessageSquare size={18} />{t.message}</button>}
                            <button type="button" className={`pch-btn ${event || friend ? "pch-btn-soft" : "pch-btn-white"}`} onClick={() => toggleRoute(place.id)}>
                                <Route size={18} />{routeId === place.id ? t.routeOff : t.route}
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <MapSheet
                t={t} lang={lang} theme={theme} reducedMotion={reducedMotion} snap={snap} filter={filter} joined={joined}
                onSnap={setSnap} onFilter={setFilter} onPick={open} onProfile={onProfile}
            />
        </div>
    );
};

export default MapScreen;
