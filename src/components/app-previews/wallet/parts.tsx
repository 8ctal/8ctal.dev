import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import type { WalletStrings } from "./strings";
import { GREEN, INDIGO, INK, money, MUTED, RED, signed } from "./theme";

/** The light glass panel of the design. Plain gradient and shadow: nothing
 * behind it moves, so a backdrop blur would only cost GPU time. */
export const Card = ({ className = "", children }: { className?: string; children: ReactNode }) => (
    <div
        className={`rounded-[20px] border border-white bg-[linear-gradient(160deg,rgba(255,255,255,.92),rgba(246,248,255,.78))] shadow-[0_8px_22px_rgba(80,95,190,.10),0_1px_2px_rgba(80,95,190,.06)] ${className}`}
    >
        {children}
    </div>
);

export interface Movement {
    id: string;
    name: string;
    category: string;
    date: string;
    amount: number;
}

export const DirectionIcon = ({ amount, size = 32 }: { amount: number; size?: number }) => {
    const Icon = amount < 0 ? ArrowUpRight : ArrowDownLeft;
    return (
        <span
            className="flex shrink-0 items-center justify-center rounded-full border-2 border-white shadow-[0_2px_8px_rgba(80,95,190,.12)]"
            style={{ width: size, height: size, background: amount < 0 ? "#fbdfe5" : "#cdf0e4", color: amount < 0 ? RED : GREEN }}
        >
            <Icon style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={2.2} aria-hidden="true" />
        </span>
    );
};

export const MovementRow = ({ item, onOpen }: { item: Movement; onOpen: (item: Movement) => void }) => (
    <button type="button" onClick={() => onOpen(item)} className="block w-full text-left transition-[scale] duration-150 active:scale-[.98]">
        <Card className="flex h-[53px] items-center gap-[12px] pl-[13px] pr-[16px]">
            <DirectionIcon amount={item.amount} />
            <span className="min-w-0 flex-1 text-[12px] font-semibold leading-[15px]">
                <span className="block truncate">{item.name}</span>
                <span className="block truncate text-[10px] font-normal" style={{ color: MUTED }}>
                    {item.category} · {item.date}
                </span>
            </span>
            <span className="text-[12.5px] font-semibold tabular-nums" style={{ color: item.amount < 0 ? RED : GREEN }}>
                {signed(item.amount)}
            </span>
        </Card>
    </button>
);

type Point = [number, number];

/** Smooth path through the points: Catmull-Rom converted to Béziers. */
const smooth = (points: Point[]) =>
    points.reduce((path, [x, y], index) => {
        if (!index) return `M${x} ${y}`;
        const before = points[index - 2] ?? points[index - 1];
        const from = points[index - 1];
        const after = points[index + 1] ?? [x, y];
        const c1 = [from[0] + (x - before[0]) / 6, from[1] + (y - before[1]) / 6];
        const c2 = [x - (after[0] - from[0]) / 6, y - (after[1] - from[1]) / 6];
        return `${path}C${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${x} ${y}`;
    }, "");

interface ChartProps {
    t: WalletStrings;
    range: number;
    income: number[];
    expenses: number[];
    labels: string[];
    /** Skip the draw-in and morph. */
    instant: boolean;
}

const LEFT = 36;
const RIGHT = 318;
const TOP = 8;
const BOTTOM = 110;

/**
 * Income/expenses chart. Changing the range redraws the lines from left to
 * right; hovering, dragging or the arrow keys move the tooltip.
 */
export const FlowChart = ({ t, range, income, expenses, labels, instant }: ChartProps) => {
    const uid = useId();
    const [focus, setFocus] = useState<number | null>(null);
    const [reveal, setReveal] = useState(instant ? 1 : 0);
    const chartRef = useRef<HTMLDivElement>(null);

    useEffect(() => setFocus(null), [range]);

    useEffect(() => {
        if (instant) {
            setReveal(1);
            return undefined;
        }
        const startedAt = performance.now();
        let frame = requestAnimationFrame(function tick(now) {
            const progress = Math.min(1, Math.max(0, now - startedAt) / 750);
            setReveal(1 - (1 - progress) ** 3);
            if (progress < 1) frame = requestAnimationFrame(tick);
        });
        return () => cancelAnimationFrame(frame);
    }, [range, instant]);

    // Axis top: the next multiple of 4 "nice" steps above the highest value.
    const peak = Math.max(...income, ...expenses);
    const step = [500, 1000, 2000, 2500, 5000, 10000].find((size) => size * 4 >= peak) ?? 20000;
    const x = (index: number) => LEFT + (index * (RIGHT - LEFT)) / (income.length - 1);
    const y = (value: number) => BOTTOM - (value / (step * 4)) * (BOTTOM - TOP);
    const series = [
        { name: t.income, values: income, color: "#2ebd94" },
        { name: t.expenses, values: expenses, color: "#6a70f2" },
    ].map((item) => ({ ...item, points: item.values.map((value, index): Point => [x(index), y(value)]) }));

    const pick = (clientX: number) => {
        const rect = chartRef.current?.getBoundingClientRect();
        if (!rect) return;
        // As a fraction of the box: the phone is scaled, so screen pixels
        // aren't chart units.
        const position = ((clientX - rect.left) / rect.width) * 326;
        const index = Math.round(((position - LEFT) / (RIGHT - LEFT)) * (income.length - 1));
        setFocus(Math.min(income.length - 1, Math.max(0, index)));
    };

    return (
        <div
            ref={chartRef}
            role="slider"
            tabIndex={0}
            aria-label={t.points}
            aria-valuemin={0}
            aria-valuemax={labels.length - 1}
            aria-valuenow={focus ?? 0}
            aria-valuetext={focus === null ? undefined : `${labels[focus]}: ${t.income} ${money(income[focus])}, ${t.expenses} ${money(expenses[focus])}`}
            className="relative touch-pan-y outline-offset-4"
            onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                pick(event.clientX);
            }}
            onPointerMove={(event) => (event.pointerType === "mouse" || event.buttons > 0) && pick(event.clientX)}
            onPointerLeave={() => setFocus(null)}
            onKeyDown={(event) => {
                const delta = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
                if (!delta) return;
                event.preventDefault();
                setFocus((value) => (value === null ? 0 : Math.min(labels.length - 1, Math.max(0, value + delta))));
            }}
        >
            <svg viewBox="0 0 326 132" className="block w-full" aria-hidden="true">
                <defs>
                    {series.map((item, index) => (
                        <linearGradient key={index} id={`${uid}-f${index}`} x1="0" y1="0" x2="0" y2="1">
                            <stop stopColor={item.color} stopOpacity=".2" />
                            <stop offset="1" stopColor={item.color} stopOpacity=".05" />
                        </linearGradient>
                    ))}
                    <clipPath id={`${uid}-c`}>
                        <rect x="0" y="0" width={LEFT - 5 + (RIGHT - LEFT + 13) * reveal} height="132" />
                    </clipPath>
                </defs>
                {[0, 1, 2, 3, 4].map((line) => (
                    <g key={line}>
                        <path d={`M${LEFT} ${y(line * step)}H${RIGHT}`} stroke="#5b66b8" strokeOpacity=".12" strokeWidth=".7" />
                        <text x={LEFT - 8} y={y(line * step) + 3} textAnchor="end" fontSize="8.5" fill={MUTED}>
                            {(line * step).toLocaleString("en-US")}
                        </text>
                    </g>
                ))}
                {labels.map((label, index) => (
                    <text
                        key={label}
                        x={x(index)}
                        y="129"
                        textAnchor={index === labels.length - 1 ? "end" : "middle"}
                        dx={index === labels.length - 1 ? 5 : 0}
                        fontSize="8.5"
                        fontWeight={focus === index ? 700 : 400}
                        fill={focus === index ? INK : MUTED}
                    >
                        {label}
                    </text>
                ))}
                <g clipPath={`url(#${uid}-c)`}>
                    {series.map((item, index) => (
                        <g key={index}>
                            <path d={`${smooth(item.points)}V${BOTTOM}H${LEFT}Z`} fill={`url(#${uid}-f${index})`} />
                            <path d={smooth(item.points)} fill="none" stroke={item.color} strokeWidth="1.3" strokeLinecap="round" />
                            {item.points.map(([cx, cy], point) => (
                                <circle key={point} cx={cx} cy={cy} r={focus === point ? 4 : 2.5} fill={item.color} stroke="#fff" strokeWidth={focus === point ? 1.5 : 0} />
                            ))}
                        </g>
                    ))}
                </g>
                {focus !== null && <path d={`M${x(focus)} ${TOP}V${BOTTOM}`} stroke={INDIGO} strokeOpacity=".35" strokeWidth=".8" strokeDasharray="3 3" />}
            </svg>
            {focus !== null && (
                <div
                    className="pointer-events-none absolute -top-[14px] w-[112px] rounded-[10px] bg-[#0b1040] px-[9px] py-[6px] text-[9.5px] leading-[14px] text-white shadow-[0_6px_18px_rgba(11,16,64,.3)]"
                    style={{ left: `${(Math.min(268, Math.max(58, x(focus))) / 326) * 100}%`, translate: "-50% -60%" }}
                >
                    <span className="block font-semibold">{labels[focus]}</span>
                    {series.map((item) => (
                        <span key={item.name} className="flex items-center gap-[5px]">
                            <span className="size-[6px] rounded-full" style={{ background: item.color }} />
                            <span className="flex-1 opacity-75">{item.name}</span>
                            <span className="tabular-nums">${item.values[focus].toLocaleString("en-US")}</span>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
};
