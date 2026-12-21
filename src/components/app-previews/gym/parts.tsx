import type { ReactNode } from "react";

interface CardProps {
    className?: string;
    children: ReactNode;
}

/** The dark glass panel every GymApp block sits on. */
export const Card = ({ className = "", children }: CardProps) => (
    <div
        className={`rounded-[20px] border border-white/15 bg-[linear-gradient(160deg,rgba(38,58,96,.42)_0%,rgba(10,15,28,.86)_38%,rgba(5,8,17,.92)_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_10px_30px_rgba(0,0,0,.45)] ${className}`}
    >
        {children}
    </div>
);

interface RingProps {
    /** 0..1 */
    value: number;
    radius: number;
    stroke: number;
    colors: [string, string];
    track?: string;
    /** Unique per phone: SVG gradient ids are global to the document. */
    id: string;
    size: number;
}

/** One progress ring. Its glow is a second, wider translucent stroke rather
 * than an SVG/CSS filter, which would be re-rasterised every animated frame. */
export const Ring = ({ value, radius, stroke, colors, track = "rgba(140,160,200,.14)", id, size }: RingProps) => {
    const length = 2 * Math.PI * radius;
    const arc = {
        cx: size / 2,
        cy: size / 2,
        r: radius,
        fill: "none",
        strokeLinecap: "round" as const,
        strokeDasharray: length,
        strokeDashoffset: length * (1 - Math.min(1, Math.max(0.0001, value))),
        style: { transition: "stroke-dashoffset 1s cubic-bezier(.22,1,.36,1)" },
    };

    return (
        <g>
            <defs>
                <linearGradient id={id} x1="1" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={colors[0]} />
                    <stop offset="1" stopColor={colors[1]} />
                </linearGradient>
            </defs>
            <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={track} strokeWidth={stroke} />
            <circle {...arc} stroke={colors[0]} strokeOpacity=".16" strokeWidth={stroke + 6} />
            <circle {...arc} stroke={`url(#${id})`} strokeWidth={stroke} />
        </g>
    );
};

export const RingSvg = ({ size, children, label }: { size: number; children: ReactNode; label: string }) => (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 overflow-visible" role="img" aria-label={label}>
        {children}
    </svg>
);

interface PrimaryButtonProps extends CardProps {
    onClick: () => void;
}

export const PrimaryButton = ({ onClick, children, className = "h-[38px] text-[13px]" }: PrimaryButtonProps) => (
    <button
        type="button"
        onClick={onClick}
        className={`flex w-full items-center justify-center gap-2 rounded-[12px] border border-[#4a9bff] bg-[linear-gradient(180deg,#0a7bff,#0147d6)] font-semibold text-white shadow-[0_0_18px_rgba(0,110,255,.45),inset_0_1px_0_rgba(255,255,255,.3)] transition-[scale,filter] duration-150 hover:brightness-110 active:scale-[.97] ${className}`}
    >
        {children}
    </button>
);

interface ChipsProps {
    items: string[];
    value: number;
    onChange: (index: number) => void;
    label: string;
}

export const Chips = ({ items, value, onChange, label }: ChipsProps) => (
    <div role="group" aria-label={label} className="flex gap-2">
        {items.map((item, index) => (
            <button
                key={item}
                type="button"
                aria-pressed={index === value}
                onClick={() => onChange(index)}
                className={`h-[34px] rounded-full border px-[14px] text-[13px] font-medium transition-colors duration-200 ${
                    index === value ? "border-[#3d95ff] bg-[#0a6cff]/30 text-white" : "border-white/12 bg-white/[.04] text-[#a9b4cc]"
                }`}
            >
                {item}
            </button>
        ))}
    </div>
);

export const Hexagon = ({ className, fill, stroke }: { className: string; fill: string; stroke: string }) => (
    <svg viewBox="0 0 54 54" className={className} aria-hidden="true">
        <path d="M27 2.5 48 14.5a3 3 0 0 1 1.5 2.6v19.8a3 3 0 0 1-1.5 2.6l-21 12-21-12a3 3 0 0 1-1.5-2.6V17.1A3 3 0 0 1 6 14.5Z" fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
);

/** The reference's out-of-focus neon gym, as plain gradients. */
export const Backdrop = () => (
    <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
            background: [
                "radial-gradient(60px 9px at 250px 133px, rgba(214,60,200,.5), transparent 70%)",
                "radial-gradient(52px 8px at 338px 142px, rgba(224,70,190,.5), transparent 70%)",
                "radial-gradient(46px 7px at 258px 92px, rgba(150,40,160,.35), transparent 70%)",
                "radial-gradient(60px 6px at 320px 118px, rgba(20,130,200,.4), transparent 70%)",
                "radial-gradient(34px 10px at 190px 5px, rgba(90,80,190,.6), transparent 70%)",
                "radial-gradient(10px 26px at 2px 166px, rgba(0,190,230,.45), transparent 75%)",
                "radial-gradient(90px 60px at 360px 350px, rgba(20,70,190,.35), transparent 70%)",
                "radial-gradient(260px 200px at 300px 150px, rgba(60,30,110,.35), transparent 70%)",
                "radial-gradient(300px 260px at 60px 480px, rgba(8,40,110,.35), transparent 70%)",
                "radial-gradient(300px 160px at 200px 800px, rgba(10,30,90,.4), transparent 70%)",
            ].join(","),
        }}
    />
);
