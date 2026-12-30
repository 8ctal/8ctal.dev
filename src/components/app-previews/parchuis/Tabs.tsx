import { ArrowLeft, CalendarDays, ChevronRight, EyeOff, Map as MapIcon, MessageSquare, SendHorizontal, Sun, UserRound } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";

import type { MapPick, MapTheme } from "./CampusMap";
import { ASSETS, EVENTS, FRIENDS, KINDS, ME, type Lang } from "./data";
import Keyboard from "./Keyboard";
import { EventRow } from "./MapSheet";
import type { Strings } from "./strings";

export type Tab = "map" | "events" | "chats" | "profile";

const TABS = [
    { id: "map", icon: MapIcon },
    { id: "events", icon: CalendarDays },
    { id: "chats", icon: MessageSquare },
    { id: "profile", icon: UserRound },
] as const;

export const TabBar = ({ t, tab, onTab }: { t: Strings; tab: Tab; onTab: (tab: Tab) => void }) => (
    <nav className="pch-tabs" aria-label={t.nav}>
        <i style={{ transform: `translateX(${TABS.findIndex((x) => x.id === tab) * 100}%)` }} />
        {TABS.map(({ id, icon: Icon }) => (
            <button key={id} type="button" data-tour-tap aria-current={tab === id ? "page" : undefined} onClick={() => onTab(id)}>
                <Icon size={23} /><span>{t.tabs[id]}</span>
            </button>
        ))}
    </nav>
);

const EmptyCard = ({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children?: ReactNode }) => (
    <div className="pch-panel pch-panel-center">
        <span className="pch-badge">{icon}</span>
        <strong>{title}</strong>
        <p>{text}</p>
        {children}
    </div>
);

interface EventsProps {
    t: Strings;
    lang: Lang;
    theme: MapTheme;
    joined: string[];
    onOpen: (request: MapPick | "today") => void;
}

export const EventsScreen = ({ t, lang, theme, joined, onOpen }: EventsProps) => {
    const mine = EVENTS.filter((e) => joined.includes(e.id));
    return (
        <div className="pch-screen">
            <p className="pch-h1">{t.tabs.events}</p>
            {mine.length === 0 ? (
                <EmptyCard icon={<CalendarDays size={36} />} title={t.eventsTitle} text={t.eventsText}>
                    <button type="button" className="pch-btn pch-btn-white" onClick={() => onOpen("today")}>{t.seeToday}</button>
                </EmptyCard>
            ) : (
                <div className="pch-scroll">
                    <strong className="pch-h2">{t.eventsTitle}</strong>
                    {mine.map((e) => <EventRow key={e.id} event={e} t={t} lang={lang} theme={theme} joined onOpen={() => onOpen({ type: "event", id: e.id })} />)}
                    {mine.length < EVENTS.length && <strong className="pch-h2">{t.today}</strong>}
                    {EVENTS.filter((e) => !joined.includes(e.id)).map((e) => (
                        <EventRow key={e.id} event={e} t={t} lang={lang} theme={theme} joined={false} onOpen={() => onOpen({ type: "event", id: e.id })} />
                    ))}
                </div>
            )}
        </div>
    );
};

// Invented conversations.
const TALK: Record<string, { time: string; lines: Record<Lang, string[]> }> = {
    vale: { time: "2:36", lines: { es: ["¿Ya saliste de clase?", "Estoy en la plazoleta, ¡cáele!"], en: ["Out of class yet?", "I'm at the plaza, come over!"] } },
    santi: { time: "1:50", lines: { es: ["Te guardé puesto en la biblio", "Segundo piso, al lado de la ventana"], en: ["Saved you a seat at the library", "Second floor, by the window"] } },
    dani: { time: "12:14", lines: { es: ["Hoy hay ajiaco en los comedores 👀"], en: ["There's ajiaco at the dining hall today 👀"] } },
};

interface ChatsProps {
    t: Strings;
    lang: Lang;
    joined: string[];
    /** Conversation to show, or null for the list. */
    open: string | null;
    onOpen: (id: string | null) => void;
}

export const ChatsScreen = ({ t, lang, joined, open, onOpen }: ChatsProps) => {
    const [sent, setSent] = useState<Record<string, string[]>>({});
    const [draft, setDraft] = useState("");
    const [keys, setKeys] = useState(false);

    const threads = [
        ...EVENTS.filter((e) => joined.includes(e.id)).map((e) => {
            const Icon = KINDS[e.icon].icon;
            return { id: e.id, name: e.title[lang], time: t.now, lines: [t.eventChatText], face: <span className="pch-row-icon"><Icon size={20} /></span> };
        }),
        ...FRIENDS.map((f) => ({
            id: f.id, name: f.name, time: TALK[f.id]?.time ?? "", lines: TALK[f.id]?.lines[lang] ?? [],
            face: <img src={ASSETS + f.img} alt="" className="pch-face" draggable={false} />,
        })),
    ];
    const chat = threads.find((c) => c.id === open);

    if (chat) {
        const send = (e?: FormEvent) => {
            e?.preventDefault();
            if (!draft.trim()) return;
            setSent({ ...sent, [chat.id]: [...(sent[chat.id] ?? []), draft.trim()] });
            setDraft("");
        };
        return (
            <div className="pch-screen pch-thread">
                <header>
                    <button type="button" className="pch-round pch-round-s" aria-label={t.back} onClick={() => { setKeys(false); setDraft(""); onOpen(null); }}><ArrowLeft size={18} /></button>
                    {chat.face}<strong>{chat.name}</strong>
                </header>
                <div className="pch-bubbles" style={{ bottom: keys ? 372 : 178 }}>
                    {chat.lines.map((l) => <p key={l}>{l}</p>)}
                    {(sent[chat.id] ?? []).map((l, i) => <p key={i} data-mine="true">{l}</p>)}
                </div>
                <form className="pch-compose" style={{ bottom: keys ? 306 : 112 }} onSubmit={send}>
                    <input type="text" inputMode="none" autoComplete="off" aria-label={t.reply} placeholder={t.reply} value={draft} onFocus={() => setKeys(true)} onChange={(e) => setDraft(e.target.value)} />
                    <button type="submit" aria-label={t.send}><SendHorizontal size={20} /></button>
                </form>
                {keys && (
                    <div className="pch-kb-slot pch-kb-top">
                        <Keyboard layout="text" onKey={(c) => setDraft(draft + c)} onDelete={() => setDraft(draft.slice(0, -1))} onEnter={() => send()} onHide={() => setKeys(false)} />
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="pch-screen">
            <p className="pch-h1">{t.chatsTitle}</p>
            <div className="pch-scroll">
                {threads.filter((c) => c.lines.length > 0 || sent[c.id]).map((c) => (
                    <button key={c.id} type="button" className="pch-row" onClick={() => onOpen(c.id)}>
                        {c.face}
                        <span className="pch-row-text"><b>{c.name}</b><small>{(sent[c.id] ?? c.lines).at(-1)}</small></span>
                        <small className="pch-count">{sent[c.id] ? t.now : c.time}</small>
                    </button>
                ))}
            </div>
        </div>
    );
};

interface ProfileProps {
    t: Strings;
    ghost: boolean;
    theme: MapTheme;
    onGhost: () => void;
    onTheme: () => void;
    onLogout: () => void;
}

export const ProfileScreen = ({ t, ghost, theme, onGhost, onTheme, onLogout }: ProfileProps) => (
    <div className="pch-screen">
        <p className="pch-h1">{t.tabs.profile}</p>
        <div className="pch-panel pch-panel-center">
            <span className="pch-badge pch-badge-me">{ME.initial}</span>
            <strong>{ME.name}</strong>
            <small>{ME.handle}</small>
            <p>{t.profileText}</p>
        </div>
        <div className="pch-panel pch-settings">
            <button type="button" role="switch" aria-checked={ghost} onClick={onGhost}><EyeOff size={20} />{t.ghost}<i /></button>
            <button type="button" role="switch" aria-checked={theme === "light"} onClick={onTheme}><Sun size={20} />{t.lightMap}<i /></button>
        </div>
        <button type="button" className="pch-btn pch-btn-red" onClick={onLogout}>{t.logout}<ChevronRight size={18} /></button>
    </div>
);
