import { AnimatePresence, motion } from "framer-motion";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";

import type { AppPreviewProps } from "../types";
import type { MapPick, MapTheme } from "./CampusMap";
import { ASSETS } from "./data";
import Login from "./Login";
import { STRINGS } from "./strings";
import { ChatsScreen, EventsScreen, ProfileScreen, TabBar, type Tab } from "./Tabs";
// The real app is set in Nunito. Imported here, not globally, so the font
// only downloads once someone opens ParchUIS (unicode-range keeps it to the
// latin subset).
import "@fontsource-variable/nunito/wght.css";
import "./parchuis.css";

// three.js only loads once someone actually signs in.
const loadMap = () => import("./MapScreen");
const MapScreen = lazy(loadMap);

/**
 * Parchuis, the campus app, playable: login, live 3D map, events, chats and
 * profile. A demo with invented people: no sign-in, no network, no map tiles.
 * Drawn for a fixed 390x844 px screen that the phone shell scales.
 */
const ParchuisApp = ({ active, lang, reducedMotion }: AppPreviewProps) => {
    const t = STRINGS[lang];
    const root = useRef<HTMLDivElement>(null);
    /** Whether the user is "in" the phone. The map only takes the wheel then. */
    const engaged = useRef(false);
    const [stage, setStage] = useState<"login" | "splash" | "app">("login");
    const [tab, setTab] = useState<Tab>("map");
    const [theme, setTheme] = useState<MapTheme>("dark");
    const [ghost, setGhost] = useState(false);
    const [joined, setJoined] = useState<string[]>([]);
    const [chat, setChat] = useState<string | null>(null);
    const [request, setRequest] = useState<MapPick | "today" | null>(null);

    // Pressing inside the phone engages it; leaving with the mouse or pressing
    // elsewhere gives the wheel back to the page.
    useEffect(() => {
        const el = root.current;
        if (!el) return;
        const press = (e: PointerEvent) => {
            engaged.current = el.contains(e.target as Node);
        };
        const leave = (e: PointerEvent) => {
            if (e.pointerType === "mouse" && e.buttons === 0) engaged.current = false;
        };
        window.addEventListener("pointerdown", press, true);
        el.addEventListener("pointerleave", leave);
        return () => {
            window.removeEventListener("pointerdown", press, true);
            el.removeEventListener("pointerleave", leave);
        };
    }, []);

    useEffect(() => {
        if (stage !== "splash" || !active) return;
        let gone = false;
        const wait = new Promise((r) => setTimeout(r, reducedMotion ? 0 : 900));
        void Promise.all([wait, loadMap()]).then(() => !gone && setStage("app"));
        return () => {
            gone = true;
        };
    }, [stage, active, reducedMotion]);

    const enter = useCallback(() => {
        setTab("map");
        setStage("splash");
    }, []);
    const requestDone = useCallback(() => setRequest(null), []);
    const openOnMap = (next: MapPick | "today") => {
        setRequest(next);
        setTab("map");
    };
    const toggleTheme = () => setTheme(theme === "dark" ? "light" : "dark");
    const toggleGhost = () => setGhost(!ghost);

    const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: reducedMotion ? 0 : 0.22 } };

    return (
        <div ref={root} className="pch" data-theme={stage === "login" ? "dark" : theme} data-active={active} data-still={reducedMotion} lang={lang}>
            {stage === "app" && (
                <>
                    {/* Kept mounted under the other tabs, so coming back finds
                        the map where it was left */}
                    <div className="pch-fill" inert={tab !== "map"}>
                        <Suspense fallback={null}>
                            <MapScreen
                                t={t} lang={lang} live={active && tab === "map"} theme={theme} reducedMotion={reducedMotion} engaged={engaged}
                                ghost={ghost} joined={joined} request={request} onRequestDone={requestDone} onGhost={toggleGhost} onTheme={toggleTheme}
                                onJoin={(id) => setJoined(joined.includes(id) ? joined.filter((x) => x !== id) : [...joined, id])}
                                onProfile={() => setTab("profile")}
                                onChat={(id) => { setChat(id); setTab("chats"); }}
                            />
                        </Suspense>
                    </div>
                    <AnimatePresence initial={false}>
                        {tab !== "map" && (
                            <motion.div key={tab} className="pch-fill" {...fade}>
                                {tab === "events" && <EventsScreen t={t} lang={lang} theme={theme} joined={joined} onOpen={openOnMap} />}
                                {tab === "chats" && <ChatsScreen t={t} lang={lang} joined={joined} open={chat} onOpen={setChat} />}
                                {tab === "profile" && (
                                    <ProfileScreen t={t} ghost={ghost} theme={theme} onGhost={toggleGhost} onTheme={toggleTheme} onLogout={() => setStage("login")} />
                                )}
                            </motion.div>
                        )}
                    </AnimatePresence>
                    <TabBar t={t} tab={tab} onTab={(next) => { setChat(null); setTab(next); }} />
                </>
            )}
            <AnimatePresence initial={false}>
                {stage === "login" && (
                    <motion.div key="login" className="pch-fill pch-over" {...fade}>
                        <Login t={t} active={active} reducedMotion={reducedMotion} onEnter={enter} />
                    </motion.div>
                )}
                {stage === "splash" && (
                    <motion.div key="splash" className="pch-fill pch-over pch-splash" role="status" aria-label={t.loading} {...fade}>
                        <img src={`${ASSETS}icon.webp`} alt="" width="122" height="122" draggable={false} />
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default ParchuisApp;
