import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Boxes, Cog, FileQuestion, LayoutGrid, PackagePlus, SlidersHorizontal, Undo2, User, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import type { AppPreviewProps } from "../types";
import Sheet from "../ui/Sheet";
import MoreScreen from "./MoreScreen";
import { Card, Code, Scanner, Screen, SearchField, Tag } from "./parts";
import RegisterScreen, { type RegisterStart } from "./RegisterScreen";
import { ago, describe, EMPLOYEES, useStore, type Item, type Movement } from "./store";
import { strings, type AdipackStrings } from "./strings";

const TABS = [Boxes, ArrowLeftRight, PackagePlus, Users, LayoutGrid];
const REGISTER = 2;
const TOAST_MS = 5000;

interface Toast {
    text: string;
    undo?: () => void;
}

/** Opens the scanner and hands the code it "reads" to the caller. */
export type RequestScan = (onRead: (code: string) => void) => void;

const AdipackApp = ({ active, lang, reducedMotion }: AppPreviewProps) => {
    const t = strings[lang];
    const [store, dispatch] = useStore();
    const [tab, setTab] = useState(0);
    const [start, setStart] = useState<RegisterStart>({ key: 0 });
    const [toast, setToast] = useState<Toast | null>(null);
    const [scan, setScan] = useState<{ code: string; onRead: (code: string) => void } | null>(null);
    const [scans, setScans] = useState(0);
    const [detail, setDetail] = useState<string | null>(null);

    useEffect(() => {
        if (!toast || !active) return undefined;
        const timeout = window.setTimeout(() => setToast(null), TOAST_MS);
        return () => window.clearTimeout(timeout);
    }, [toast, active]);

    const notify = useCallback((text: string, undo?: () => void) => setToast({ text, undo }), []);

    // Walks through the items instead of picking at random, so scanning
    // twice never lands on the same one.
    const requestScan: RequestScan = (onRead) => {
        setScan({ code: store.items[(scans * 3 + 2) % store.items.length].code, onRead });
        setScans(scans + 1);
    };

    const openRegister = (options: Omit<RegisterStart, "key">) => {
        setStart({ ...options, key: start.key + 1 });
        setTab(REGISTER);
        setDetail(null);
    };

    const item = store.items.find(({ code }) => code === detail);

    return (
        <div className="relative h-full w-full overflow-hidden bg-[linear-gradient(170deg,#0a0d1c,#120d22_55%,#0a0912)] text-white">
            <div aria-hidden="true" className="absolute left-[177px] top-[-122px] size-[305px] rounded-full bg-[#16244f]" />
            <div aria-hidden="true" className="absolute left-[-163px] top-[264px] size-[366px] rounded-full bg-[#221848]" />

            {tab === 0 && <Inventory t={t} lang={lang} items={store.items} movements={store.movements} requestScan={requestScan} onOpen={setDetail} />}
            {tab === 1 && (
                <Movements
                    t={t}
                    items={store.items}
                    movements={store.movements}
                    requestScan={requestScan}
                    onOpen={setDetail}
                    onCancel={(movement) => {
                        dispatch({ type: "cancel", id: movement.id });
                        notify(t.cancelledToast(movement.code), () => dispatch({ type: "restore", id: movement.id }));
                    }}
                />
            )}
            {tab === REGISTER && (
                <RegisterScreen key={start.key} {...{ t, start, dispatch, requestScan }} items={store.items} onSeeMovements={() => setTab(1)} onRestart={() => openRegister({})} />
            )}
            {tab === 3 && <Employees t={t} movements={store.movements} />}
            {tab === 4 && <MoreScreen {...{ t, store, dispatch, notify, reducedMotion }} onAdjust={() => openRegister({ kind: "adjust" })} />}

            {toast && (
                <div role="status" className="absolute inset-x-[17px] bottom-[92px] z-20 flex h-[50px] items-center justify-between rounded-[16px] border border-white/12 bg-[#23232f] pl-4 pr-2 text-[13px] shadow-[0_12px_30px_rgba(0,0,0,.5)] transition-[translate,opacity] duration-200 starting:translate-y-3 starting:opacity-0">
                    <span className="truncate">{toast.text}</span>
                    {toast.undo && (
                        <button
                            type="button"
                            className="h-[36px] shrink-0 rounded-[11px] px-3 font-semibold text-[#7ba0ff]"
                            onClick={() => {
                                toast.undo?.();
                                setToast(null);
                            }}
                        >
                            {t.undo}
                        </button>
                    )}
                </div>
            )}

            <nav aria-label="Adipack Inventory" className="absolute left-[13px] top-[763px] z-10 flex h-[67px] w-[364px] items-center rounded-[33px] border border-white/12 bg-[#17171f]/97 px-[5px]">
                {TABS.map((Icon, index) => {
                    const selected = tab === index;
                    const pill = index === REGISTER ? "bg-[#5b86ff] text-white" : selected ? "bg-[#222c50] text-[#5b86ff]" : "text-[#a5a5b2]";
                    return (
                        <button
                            key={index}
                            type="button"
                            data-tour-tap
                            aria-current={selected ? "page" : undefined}
                            onClick={() => (index === REGISTER ? openRegister({}) : setTab(index))}
                            className={`flex flex-1 flex-col items-center gap-[4px] text-[10.5px] ${selected ? "font-medium text-white" : "text-[#a5a5b2]"}`}
                        >
                            <span className={`flex h-[31px] w-[45px] items-center justify-center rounded-full transition-colors duration-200 ${pill}`}>
                                <Icon className="size-[20px]" strokeWidth={1.8} aria-hidden="true" />
                            </span>
                            {t.tabs[index]}
                        </button>
                    );
                })}
            </nav>

            <Sheet open={Boolean(item)} onClose={() => setDetail(null)} label={detail ?? ""} closeLabel={t.close} reducedMotion={reducedMotion} className="border-t border-white/12 bg-[#15151d] text-white">
                {item && (
                    <ItemDetail
                        t={t}
                        item={item}
                        movements={store.movements.filter(({ code }) => code === item.code)}
                        onRegister={(kind) => openRegister({ kind, code: item.code })}
                    />
                )}
            </Sheet>

            {scan && (
                <Scanner
                    t={t}
                    code={scan.code}
                    active={active}
                    onClose={() => setScan(null)}
                    onRead={(code) => {
                        setScan(null);
                        scan.onRead(code);
                        notify(`${t.found}: ${code}`);
                    }}
                />
            )}
        </div>
    );
};

interface InventoryProps {
    t: AdipackStrings;
    lang: string;
    items: Item[];
    movements: Movement[];
    requestScan: RequestScan;
    onOpen: (code: string) => void;
}

const Inventory = ({ t, lang, items, movements, requestScan, onOpen }: InventoryProps) => {
    const [query, setQuery] = useState("");
    const [onlyMissing, setOnlyMissing] = useState(false);
    const needle = query.trim().toLowerCase();
    const list = items.filter((item) => {
        const description = describe(item, t);
        return (!onlyMissing || !description) && `${item.code} ${description}`.toLowerCase().includes(needle);
    });
    const total = items.reduce((sum, item) => sum + item.quantity, 0);

    return (
        <Screen
            title={t.tabs[0]}
            subtitle={t.inventorySub(items.length, total.toLocaleString(lang === "es" ? "es-CO" : "en-US"))}
            header={
                <>
                    <SearchField value={query} onChange={setQuery} label={t.searchItems} scanLabel={t.scan} onScan={() => requestScan(setQuery)} />
                    <div className="mt-[12px] flex items-center justify-between">
                        <button
                            type="button"
                            aria-pressed={onlyMissing}
                            onClick={() => setOnlyMissing(!onlyMissing)}
                            className={`flex h-[33px] items-center gap-[7px] rounded-full border px-[14px] text-[12.5px] font-medium transition-colors ${onlyMissing ? "border-[#5b86ff] bg-[#5b86ff]" : "border-white/14 bg-[#0c0c14]/70"}`}
                        >
                            <FileQuestion className="size-[14px]" aria-hidden="true" />
                            {t.noDescription}
                        </button>
                        <span className="text-[12.5px] text-[#9a9aa8]" aria-live="polite">{t.results(list.length)}</span>
                    </div>
                </>
            }
        >
            <ul className="space-y-[12px]">
                {list.map((item) => {
                    const last = movements.find(({ code, cancelled }) => code === item.code && !cancelled);
                    return (
                        <li key={item.code}>
                            <button type="button" onClick={() => onOpen(item.code)} className="block w-full text-left transition-[scale] duration-150 active:scale-[.98]">
                                <Card className="flex min-h-[112px] flex-col justify-between p-[16px]">
                                    <span className="flex justify-between gap-3">
                                        <span className="pt-[1px]">
                                            <Code>{item.code}</Code>
                                            <span className="block pt-[2px] text-[12.5px] leading-[16px] text-[#9a9aa8]">{describe(item, t) || t.noDescription}</span>
                                        </span>
                                        <Quantity t={t} value={item.quantity} />
                                    </span>
                                    <span className="mt-[9px] flex items-center justify-between">
                                        {last ? <KindTag t={t} movement={last} /> : <span />}
                                        {last && <span className="text-[12px] text-[#9a9aa8]">{ago(last.age, t)} · {last.user}</span>}
                                    </span>
                                </Card>
                            </button>
                        </li>
                    );
                })}
                {!list.length && <Empty t={t} />}
            </ul>
        </Screen>
    );
};

const Quantity = ({ t, value }: { t: AdipackStrings; value: number }) => (
    <span className="flex h-[50px] w-[65px] shrink-0 flex-col items-center justify-center rounded-[13px] bg-[#1e2540] text-[17px] font-semibold leading-[20px] tabular-nums text-[#6890ff]">
        {value}
        <span className="text-[11px] font-normal leading-[14px] text-[#a5a5b2]">{t.units}</span>
    </span>
);

const KindTag = ({ t, movement }: { t: AdipackStrings; movement: Movement }) =>
    movement.delta < 0 ? <Tag kind="out">{t.out}</Tag> : <Tag kind="in">{t.in}</Tag>;

const Empty = ({ t }: { t: AdipackStrings }) => <li className="pt-16 text-center text-[14px] text-[#9a9aa8]">{t.empty}</li>;

const Delta = ({ value }: { value: number }) => (
    <span className={`text-[16px] font-semibold tabular-nums ${value < 0 ? "text-[#ff7a7a]" : "text-[#4fdc8b]"}`}>{value < 0 ? "−" : "+"}{Math.abs(value)}</span>
);

interface MovementsProps {
    t: AdipackStrings;
    items: Item[];
    movements: Movement[];
    requestScan: RequestScan;
    onOpen: (code: string) => void;
    onCancel: (movement: Movement) => void;
}

const Movements = ({ t, items, movements, requestScan, onOpen, onCancel }: MovementsProps) => {
    const [query, setQuery] = useState("");
    const list = movements.filter(({ code }) => code.toLowerCase().includes(query.trim().toLowerCase()));

    return (
        <Screen
            title={t.tabs[1]}
            subtitle={t.movementsSub(movements.length)}
            header={<SearchField value={query} onChange={setQuery} label={t.filterCode} scanLabel={t.scan} onScan={() => requestScan(setQuery)} />}
        >
            <ul className="space-y-[12px]">
                {list.map((movement) => {
                    const out = movement.delta < 0;
                    const Icon = out ? ArrowUpRight : ArrowDownLeft;
                    const stock = items.find(({ code }) => code === movement.code)?.quantity ?? 0;
                    const blocked = stock - movement.delta < 0;
                    return (
                        <li key={movement.id} className={`transition-opacity ${movement.cancelled ? "opacity-55" : ""}`}>
                            <Card className="p-[16px]">
                                <div className="flex items-center gap-[12px]">
                                    <span className={`flex size-[38px] items-center justify-center rounded-[12px] ${out ? "bg-[#3b1d25] text-[#ff7a7a]" : "bg-[#143326] text-[#4fdc8b]"}`}>
                                        <Icon className="size-[17px]" aria-hidden="true" />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <button type="button" onClick={() => onOpen(movement.code)} className="block underline decoration-white/50 underline-offset-2">
                                            <Code>{movement.code}</Code>
                                        </button>
                                        <p className="truncate text-[12px] text-[#9a9aa8]">{ago(movement.age, t)} · {movement.user}</p>
                                    </div>
                                    <span className={movement.cancelled ? "line-through" : ""}><Delta value={movement.delta} /></span>
                                </div>
                                <div className="mt-[11px] flex gap-[6px]">
                                    <KindTag t={t} movement={movement} />
                                    {movement.kind === "adjust" && <Tag kind="adjust"><SlidersHorizontal className="mr-1 size-[11px]" aria-hidden="true" />{t.adjust}</Tag>}
                                    <Tag kind="neutral">{movement.before} → {movement.before + movement.delta}</Tag>
                                </div>
                                {movement.cancelled ? (
                                    <p className="mt-[12px] text-[13px] font-medium text-[#9a9aa8]">{t.cancelled}</p>
                                ) : (
                                    <button
                                        type="button"
                                        disabled={blocked}
                                        onClick={() => onCancel(movement)}
                                        className="mt-[12px] flex h-[36px] items-center gap-[9px] rounded-[12px] border border-white/14 bg-[#0c0c14] px-[14px] text-[13.5px] font-medium transition-[scale] active:scale-[.97] disabled:opacity-45"
                                    >
                                        <Undo2 className="size-[14px]" aria-hidden="true" />
                                        {blocked ? t.cancelBlocked : t.cancel}
                                    </button>
                                )}
                            </Card>
                        </li>
                    );
                })}
                {!list.length && <Empty t={t} />}
            </ul>
        </Screen>
    );
};

const Employees = ({ t, movements }: { t: AdipackStrings; movements: Movement[] }) => {
    const [employee, setEmployee] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const issued = movements.filter((movement) => movement.employee && !movement.cancelled);
    const list = issued.filter(
        (movement) => (!employee || movement.employee === employee) && movement.code.toLowerCase().includes(query.trim().toLowerCase())
    );

    return (
        <Screen
            title={t.employeesTitle}
            subtitle={t.employeesSub(list.length)}
            header={
                <>
                    <div role="group" aria-label={t.tabs[3]} className="-mx-[17px] mt-[12px] flex gap-[8px] overflow-x-auto px-[17px] [scrollbar-width:none]">
                        {[null, ...EMPLOYEES].map((name) => (
                            <button
                                key={name ?? "all"}
                                type="button"
                                aria-pressed={employee === name}
                                onClick={() => setEmployee(name)}
                                className={`flex h-[37px] shrink-0 items-center gap-[7px] rounded-full border px-[14px] text-[13px] font-medium transition-colors ${employee === name ? "border-[#5b86ff] bg-[#5b86ff]" : "border-white/14 bg-[#0c0c14]/70"}`}
                            >
                                {name && <User className="size-[14px]" aria-hidden="true" />}
                                {name ?? t.all}
                            </button>
                        ))}
                    </div>
                    <SearchField value={query} onChange={setQuery} label={t.inventoryCode} />
                </>
            }
        >
            <ul className="space-y-[12px]">
                {list.map((movement) => (
                    <li key={movement.id}>
                        <Card className="p-[16px]">
                            <div className="flex items-center gap-[12px]">
                                <span className="flex size-[38px] items-center justify-center rounded-full bg-[#1e2540] text-[13px] font-medium text-[#6890ff]" aria-hidden="true">
                                    {movement.employee?.slice(0, 2).toUpperCase()}
                                </span>
                                <p className="flex-1 text-[14.5px] font-medium uppercase">
                                    {movement.employee}
                                    <span className="block text-[12px] font-normal normal-case text-[#9a9aa8]">{ago(movement.age, t)}</span>
                                </p>
                                <Delta value={movement.delta} />
                            </div>
                            <div className="mt-[8px] flex items-center justify-between">
                                <Code>{movement.code}</Code>
                                <span className="flex items-center gap-[6px] text-[12.5px] text-[#9a9aa8]"><Cog className="size-[14px]" aria-hidden="true" />{movement.machine}</span>
                            </div>
                        </Card>
                    </li>
                ))}
                {!list.length && <Empty t={t} />}
            </ul>
        </Screen>
    );
};

interface ItemDetailProps {
    t: AdipackStrings;
    item: Item;
    movements: Movement[];
    onRegister: (kind: "in" | "out" | "adjust") => void;
}

const ItemDetail = ({ t, item, movements, onRegister }: ItemDetailProps) => (
    <>
        <div className="flex items-start justify-between">
            <div>
                <Code className="!text-[20px]">{item.code}</Code>
                <p className="pt-1 text-[13px] text-[#9a9aa8]">{describe(item, t) || t.noDescription}</p>
            </div>
            <Quantity t={t} value={item.quantity} />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
            {(["in", "out", "adjust"] as const).map((kind) => (
                <button key={kind} type="button" onClick={() => onRegister(kind)} className="h-[44px] rounded-[14px] border border-white/12 bg-white/5 text-[13px] font-medium transition-[scale] active:scale-[.97]">
                    {t[kind]}
                </button>
            ))}
        </div>
        <p className="mb-1 mt-5 text-[12px] font-medium text-[#9a9aa8]">{t.history}</p>
        <ul className="divide-y divide-white/8">
            {movements.slice(0, 4).map((movement) => (
                <li key={movement.id} className={`flex h-[46px] items-center justify-between text-[13px] ${movement.cancelled ? "line-through opacity-50" : ""}`}>
                    <span>{movement.kind === "adjust" ? t.adjust : t[movement.kind]} <span className="text-[#9a9aa8]">· {ago(movement.age, t)}</span></span>
                    <Delta value={movement.delta} />
                </li>
            ))}
        </ul>
    </>
);

export default AdipackApp;
