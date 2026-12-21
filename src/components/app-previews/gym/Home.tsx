import { Check, ChevronDown, ChevronRight, Flame, Star, Trophy } from "lucide-react";
import { useState } from "react";

import { useTween } from "../ui/useTween";
import { clock, NUTRITION, PLAN, TODAY, WEEKS, WORKOUTS, type GymModel } from "./data";
import { Card, Hexagon, PrimaryButton, Ring, RingSvg } from "./parts";
import type { GymStrings } from "./strings";

interface HomeProps {
    t: GymStrings;
    uid: string;
    /** False until the rings and bars should start filling in. */
    drawn: boolean;
    model: GymModel;
    workout: number;
    running: boolean;
    finished: boolean;
    weeklyGoal: number;
    moveGoal: number;
    seconds: number;
    instant: boolean;
    onStart: () => void;
}

const RING_COLORS: [string, string][] = [
    ["#ff4f7d", "#e0154f"],
    ["#7bf062", "#35b63f"],
    ["#25c4ff", "#0a6cff"],
];
const RING_TRACKS = ["rgba(255,79,125,.13)", "rgba(123,240,98,.12)", "rgba(37,196,255,.12)"];

const Home = ({ t, uid, drawn, model, workout, running, finished, weeklyGoal, moveGoal, seconds, instant, onStart }: HomeProps) => {
    const [view, setView] = useState(0);
    const left = Math.max(0, weeklyGoal - model.workouts);

    const legend = [
        { name: t.move, color: "#ff4f78", value: model.move, goal: moveGoal, unit: "kcal" },
        { name: t.exercise, color: "#6fe860", value: model.exercise, goal: 60, unit: t.mins },
        { name: t.stand, color: "#22c8ff", value: model.stand, goal: 12, unit: t.hrs },
    ];
    const buttonLabel = running ? clock(seconds) : finished ? t.again : model.extra ? t.resume : t.start;

    return (
        <>
            <p className="absolute left-[22px] top-[56px] text-[17px] font-light text-[#d6dbe8]">{t.greeting}</p>
            <p className="absolute left-[22px] top-[77px] flex items-center gap-2.5 text-[35px] font-bold leading-[44px] tracking-[-.02em]">
                Alex <span className="text-[29px]" aria-hidden="true">👋</span>
            </p>

            <div className="absolute left-[21px] top-[129px] flex h-[34px] rounded-full border border-white/15 bg-black/40 p-[3px]">
                {[t.today, t.plan].map((label, index) => (
                    <button
                        key={label}
                        type="button"
                        aria-pressed={view === index}
                        onClick={() => setView(index)}
                        className={`h-full min-w-[64px] rounded-full px-[14px] text-[12px] font-medium transition-colors duration-200 ${
                            view === index
                                ? "bg-[linear-gradient(180deg,rgba(70,110,170,.5),rgba(30,45,75,.5))] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.14)] [text-shadow:0_0_10px_rgba(90,170,255,.9)]"
                                : "text-[#b7bfd1]"
                        }`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {view === 1 ? (
                <Plan t={t} onStart={onStart} />
            ) : (
                <>
                    <Card className="absolute left-[21px] top-[177px] h-[225px] w-[210px] px-[17px] pt-[16px]">
                        <p className="text-[9.5px] font-semibold tracking-[.02em] text-[#2ba4ff]">{t.session}</p>
                        <p className="mt-[5px] truncate text-[19px] leading-[24px] font-semibold tracking-[-.01em]">{t.workoutNames[workout]}</p>
                        <p className="mt-[5px] text-[12.5px] leading-[18px] text-[#a9b1c4]">
                            <span className="font-semibold text-[#2ba4ff]">{model.minutes}</span> / {model.sessionMins} {t.mins}
                        </p>
                        <div className="mt-[9px] h-[5px] rounded-full bg-white/10">
                            <div
                                className="h-full rounded-full bg-[linear-gradient(90deg,#1263ff,#35c0ff)] shadow-[0_0_8px_rgba(40,140,255,.7)] transition-[width] duration-700"
                                style={{ width: `${drawn ? (model.minutes / model.sessionMins) * 100 : 0}%` }}
                            />
                        </div>
                        <div className="mt-[14px] flex h-[43px] items-center rounded-[12px] border border-white/10 bg-white/[.02]">
                            <span className="flex flex-1 items-center justify-center gap-[9px]">
                                <Flame className="size-[19px] fill-[#ff8a3d] text-[#ff4d23]" aria-hidden="true" />
                                <Amount value={model.kcal} unit="kcal" />
                            </span>
                            <span className="h-6 w-px bg-white/10" />
                            <span className="flex flex-1 items-center justify-center gap-[9px]">
                                <Star className="size-[19px] fill-[#6a35e8] text-[#9a6bff]" aria-hidden="true" />
                                <Amount value={model.points} unit={t.pts} />
                            </span>
                        </div>
                        <PrimaryButton onClick={onStart} className="mt-[12px] h-[38px] text-[13px] tabular-nums">
                            {running && <span className="size-[7px] rounded-full bg-[#7bf062] shadow-[0_0_8px_#7bf062]" />}
                            {buttonLabel}
                            <ChevronRight className="size-4" aria-hidden="true" />
                        </PrimaryButton>
                    </Card>

                    <div className="absolute left-[245px] top-[166px]">
                        <RingSvg size={124} label={legend.map((item) => `${item.name} ${item.value}/${item.goal}`).join(", ")}>
                            {legend.map((item, index) => (
                                <Ring
                                    key={index}
                                    id={`${uid}-r${index}`}
                                    size={124}
                                    radius={54.5 - index * 14.5}
                                    stroke={10.5}
                                    value={drawn ? item.value / item.goal : 0}
                                    colors={RING_COLORS[index]}
                                    track={RING_TRACKS[index]}
                                />
                            ))}
                        </RingSvg>
                    </div>
                    <dl className="absolute left-[250px] top-[297px] space-y-[8px]">
                        {legend.map((item) => (
                            <div key={item.name}>
                                <dt className="flex items-center gap-[6px] text-[11px]" style={{ color: item.color }}>
                                    <span className="size-[8px] rounded-full" style={{ background: item.color, boxShadow: `0 0 6px ${item.color}` }} />
                                    {item.name}
                                </dt>
                                <dd className="whitespace-nowrap pl-[14px] text-[10.5px] tabular-nums text-[#a9b1c4]">
                                    <span className="font-semibold text-white">{item.value}</span> / {item.goal} {item.unit}
                                </dd>
                            </div>
                        ))}
                    </dl>

                    <Weekly t={t} drawn={drawn} model={model} goal={weeklyGoal} />
                    <Nutrition t={t} uid={uid} drawn={drawn} instant={instant} />

                    <Card className="absolute left-[21px] top-[641px] flex h-[84px] w-[348px] items-center pl-[17px] pr-[14px]">
                        <span className="relative flex size-[54px] shrink-0 items-center justify-center">
                            <Hexagon className="absolute inset-0" fill="rgba(0,90,255,.22)" stroke="#1e90ff" />
                            <Trophy className="relative size-[24px] text-[#3fb0ff]" aria-hidden="true" />
                        </span>
                        <div className="ml-[15px] flex-1">
                            <p className="text-[12.5px] font-semibold">{t.keepGoing}</p>
                            <p className="mt-[3px] text-[10.5px] leading-[15px] text-[#a9b1c4]">{left ? t.away(left) : t.goalMet}</p>
                        </div>
                        <div className="ml-2 w-[60px] text-center">
                            <span className="relative mx-auto flex size-[38px] items-center justify-center text-[17px] font-semibold">
                                <Hexagon className="absolute inset-0" fill="rgba(20,60,160,.35)" stroke="rgba(60,120,255,.35)" />
                                <span className="relative">{left}</span>
                            </span>
                            <span className="mt-[2px] block text-[9.5px] leading-[12px] text-[#a9b1c4]">{t.left}</span>
                        </div>
                    </Card>
                </>
            )}
        </>
    );
};

const Amount = ({ value, unit }: { value: number; unit: string }) => (
    <span className="text-[12px] font-semibold leading-[13px] tabular-nums">
        {value}
        <span className="block text-[9.5px] font-normal text-[#a9b1c4]">{unit}</span>
    </span>
);

interface SelectProps {
    options: string[];
    value: number;
    onChange: (value: number) => void;
    label: string;
}

/** Two-option period picker: a tap flips it. A native <select> would open
 * the browser's own list, unscaled and outside the phone. */
const PeriodToggle = ({ options, value, onChange, label }: SelectProps) => (
    <button
        type="button"
        aria-label={`${label}: ${options[value]}`}
        onClick={() => onChange((value + 1) % options.length)}
        className="relative flex h-[18px] shrink-0 items-center gap-[3px] rounded-[6px] border border-white/10 bg-[#0d1322] px-[5px] text-[8.5px] text-[#dfe5f2] after:absolute after:-inset-2"
    >
        {options[value]}
        <ChevronDown className={`size-[9px] transition-transform ${value ? "rotate-180" : ""}`} aria-hidden="true" />
    </button>
);

const Weekly = ({ t, drawn, model, goal }: { t: GymStrings; drawn: boolean; model: GymModel; goal: number }) => {
    const [week, setWeek] = useState(0);
    const [selected, setSelected] = useState<number | null>(null);
    const bars = WEEKS[week].map((value, day) => (week === 0 && day === TODAY ? value + model.extra : value));
    const totals = week === 0 ? [model.workouts, 210 + model.extra] : [6, 300];

    return (
        <Card className="absolute left-[21px] top-[416px] h-[209px] w-[173px] px-[13px] pt-[13px]">
            <div className="flex items-center justify-between gap-1">
                <p className="truncate text-[10.5px] font-semibold">{t.weekly}</p>
                <PeriodToggle options={t.week} value={week} label={t.weekly} onChange={(value) => { setWeek(value); setSelected(null); }} />
            </div>
            <div className="mt-[8px] flex h-[90px] justify-between">
                {bars.map((value, day) => (
                    <button
                        key={day}
                        type="button"
                        aria-pressed={selected === day}
                        aria-label={`${t.days[day]}: ${value} ${t.mins}`}
                        onClick={() => setSelected(selected === day ? null : day)}
                        className="flex h-full w-[20px] flex-col items-center justify-end"
                    >
                        <span className={`mb-[2px] text-[8.5px] font-semibold text-[#7cc8ff] transition-opacity ${selected === day ? "opacity-100" : "opacity-0"}`}>
                            {value}
                        </span>
                        <span
                            className="w-[11px] rounded-[4px] transition-[height,opacity] duration-700 ease-out"
                            style={{
                                height: drawn ? Math.max(3, Math.min(76, value)) : 0,
                                opacity: selected === null || selected === day ? 1 : 0.4,
                                background:
                                    week === 0 && day === TODAY && !model.extra
                                        ? "linear-gradient(#1d4fc4,#10328c)"
                                        : "linear-gradient(#2fc0ff,#0b52e0)",
                            }}
                        />
                    </button>
                ))}
            </div>
            <div className="flex justify-between border-t border-white/10 pt-[5px] text-[7.5px] text-[#a9b1c4]">
                {t.days.map((day, index) => (
                    <span key={day} className={`w-[20px] text-center ${selected === index ? "font-semibold text-white" : ""}`}>{day}</span>
                ))}
            </div>
            <div className="mt-[8px] flex border-t border-white/8 pt-[7px]">
                <p className="flex-1 text-[9px] text-[#a9b1c4]">
                    {t.workoutsShort}
                    <span className="block text-[10.5px]"><span className="text-[15px] font-semibold text-white">{totals[0]}</span> / {goal}</span>
                </p>
                <p className="flex-1 border-l border-white/8 pl-[13px] text-[9px] text-[#a9b1c4]">
                    {t.time}
                    <span className="block text-[10.5px]"><span className="text-[15px] font-semibold tabular-nums text-white">{totals[1]}</span> {t.mins}</span>
                </p>
            </div>
        </Card>
    );
};

const MACRO_COLORS = ["#2ba4ff", "#ff4f78", "#7bf062"];

const Nutrition = ({ t, uid, drawn, instant }: { t: GymStrings; uid: string; drawn: boolean; instant: boolean }) => {
    const [day, setDay] = useState(0);
    const data = NUTRITION[day];
    const eaten = useTween(data.eaten, instant, 0);

    return (
        <Card className="absolute left-[203px] top-[416px] h-[209px] w-[166px] px-[12px] pt-[13px]">
            <div className="flex items-center justify-between">
                <p className="text-[10.5px] font-semibold">{t.nutrition}</p>
                <PeriodToggle options={t.nutritionDay} value={day} label={t.nutrition} onChange={setDay} />
            </div>
            <div className="relative mx-auto mt-[8px] size-[100px]">
                <RingSvg size={100} label={`${data.eaten} / ${data.goal} kcal`}>
                    <Ring id={`${uid}-n`} size={100} radius={45} stroke={6.5} value={drawn ? data.eaten / data.goal : 0} colors={["#25c4ff", "#0a5cf0"]} />
                </RingSvg>
                <p className="absolute inset-0 flex flex-col items-center justify-center text-[18px] font-semibold leading-[18px] tabular-nums">
                    {Math.round(eaten).toLocaleString("en-US")}
                    <span className="mt-[2px] text-[9.5px] font-normal leading-[13px] text-[#a9b1c4]">/ {data.goal.toLocaleString("en-US")} kcal</span>
                </p>
            </div>
            <div className="mt-[8px] flex justify-between border-t border-white/10 pt-[8px]">
                {t.macros.map((name, index) => (
                    <p key={name} className="text-[10.5px] font-semibold leading-[13px]">
                        <span className="flex items-center gap-[3px] text-[8.5px] font-normal text-[#dfe5f2]">
                            <span className="size-[5px] rounded-full" style={{ background: MACRO_COLORS[index] }} />
                            {name}
                        </span>
                        <span className="block pl-[8px] pt-[2px]">{data.macros[index][0]}%</span>
                        <span className="block pl-[8px] text-[9px] font-normal text-[#a9b1c4]">{data.macros[index][1]}g</span>
                    </p>
                ))}
            </div>
        </Card>
    );
};

const REST = 6;

const Plan = ({ t, onStart }: { t: GymStrings; onStart: () => void }) => {
    const [open, setOpen] = useState(TODAY);

    return (
        <ul className="absolute inset-x-[21px] bottom-[96px] top-[177px] space-y-[9px] overflow-y-auto pb-3 [scrollbar-width:none]">
            {PLAN.map((name, day) => (
                <li key={day}>
                    <Card>
                        <button
                            type="button"
                            aria-expanded={open === day}
                            onClick={() => setOpen(open === day ? -1 : day)}
                            className="flex h-[52px] w-full items-center gap-3 px-4 text-left"
                        >
                            <span
                                className={`flex size-[32px] items-center justify-center rounded-full text-[11px] font-semibold ${
                                    day === TODAY ? "bg-[#0a6cff] shadow-[0_0_14px_rgba(10,108,255,.7)]" : "bg-white/8 text-[#b7bfd1]"
                                }`}
                            >
                                {day < TODAY && name !== REST ? <Check className="size-4 text-[#7bf062]" aria-label={t.done} /> : t.days[day]}
                            </span>
                            <span className="flex-1 text-[14px] font-semibold">
                                {t.workoutNames[name]}
                                <span className="block text-[11px] font-normal text-[#a9b1c4]">
                                    {day === TODAY ? t.today : t.days[day]} · {name === REST ? t.rest : `${WORKOUTS[name].mins} ${t.mins}`}
                                </span>
                            </span>
                            <ChevronDown className={`size-4 text-[#a9b1c4] transition-transform ${open === day ? "rotate-180" : ""}`} aria-hidden="true" />
                        </button>
                        {open === day && (
                            <div className="px-4 pb-4">
                                <ul className="space-y-1.5 border-t border-white/10 pt-3 text-[12px] text-[#c4cbdb]">
                                    {t.exercises.slice(day % 3, (day % 3) + 3).map((exercise, index) => (
                                        <li key={exercise} className="flex justify-between">
                                            {exercise}
                                            <span className="tabular-nums text-[#7d879d]">{3 + (index % 2)} × {10 + index * 2}</span>
                                        </li>
                                    ))}
                                </ul>
                                {day === TODAY && (
                                    <PrimaryButton onClick={onStart} className="mt-3 h-[38px] text-[13px]">
                                        {t.start}
                                        <ChevronRight className="size-4" aria-hidden="true" />
                                    </PrimaryButton>
                                )}
                            </div>
                        )}
                    </Card>
                </li>
            ))}
        </ul>
    );
};

export default Home;
