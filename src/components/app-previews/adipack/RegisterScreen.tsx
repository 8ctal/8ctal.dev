import { ArrowDownLeft, ArrowUpRight, Check, Minus, Plus, SlidersHorizontal } from "lucide-react";
import { useState } from "react";

import type { RequestScan } from "./AdipackApp";
import { Card, Code, Primary, Screen, SearchField } from "./parts";
import { describe, EMPLOYEES, type Dispatch, type Item, type Kind } from "./store";
import type { AdipackStrings } from "./strings";

export interface RegisterStart {
    /** Changes on every entry, to start the stepper over. */
    key: number;
    kind?: Kind;
    code?: string;
}

interface RegisterScreenProps {
    t: AdipackStrings;
    start: RegisterStart;
    items: Item[];
    dispatch: Dispatch;
    requestScan: RequestScan;
    onSeeMovements: () => void;
    onRestart: () => void;
}

const KINDS = [
    { kind: "in" as const, Icon: ArrowDownLeft, style: "bg-[#143326] text-[#4fdc8b]" },
    { kind: "out" as const, Icon: ArrowUpRight, style: "bg-[#3b1d25] text-[#ff7a7a]" },
    { kind: "adjust" as const, Icon: SlidersHorizontal, style: "bg-[#222450] text-[#8f7bff]" },
];

/** Three steps: what, which item, how many. Entry points that already know an
 * answer (an item's sheet, the "adjust" menu row) skip its step. */
const RegisterScreen = ({ t, start, items, dispatch, requestScan, onSeeMovements, onRestart }: RegisterScreenProps) => {
    const [step, setStep] = useState(start.kind ? (start.code ? 2 : 1) : 0);
    const [kind, setKind] = useState<Kind>(start.kind ?? "in");
    const [code, setCode] = useState(start.code ?? null);
    const [query, setQuery] = useState("");
    const item = items.find((entry) => entry.code === code);
    // For an adjustment the number is the real count, so it opens on the
    // current one.
    const [quantity, setQuantity] = useState(start.kind === "adjust" && item ? item.quantity : 1);
    const [employee, setEmployee] = useState(EMPLOYEES[0]);
    const [result, setResult] = useState<{ before: number; after: number } | null>(null);

    const choose = (next: string) => {
        setCode(next);
        setQuantity(kind === "adjust" ? (items.find((entry) => entry.code === next)?.quantity ?? 0) : 1);
        setStep(2);
    };

    const before = item?.quantity ?? 0;
    const after = kind === "in" ? before + quantity : kind === "out" ? before - quantity : quantity;
    const invalid = after < 0 || after === before;
    const change = (delta: number) => setQuantity((value) => Math.min(999, Math.max(kind === "adjust" ? 0 : 1, value + delta)));

    if (result && item) {
        return (
            <Screen title={t.tabs[2]} subtitle={item.code}>
                <div className="flex flex-col items-center pt-[70px] text-center" role="status">
                    <span className="flex size-[84px] items-center justify-center rounded-full bg-[#143326] text-[#4fdc8b] transition-[scale] duration-300 starting:scale-50">
                        <Check className="size-10" aria-hidden="true" />
                    </span>
                    <p className="mt-5 text-[20px] font-semibold">{t.registered}</p>
                    <p className="mt-2 text-[34px] font-bold tabular-nums">{result.before} <span className="text-[#9a9aa8]">→</span> {result.after}</p>
                    <p className="text-[13px] text-[#9a9aa8]">{describe(item, t) || item.code}</p>
                    <Primary onClick={onRestart} className="mt-10">{t.another}</Primary>
                    <button type="button" onClick={onSeeMovements} className="mt-2 h-[46px] text-[14px] font-medium text-[#7ba0ff]">{t.seeMovements}</button>
                </div>
            </Screen>
        );
    }

    return (
        <Screen
            title={t.tabs[2]}
            subtitle={t.registerSub(step + 1)}
            header={
                <>
                    <div className="mt-[13px] flex gap-[6px]" aria-hidden="true">
                        {[0, 1, 2].map((index) => (
                            <span key={index} className={`h-[4px] flex-1 rounded-full transition-colors duration-300 ${index <= step ? "bg-[#5b86ff]" : "bg-white/12"}`} />
                        ))}
                    </div>
                    <p className="mt-[18px] text-[18px] font-semibold">{t.stepTitles[step]}</p>
                    {step === 1 && <SearchField value={query} onChange={setQuery} label={t.searchItems} scanLabel={t.scan} onScan={() => requestScan(choose)} />}
                </>
            }
        >
            {step === 0 && (
                <div className="space-y-[12px]">
                    {KINDS.map(({ kind: option, Icon, style }, index) => (
                        <button
                            key={option}
                            type="button"
                            className="block w-full text-left transition-[scale] active:scale-[.98]"
                            onClick={() => {
                                setKind(option);
                                setStep(1);
                            }}
                        >
                            <Card className="flex h-[86px] items-center gap-4 px-4">
                                <span className={`flex size-[48px] items-center justify-center rounded-[15px] ${style}`}><Icon className="size-[21px]" aria-hidden="true" /></span>
                                <span className="text-[16px] font-semibold">{t[option]}<span className="block text-[12.5px] font-normal text-[#9a9aa8]">{t.kindHelp[index]}</span></span>
                            </Card>
                        </button>
                    ))}
                </div>
            )}

            {step === 1 && (
                <>
                    <ul className="divide-y divide-white/8 rounded-[20px] border border-white/10 bg-[#15151d]/90 px-4">
                        {items
                            .filter((entry) => `${entry.code} ${describe(entry, t)}`.toLowerCase().includes(query.trim().toLowerCase()))
                            .map((entry) => (
                                <li key={entry.code}>
                                    <button type="button" onClick={() => choose(entry.code)} className="flex min-h-[58px] w-full items-center justify-between gap-3 py-2 text-left">
                                        <span className="min-w-0"><Code>{entry.code}</Code><span className="block truncate text-[12px] text-[#9a9aa8]">{describe(entry, t) || t.noDescription}</span></span>
                                        <span className="shrink-0 text-[14px] font-semibold tabular-nums text-[#6890ff]">{entry.quantity}</span>
                                    </button>
                                </li>
                            ))}
                    </ul>
                    <BackButton t={t} onClick={() => setStep(0)} />
                </>
            )}

            {step === 2 && item && (
                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (invalid) return;
                        dispatch({ type: "register", entries: [{ code: item.code, kind, delta: after - before, employee: kind === "out" ? employee : undefined }] });
                        setResult({ before, after });
                    }}
                >
                    <Card className="p-4">
                        <div className="flex items-baseline justify-between"><Code>{item.code}</Code><span className="text-[13px] font-medium text-[#7ba0ff]">{t[kind]}</span></div>
                        <p className="text-[12.5px] text-[#9a9aa8]">{describe(item, t) || t.noDescription}</p>
                        <div className="my-5 flex items-center justify-between">
                            <StepButton label={t.less} onClick={() => change(-1)}><Minus className="size-5" /></StepButton>
                            <input
                                aria-label={t.quantity}
                                inputMode="numeric"
                                value={quantity}
                                onChange={(event) => setQuantity(Math.min(999, Number(event.target.value.replace(/\D/g, ""))))}
                                className="w-[130px] bg-transparent text-center text-[46px] font-bold tabular-nums outline-none"
                            />
                            <StepButton label={t.more} onClick={() => change(1)}><Plus className="size-5" /></StepButton>
                        </div>
                        <div className="flex justify-between border-t border-white/10 pt-3 text-[13px] text-[#9a9aa8]">
                            <span>{t.current}: <strong className="text-white">{before}</strong></span>
                            <span>{t.after}: <strong className={after < 0 ? "text-[#ff7a7a]" : "text-[#6890ff]"}>{after}</strong></span>
                        </div>
                    </Card>
                    {kind === "out" && (
                        <>
                            <p className="mb-2 mt-4 text-[13px] text-[#9a9aa8]">{t.deliverTo}</p>
                            <div role="group" aria-label={t.deliverTo} className="flex gap-2">
                                {EMPLOYEES.map((name) => (
                                    <button key={name} type="button" aria-pressed={employee === name} onClick={() => setEmployee(name)} className={`h-[38px] flex-1 rounded-full border text-[13px] font-medium transition-colors ${employee === name ? "border-[#5b86ff] bg-[#5b86ff]" : "border-white/14 bg-[#0c0c14]/70"}`}>
                                        {name}
                                    </button>
                                ))}
                            </div>
                        </>
                    )}
                    <p className="mt-3 h-5 text-[13px] text-[#ff7a7a]" role="alert">{after < 0 && t.notEnough}</p>
                    <Primary disabled={invalid}>{t.confirm}</Primary>
                    <BackButton t={t} onClick={() => setStep(1)} />
                </form>
            )}
        </Screen>
    );
};

const StepButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) => (
    <button type="button" aria-label={label} onClick={onClick} className="flex size-[54px] items-center justify-center rounded-full border border-white/14 bg-[#222c50] transition-[scale] active:scale-90">
        {children}
    </button>
);

const BackButton = ({ t, onClick }: { t: AdipackStrings; onClick: () => void }) => (
    <button type="button" onClick={onClick} className="mx-auto mt-2 block h-[44px] px-6 text-[14px] font-medium text-[#a5a5b2]">{t.back}</button>
);

export default RegisterScreen;
