import { Bell, ChevronRight, Dumbbell, Flame, Minus, Plus, Star, Trophy, Volume2 } from "lucide-react";
import { useState } from "react";

import Sheet from "../ui/Sheet";
import Switch from "../ui/Switch";
import { TREND, WORKOUTS } from "./data";
import { Card, Chips, PrimaryButton } from "./parts";
import type { GymStrings } from "./strings";

const Title = ({ children }: { children: string }) => (
    <p className="absolute left-[22px] top-[60px] text-[30px] font-bold tracking-[-.02em]">{children}</p>
);

interface WorkoutsProps {
    t: GymStrings;
    reducedMotion: boolean;
    onStart: (workout: number) => void;
}

const KIND_ICONS = [Dumbbell, Dumbbell, Flame, Star];

export const Workouts = ({ t, reducedMotion, onStart }: WorkoutsProps) => {
    const [filter, setFilter] = useState(0);
    const [open, setOpen] = useState(false);
    // Kept apart from `open` so the sheet doesn't blank out while it closes.
    const [detail, setDetail] = useState(0);
    const item = WORKOUTS[detail];

    return (
        <>
            <Title>{t.workoutsTitle}</Title>
            <div className="absolute left-[21px] top-[112px]">
                <Chips items={t.filters} value={filter} onChange={setFilter} label={t.workoutsTitle} />
            </div>
            <ul className="absolute inset-x-[21px] bottom-[96px] top-[162px] space-y-[10px] overflow-y-auto pb-3 [scrollbar-width:none]">
                {WORKOUTS.filter((entry) => filter === 0 || entry.kind === filter).map((entry) => {
                    const Icon = KIND_ICONS[entry.kind];
                    return (
                        <li key={entry.name}>
                            <button
                                type="button"
                                onClick={() => {
                                    setDetail(entry.name);
                                    setOpen(true);
                                }}
                                className="block w-full text-left transition-[scale] active:scale-[.98]"
                            >
                                <Card className="flex h-[78px] items-center gap-3.5 px-4">
                                    <span className="flex size-[46px] items-center justify-center rounded-[14px] bg-[#0a6cff]/20 text-[#3fb0ff] shadow-[inset_0_0_0_1px_rgba(63,176,255,.35)]">
                                        <Icon className="size-5" aria-hidden="true" />
                                    </span>
                                    <span className="flex-1 text-[15px] font-semibold">
                                        {t.workoutNames[entry.name]}
                                        <span className="block pt-0.5 text-[12px] font-normal text-[#a9b1c4]">
                                            {entry.mins} {t.mins} · {entry.kcal} kcal · {t.level[entry.level]}
                                        </span>
                                    </span>
                                    <ChevronRight className="size-4 text-[#7d879d]" aria-hidden="true" />
                                </Card>
                            </button>
                        </li>
                    );
                })}
            </ul>
            <Sheet
                open={open}
                onClose={() => setOpen(false)}
                label={t.workoutNames[item.name]}
                closeLabel={t.close}
                reducedMotion={reducedMotion}
                className="border-t border-white/15 bg-[#0a1020] text-white"
            >
                <p className="text-[22px] font-bold">{t.workoutNames[item.name]}</p>
                <p className="mt-1 text-[13px] text-[#a9b1c4]">
                    {item.mins} {t.mins} · {item.kcal} kcal · {t.level[item.level]}
                </p>
                <ol className="my-4 divide-y divide-white/8 text-[14px]">
                    {t.exercises.map((exercise, index) => (
                        <li key={exercise} className="flex h-[42px] items-center gap-3">
                            <span className="w-4 text-[12px] tabular-nums text-[#3fb0ff]">{index + 1}</span>
                            <span className="flex-1">{exercise}</span>
                            <span className="text-[12px] tabular-nums text-[#7d879d]">3 × {10 + (index % 3) * 2}</span>
                        </li>
                    ))}
                </ol>
                <PrimaryButton
                    className="h-[48px] text-[15px]"
                    onClick={() => {
                        setOpen(false);
                        onStart(item.name);
                    }}
                >
                    {t.startThis}
                </PrimaryButton>
            </Sheet>
        </>
    );
};

export const Analytics = ({ t, lang, uid }: { t: GymStrings; lang: string; uid: string }) => {
    const [metric, setMetric] = useState(0);
    const [point, setPoint] = useState(6);
    const series = TREND[metric];
    const min = Math.min(...series);
    const max = Math.max(...series);
    const xy = series.map((value, index) => [15 + index * 47, 118 - ((value - min) / (max - min)) * 90]);
    const line = xy
        .map(([x, y], index) => {
            if (!index) return `M${x} ${y}`;
            const [px, py] = xy[index - 1];
            return `C${px + 20} ${py} ${x - 20} ${y} ${x} ${y}`;
        })
        .join("");
    const unit = [t.mins, "kcal", "kg"][metric];
    const change = Math.round(((series[6] - series[0]) / series[0]) * 1000) / 10;
    const format = (value: number) => value.toLocaleString(lang === "es" ? "es-CO" : "en-US");

    return (
        <>
            <Title>{t.analytics}</Title>
            <div className="absolute left-[21px] top-[112px]">
                <Chips items={t.metrics} value={metric} onChange={setMetric} label={t.analytics} />
            </div>
            <Card className="absolute left-[21px] top-[162px] w-[348px] p-4">
                <p className="text-[11px] text-[#a9b1c4]">{t.weekNumber} {point + 1}</p>
                <p className="text-[30px] font-bold leading-tight tabular-nums">
                    {format(series[point])} <span className="text-[14px] font-normal text-[#a9b1c4]">{unit}</span>
                </p>
                <p className="text-[12px] text-[#a9b1c4]">
                    <span className="font-semibold text-[#7bf062]">{change > 0 ? "+" : "−"}{format(Math.abs(change))}%</span> {t.vsPrevious}
                </p>
                <div className="relative mt-3">
                    <svg viewBox="0 0 312 130" className="block w-full" aria-hidden="true">
                        <defs>
                            <linearGradient id={`${uid}-a`} x1="0" y1="0" x2="0" y2="1">
                                <stop stopColor="#1e90ff" stopOpacity=".45" />
                                <stop offset="1" stopColor="#1e90ff" stopOpacity="0" />
                            </linearGradient>
                        </defs>
                        {[28, 73, 118].map((y) => <path key={y} d={`M0 ${y}H312`} stroke="white" strokeOpacity=".07" />)}
                        <path d={`${line}V130H15Z`} fill={`url(#${uid}-a)`} />
                        <path d={line} fill="none" stroke="#35b6ff" strokeWidth="2.5" strokeLinecap="round" />
                        <path d={`M${xy[point][0]} 10V130`} stroke="#35b6ff" strokeOpacity=".4" strokeDasharray="3 3" />
                        <circle cx={xy[point][0]} cy={xy[point][1]} r="5.5" fill="#0a1020" stroke="#7cd2ff" strokeWidth="2.5" />
                    </svg>
                    <div className="absolute inset-0 flex">
                        {series.map((value, index) => (
                            <button
                                key={index}
                                type="button"
                                aria-pressed={point === index}
                                aria-label={`${t.weekNumber} ${index + 1}: ${format(value)} ${unit}`}
                                onClick={() => setPoint(index)}
                                onPointerEnter={() => setPoint(index)}
                                className="flex-1"
                            />
                        ))}
                    </div>
                </div>
            </Card>
            <p className="absolute left-[22px] top-[438px] text-[16px] font-semibold">{t.records}</p>
            <ul className="absolute inset-x-[21px] top-[470px] space-y-[9px]">
                {t.recordNames.map((name, index) => (
                    <li key={name}>
                        <Card className="flex h-[60px] items-center gap-3 px-4">
                            <Trophy className={`size-5 ${["text-[#ffc845]", "text-[#3fb0ff]", "text-[#7bf062]"][index]}`} aria-hidden="true" />
                            <span className="flex-1 text-[14px] font-medium">{name}</span>
                            <span className="text-[16px] font-semibold tabular-nums">{["110 kg", "135 kg", "3:40"][index]}</span>
                        </Card>
                    </li>
                ))}
            </ul>
        </>
    );
};

interface ProfileProps {
    t: GymStrings;
    weeklyGoal: number;
    setWeeklyGoal: (value: number) => void;
    moveGoal: number;
    setMoveGoal: (value: number) => void;
}

export const Profile = ({ t, weeklyGoal, setWeeklyGoal, moveGoal, setMoveGoal }: ProfileProps) => {
    const [flags, setFlags] = useState([true, false]);
    const goals = [
        { name: t.weeklyGoal, value: weeklyGoal, unit: t.perWeek, step: 1, min: 3, max: 9, set: setWeeklyGoal },
        { name: t.moveGoal, value: moveGoal, unit: "kcal", step: 50, min: 400, max: 1200, set: setMoveGoal },
    ];

    return (
        <>
            <Title>{t.profile}</Title>
            <Card className="absolute left-[21px] top-[116px] flex h-[92px] w-[348px] items-center gap-4 px-4">
                <span className="flex size-[58px] items-center justify-center rounded-full bg-[linear-gradient(135deg,#1e90ff,#6a35e8)] text-[22px] font-bold shadow-[0_0_20px_rgba(60,110,255,.5)]" aria-hidden="true">
                    A
                </span>
                <p className="text-[19px] font-semibold">
                    Alex
                    <span className="flex items-center gap-1.5 pt-0.5 text-[13px] font-normal text-[#a9b1c4]">
                        <Flame className="size-4 text-[#ff8a3d]" aria-hidden="true" />
                        {t.streak}
                    </span>
                </p>
            </Card>
            <div className="absolute inset-x-[21px] top-[222px] space-y-[10px]">
                {goals.map((goal) => (
                    <Card key={goal.name} className="flex h-[72px] items-center px-4">
                        <p className="flex-1 text-[14px] font-medium">
                            {goal.name}
                            <span className="block text-[12px] font-normal tabular-nums text-[#a9b1c4]">{goal.value} {goal.unit}</span>
                        </p>
                        {[-1, 1].map((sign) => (
                            <button
                                key={sign}
                                type="button"
                                aria-label={`${sign < 0 ? t.less : t.more}: ${goal.name}`}
                                onClick={() => goal.set(Math.min(goal.max, Math.max(goal.min, goal.value + sign * goal.step)))}
                                className="ml-2 flex size-[38px] items-center justify-center rounded-full border border-white/15 bg-white/[.05] transition-[scale] active:scale-90"
                            >
                                {sign < 0 ? <Minus className="size-4" /> : <Plus className="size-4" />}
                            </button>
                        ))}
                    </Card>
                ))}
                {[t.reminders, t.sounds].map((name, index) => {
                    const Icon = [Bell, Volume2][index];
                    return (
                        <Card key={name} className="flex h-[60px] items-center gap-3 px-4 text-[14px] font-medium">
                            <Icon className="size-5 text-[#3fb0ff]" aria-hidden="true" />
                            <span className="flex-1">{name}</span>
                            <Switch
                                label={name}
                                color="#0a6cff"
                                checked={flags[index]}
                                onChange={(value) => setFlags(flags.map((flag, i) => (i === index ? value : flag)))}
                            />
                        </Card>
                    );
                })}
            </div>
        </>
    );
};
