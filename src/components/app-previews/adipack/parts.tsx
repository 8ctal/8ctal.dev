import { ScanLine, Search } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import type { Kind } from "./store";
import type { AdipackStrings } from "./strings";

export const Card = ({ className = "", children }: { className?: string; children: ReactNode }) => (
    <div className={`rounded-[20px] border border-white/10 bg-[linear-gradient(180deg,rgba(26,26,34,.88),rgba(18,18,24,.9))] ${className}`}>{children}</div>
);

export const Code = ({ children, className = "" }: { children: string; className?: string }) => (
    <span className={`font-mono text-[14.5px] tracking-[-.01em] text-white ${className}`}>{children}</span>
);

/** Title block + the scrollable area under it, shared by the five tabs. */
export const Screen = ({ title, subtitle, header, children }: { title: string; subtitle: string; header?: ReactNode; children: ReactNode }) => (
    <div className="absolute inset-0 flex flex-col pt-[54px]">
        <div className="shrink-0 px-[17px]">
            <h4 className="text-[27px] font-bold leading-[34px] tracking-[-.02em]">{title}</h4>
            <p className="text-[12.5px] leading-[17px] text-[#9a9aa8]">{subtitle}</p>
            {header}
        </div>
        <div className="mt-[13px] min-h-0 flex-1 overflow-y-auto px-[17px] pb-[100px] [scrollbar-width:none]">{children}</div>
    </div>
);

interface SearchFieldProps {
    value: string;
    onChange: (value: string) => void;
    label: string;
    scanLabel?: string;
    onScan?: () => void;
}

export const SearchField = ({ value, onChange, label, scanLabel, onScan }: SearchFieldProps) => (
    <div className="mt-[12px] flex h-[48px] items-center gap-[12px] rounded-[15px] border border-white/12 bg-[#0c0c14]/80 pl-[14px] pr-[6px] focus-within:border-[#5b86ff]">
        <Search className="size-[18px] shrink-0 text-[#a5a5b2]" aria-hidden="true" />
        <input
            type="search"
            aria-label={label}
            placeholder={label}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[16px] text-white outline-none placeholder:text-[#9a9aa8]"
        />
        {onScan && (
            <button type="button" onClick={onScan} aria-label={scanLabel} className="flex size-[38px] items-center justify-center text-[#5b86ff]">
                <ScanLine className="size-[20px]" aria-hidden="true" />
            </button>
        )}
    </div>
);

const TAG_STYLES: Record<Kind | "neutral", string> = {
    in: "bg-[#143326] text-[#4fdc8b]",
    out: "bg-[#3b1d25] text-[#ff7a7a]",
    adjust: "bg-[#222450] text-[#8f7bff]",
    neutral: "bg-white/8 text-[#a5a5b2]",
};

export const Tag = ({ kind, children }: { kind: Kind | "neutral"; children: ReactNode }) => (
    <span className={`inline-flex h-[22px] items-center rounded-full px-[9px] text-[12px] font-medium tabular-nums ${TAG_STYLES[kind]}`}>{children}</span>
);

export const Primary = ({ children, disabled, onClick, className = "" }: { children: ReactNode; disabled?: boolean; onClick?: () => void; className?: string }) => (
    <button
        type={onClick ? "button" : "submit"}
        disabled={disabled}
        onClick={onClick}
        className={`h-[50px] w-full rounded-[16px] bg-[#5b86ff] text-[15px] font-semibold text-white transition-[scale,opacity] duration-150 active:scale-[.98] disabled:opacity-35 ${className}`}
    >
        {children}
    </button>
);

/** A barcode-looking pattern derived from the code, so each one differs. */
const Barcode = ({ code }: { code: string }) => {
    let x = 0;
    const bars = [...code.repeat(3)].map((character, index) => {
        const width = 1 + ((character.charCodeAt(0) + index) % 4);
        const bar = <rect key={index} x={x} width={width} height="70" fill="#0b0b12" />;
        x += width + 1 + ((character.charCodeAt(0) * (index + 1)) % 3);
        return bar;
    });
    return (
        <svg viewBox={`-10 -10 ${x + 20} 104`} className="w-[210px] rounded-[8px] bg-[#e9e9f2]" aria-hidden="true">
            {bars}
            <text x={x / 2} y="87" textAnchor="middle" fontSize="13" fontFamily="monospace" fill="#0b0b12">{code}</text>
        </svg>
    );
};

const SCAN_MS = 1700;

/** Camera view that "reads" one of the demo codes after a moment. */
export const Scanner = ({ t, code, active, onRead, onClose }: { t: AdipackStrings; code: string; active: boolean; onRead: (code: string) => void; onClose: () => void }) => {
    const readRef = useRef(onRead);
    useEffect(() => {
        readRef.current = onRead;
    }, [onRead]);

    useEffect(() => {
        if (!active) return undefined;
        const timeout = window.setTimeout(() => readRef.current(code), SCAN_MS);
        return () => window.clearTimeout(timeout);
    }, [active, code]);

    return (
        <div role="dialog" aria-label={t.scan} className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_45%,#2b2b3a,#08080e_75%)] transition-opacity duration-200 starting:opacity-0">
            <div className="relative flex h-[190px] w-[280px] items-center justify-center">
                <div className="-rotate-2"><Barcode code={code} /></div>
                {["left-0 top-0 border-l-[3px] border-t-[3px] rounded-tl-[16px]", "right-0 top-0 border-r-[3px] border-t-[3px] rounded-tr-[16px]", "bottom-0 left-0 border-b-[3px] border-l-[3px] rounded-bl-[16px]", "bottom-0 right-0 border-b-[3px] border-r-[3px] rounded-br-[16px]"].map((corner) => (
                    <span key={corner} className={`absolute size-[34px] border-[#5b86ff] ${corner}`} />
                ))}
                <span
                    className="absolute inset-x-[14px] h-[2px] bg-[#5b86ff] shadow-[0_0_14px_3px_rgba(91,134,255,.7)] transition-[top] ease-in-out starting:top-[14%]"
                    style={{ top: "86%", transitionDuration: `${SCAN_MS - 200}ms` }}
                />
            </div>
            <p className="mt-7 text-[15px] font-medium" role="status">{t.scanning}</p>
            <button type="button" onClick={onClose} className="absolute bottom-[70px] h-[46px] rounded-full border border-white/15 bg-white/10 px-7 text-[14px] font-medium">{t.close}</button>
        </div>
    );
};
