import { ChartNoAxesColumn, ChevronDown, Dumbbell, Flame, House, Pause, Play, SkipForward, User } from "lucide-react";
import { useEffect, useId, useState } from "react";

import type { AppPreviewProps } from "../types";
import { clock, WORKOUTS, type GymModel } from "./data";
import Home from "./Home";
import { Backdrop, Ring, RingSvg } from "./parts";
import { Analytics, Profile, Workouts } from "./screens";
import { strings, type GymStrings } from "./strings";

/** Session seconds that pass per real second, so a visitor can see a whole
 * half-hour workout move the dashboard. Labelled as such in the UI. */
const DEMO_SPEED = 30;
const TICK_MS = 200;
/** The design opens half-way through today's session. */
const START_MINS = 30;
const BLOCK_SECS = 300;

const GymApp = ({ active, lang, reducedMotion }: AppPreviewProps) => {
    const t = strings[lang];
    const uid = useId();
    const [tab, setTab] = useState(0);
    const [workout, setWorkout] = useState(0);
    const [seconds, setSeconds] = useState(START_MINS * 60);
    const [running, setRunning] = useState(false);
    const [sessionOpen, setSessionOpen] = useState(false);
    // Minutes from sessions that ended before the current one, and how many
    // of those were completed.
    const [past, setPast] = useState({ minutes: 0, completed: 0 });
    const [weeklyGoal, setWeeklyGoal] = useState(6);
    const [moveGoal, setMoveGoal] = useState(700);
    const [drawn, setDrawn] = useState(false);

    // Rings and bars start empty and are drawn the first time the phone is
    // the active one.
    useEffect(() => {
        if (!active || drawn) return undefined;
        const timeout = window.setTimeout(() => setDrawn(true), 60);
        return () => window.clearTimeout(timeout);
    }, [active, drawn]);

    const sessionMins = WORKOUTS[workout].mins;
    const total = sessionMins * 60;
    const finished = seconds >= total;

    useEffect(() => {
        if (!active || !running || finished) return undefined;
        const interval = window.setInterval(
            () => setSeconds((value) => Math.min(total, value + (DEMO_SPEED * TICK_MS) / 1000)),
            TICK_MS
        );
        return () => window.clearInterval(interval);
    }, [active, running, finished, total]);

    const minutes = Math.floor(seconds / 60);

    const startWorkout = (next = workout) => {
        if (next !== workout || finished) {
            setPast({ minutes: past.minutes + minutes, completed: past.completed + (finished ? 1 : 0) });
            setSeconds(0);
            setWorkout(next);
        }
        setRunning(true);
        setSessionOpen(true);
    };

    const extra = Math.max(0, past.minutes + minutes - START_MINS);
    const model: GymModel = {
        minutes,
        sessionMins,
        kcal: Math.round(500 + extra * 8.4),
        points: 50 + extra,
        move: Math.round(420 + extra * 8),
        exercise: 28 + extra,
        stand: Math.min(12, 7 + Math.floor(extra / 15)),
        workouts: 4 + past.completed + (finished ? 1 : 0),
        extra,
    };
    const isRunning = running && !finished;

    return (
        <div className="relative h-full w-full overflow-hidden bg-[#02040a] text-white">
            <Backdrop />

            <div className="absolute inset-0">
                {tab === 0 && (
                    <Home
                        {...{ t, uid, drawn, model, workout, finished, weeklyGoal, moveGoal, seconds }}
                        running={isRunning}
                        instant={reducedMotion || !active}
                        onStart={() => (isRunning ? setSessionOpen(true) : startWorkout())}
                    />
                )}
                {tab === 1 && <Workouts t={t} reducedMotion={reducedMotion} onStart={startWorkout} />}
                {tab === 2 && <Analytics t={t} lang={lang} uid={uid} />}
                {tab === 3 && <Profile {...{ t, weeklyGoal, setWeeklyGoal, moveGoal, setMoveGoal }} />}
            </div>

            <TabBar t={t} value={tab} onChange={setTab} />

            {sessionOpen && (
                <Session
                    {...{ t, uid, seconds, finished, workout, total }}
                    running={isRunning}
                    kcal={model.kcal}
                    onToggle={() => (isRunning ? setRunning(false) : startWorkout())}
                    onSkip={() => setSeconds((value) => Math.min(total, (Math.floor(value / BLOCK_SECS) + 1) * BLOCK_SECS))}
                    onFinish={() => {
                        setRunning(false);
                        setSessionOpen(false);
                    }}
                    onMinimize={() => setSessionOpen(false)}
                />
            )}
        </div>
    );
};

const TABS = [House, Dumbbell, ChartNoAxesColumn, User];

const TabBar = ({ t, value, onChange }: { t: GymStrings; value: number; onChange: (value: number) => void }) => (
    <nav
        aria-label="GymApp"
        className="absolute left-[17px] top-[751px] z-10 flex h-[65px] w-[356px] items-center rounded-full border border-white/20 bg-[linear-gradient(180deg,rgba(28,38,60,.96),rgba(10,14,25,.98))] px-[4px] shadow-[inset_0_1px_0_rgba(255,255,255,.16),0_0_24px_rgba(0,70,200,.18)]"
    >
        {TABS.map((Icon, index) => (
            <button
                key={index}
                type="button"
                data-tour-tap
                aria-current={value === index ? "page" : undefined}
                onClick={() => onChange(index)}
                className={`flex h-[56px] flex-1 flex-col items-center justify-center gap-[4px] rounded-full text-[10px] transition-colors duration-200 ${
                    value === index ? "bg-white/[.07] text-white" : "text-[#98a2b8]"
                }`}
            >
                <Icon
                    className={`size-[21px] ${index === 1 ? "rotate-45" : ""} ${value === index ? "text-[#2ba4ff] [filter:drop-shadow(0_0_5px_#0a7bff)]" : ""}`}
                    strokeWidth={1.7}
                    aria-hidden="true"
                />
                {t.tabs[index]}
            </button>
        ))}
    </nav>
);

interface SessionProps {
    t: GymStrings;
    uid: string;
    seconds: number;
    total: number;
    running: boolean;
    finished: boolean;
    workout: number;
    kcal: number;
    onToggle: () => void;
    onSkip: () => void;
    onFinish: () => void;
    onMinimize: () => void;
}

/** Full-screen workout: closing it (chevron) leaves the timer running behind
 * the dashboard, so its rings can be watched filling up. */
const Session = ({ t, uid, seconds, total, running, finished, workout, kcal, onToggle, onSkip, onFinish, onMinimize }: SessionProps) => {
    const blocks = Math.ceil(total / BLOCK_SECS);
    const block = Math.min(blocks - 1, Math.floor(seconds / BLOCK_SECS));
    const inBlock = finished ? BLOCK_SECS : seconds % BLOCK_SECS;

    return (
        <div className="absolute inset-0 z-20 flex flex-col items-center bg-[radial-gradient(420px_380px_at_50%_38%,#0a2a66_0%,#050b1c_60%,#02040a_100%)] px-6 pt-[60px] transition-[translate,opacity] duration-300 starting:translate-y-12 starting:opacity-0">
            <div className="flex w-full items-center justify-between">
                <button
                    type="button"
                    onClick={onMinimize}
                    aria-label={t.minimize}
                    className="flex size-10 items-center justify-center rounded-full border border-white/15 bg-white/[.06]"
                >
                    <ChevronDown className="size-5" />
                </button>
                <p className="text-[15px] font-semibold">{t.workoutNames[workout]}</p>
                <span className="rounded-full border border-white/15 px-2 py-1 text-[9.5px] text-[#a9b1c4]">{t.demoSpeed}</span>
            </div>

            <div className="relative mt-[52px] size-[260px]">
                <RingSvg size={260} label={`${clock(seconds)} / ${clock(total)}`}>
                    <Ring id={`${uid}-s1`} size={260} radius={118} stroke={14} value={seconds / total} colors={["#25c4ff", "#0a5cf0"]} />
                    <Ring id={`${uid}-s2`} size={260} radius={98} stroke={8} value={inBlock / BLOCK_SECS} colors={["#7bf062", "#35b63f"]} />
                </RingSvg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <p className="text-[50px] font-bold leading-none tabular-nums tracking-[-.02em]" role="timer">{clock(seconds)}</p>
                    <p className="mt-2 text-[13px] text-[#a9b1c4]">/ {clock(total)}</p>
                </div>
            </div>

            <p className="mt-[36px] text-[12px] font-semibold tracking-wide text-[#2ba4ff]">
                {t.set} {block + 1} {t.of} {blocks}
            </p>
            <p className="mt-1 text-center text-[26px] font-bold" aria-live="polite">
                {finished ? `${t.done} 🎉` : t.exercises[block % t.exercises.length]}
            </p>
            <p className="mt-1 h-5 text-[13px] text-[#a9b1c4]">
                {!finished && block < blocks - 1 && `${t.next}: ${t.exercises[(block + 1) % t.exercises.length]}`}
            </p>
            <p className="mt-5 flex items-center gap-2 text-[17px] font-semibold tabular-nums">
                <Flame className="size-5 fill-[#ff8a3d] text-[#ff4d23]" aria-hidden="true" />
                {kcal} kcal
            </p>

            <div className="mb-[74px] mt-auto flex items-center gap-6">
                <button type="button" onClick={onFinish} className="h-[50px] w-[86px] rounded-full border border-white/15 bg-white/[.06] text-[13px] font-medium">
                    {t.finish}
                </button>
                <button
                    type="button"
                    onClick={onToggle}
                    aria-label={running ? t.pause : finished ? t.again : t.resume}
                    className="flex size-[74px] items-center justify-center rounded-full border border-[#4a9bff] bg-[linear-gradient(180deg,#0a7bff,#0147d6)] shadow-[0_0_30px_rgba(0,110,255,.55)] transition-[scale] active:scale-95"
                >
                    {running ? <Pause className="size-8 fill-white" strokeWidth={0} /> : <Play className="ml-1 size-8 fill-white" strokeWidth={0} />}
                </button>
                <button
                    type="button"
                    onClick={onSkip}
                    disabled={finished}
                    aria-label={t.skip}
                    className="flex h-[50px] w-[86px] items-center justify-center rounded-full border border-white/15 bg-white/[.06] disabled:opacity-40"
                >
                    <SkipForward className="size-5" />
                </button>
            </div>
        </div>
    );
};

export default GymApp;
