import { ArrowDown, ArrowLeftRight, ArrowUp, ArrowUpRight, ChartNoAxesColumn, Check, ChevronDown, ChevronRight, Eye, EyeOff, House, Search, User, Wallet } from "lucide-react";
import { useState } from "react";

import type { AppPreviewProps } from "../types";
import Sheet from "../ui/Sheet";
import Switch from "../ui/Switch";
import { useTween } from "../ui/useTween";
import { Card, DirectionIcon, FlowChart, MovementRow, type Movement } from "./parts";
import { strings, type WalletStrings } from "./strings";
import { GREEN, INDIGO, INK, money, MUTED, RED, signed } from "./theme";

const INCOME = [
    [1160, 1180, 1510, 1340, 1110, 1510, 1630],
    [5200, 6100, 5650, 6900],
    [9800, 11200, 10400, 12600, 11900, 13800],
    [21000, 23500, 22100, 26800, 24300, 27900, 29400],
];
const EXPENSES = [
    [520, 780, 625, 845, 700, 1080, 910],
    [3100, 3900, 3300, 4200],
    [6900, 7400, 6800, 8900, 7600, 8300],
    [15800, 16900, 15200, 21500, 16400, 17800, 18300],
];
const AMOUNTS = [-4.5, 20, -56.3, 150, -8.75, -23.4, 35];
const CONTACTS = ["Laura", "Mateo", "Sofía", "Andrés"];
const CONTACT_COLORS = ["#8a7bf5", "#35b7c9", "#f08a6b", "#5a8df0"];
const QUICK = [10, 25, 50, 100];
const OPENING_BALANCE = 1234.56;

type Flow = "send" | "receive";
/** Movements the visitor adds. Stored without text so they follow the
 * language toggle like everything else. */
interface AddedMovement {
    id: string;
    contact: string;
    flow: Flow;
    amount: number;
}

const WalletApp = ({ active, lang, reducedMotion }: AppPreviewProps) => {
    const t = strings[lang];
    const instant = reducedMotion || !active;
    const [tab, setTab] = useState(0);
    const [added, setAdded] = useState<AddedMovement[]>([]);
    const [range, setRange] = useState(0);
    const [hidden, setHidden] = useState(false);
    const [flow, setFlow] = useState<Flow | null>(null);
    const [detail, setDetail] = useState<Movement | null>(null);

    const balance = OPENING_BALANCE + added.reduce((sum, item) => sum + item.amount, 0);
    const shownBalance = useTween(balance, instant);

    const movements: Movement[] = [
        ...added.map((item) => ({
            id: item.id,
            name: item.contact,
            category: t.transfer,
            date: t.now,
            amount: item.amount,
        })),
        ...t.movements.map(([name, category, date], index) => ({ id: String(index), name, category, date, amount: AMOUNTS[index] })),
    ];
    // Today's column of the week view absorbs what the visitor moves.
    const income = INCOME.map((row) => [...row]);
    const expenses = EXPENSES.map((row) => [...row]);
    for (const item of added) (item.amount > 0 ? income : expenses)[0][6] += Math.abs(item.amount);

    const submit = (contact: string, kind: Flow, amount: number) =>
        setAdded((list) => [{ id: `new-${list.length}`, contact, flow: kind, amount: kind === "send" ? -amount : amount }, ...list]);

    const chart = <ChartCard {...{ t, range, setRange, instant }} income={income[range]} expenses={expenses[range]} />;

    return (
        <div
            className="relative h-full w-full overflow-hidden"
            style={{ color: INK, background: "radial-gradient(420px 300px at 100% 20%, #e9ecff, transparent 70%), radial-gradient(420px 340px at 0% 70%, #eaf1ff, transparent 70%), #f7f9ff" }}
        >
            {tab === 0 && (
                <>
                    <header className="absolute inset-x-[17px] top-[56px] flex h-[34px] items-center">
                        <span className="flex size-[35px] items-center justify-center rounded-[10px] border border-white bg-[linear-gradient(160deg,#fff,#e6e9ff)] shadow-[0_4px_12px_rgba(80,95,190,.18)]">
                            <Wallet className="size-[19px]" style={{ color: INDIGO }} aria-hidden="true" />
                        </span>
                        <span className="ml-[10px] flex-1 text-[15.5px] font-semibold">Wallet App</span>
                        <button type="button" onClick={() => setTab(3)} className="flex items-center gap-[8px] text-[11.5px] font-medium">
                            <span className="flex size-[29px] items-center justify-center rounded-full bg-[#e6e9f6]" style={{ color: MUTED }}>
                                <User className="size-[15px]" aria-hidden="true" />
                            </span>
                            Alex R.
                            <ChevronDown className="size-[13px]" aria-hidden="true" />
                        </button>
                    </header>

                    <Card className="absolute left-[17px] top-[101px] h-[120px] w-[356px] overflow-hidden">
                        <svg viewBox="0 0 356 123" className="absolute inset-0" aria-hidden="true">
                            <path d="M208 0c14 24 50 14 52 40 3 34 60 20 96-18V0Z" fill="#dfe3ff" fillOpacity=".75" />
                            <path d="M276 123c8-32 44-18 56-36 8-13 14-22 24-26v62Z" fill="#cfd8ff" fillOpacity=".8" />
                        </svg>
                        <p className="absolute left-[20px] top-[21px] text-[12px]" style={{ color: MUTED }}>{t.balance}</p>
                        <p className="absolute left-[20px] top-[40px] text-[28px] font-semibold tabular-nums tracking-[-.02em]" style={{ color: INDIGO }}>
                            {hidden ? "$••••••" : money(shownBalance)}
                        </p>
                        <p className="absolute left-[20px] top-[90px] flex items-center gap-[5px] text-[10.5px]" style={{ color: MUTED }}>
                            <ArrowUpRight className="size-[12px]" style={{ color: GREEN }} aria-hidden="true" />
                            <span className="font-medium" style={{ color: GREEN }}>+12.5%</span> {t.thisMonth}
                        </p>
                        <div className="absolute right-[12px] top-[47px] flex gap-[8px]">
                            {(["send", "receive"] as const).map((kind) => {
                                const Icon = kind === "send" ? ArrowUp : ArrowDown;
                                return (
                                    <button
                                        key={kind}
                                        type="button"
                                        onClick={() => setFlow(kind)}
                                        className="flex h-[33px] items-center gap-[7px] rounded-full border border-white bg-white/85 px-[12px] text-[10.5px] font-semibold shadow-[0_4px_12px_rgba(80,95,190,.18)] transition-[scale] duration-150 active:scale-95"
                                    >
                                        <Icon className="size-[13px]" style={{ color: INDIGO }} aria-hidden="true" />
                                        {t[kind]}
                                    </button>
                                );
                            })}
                        </div>
                    </Card>

                    <div className="absolute left-[17px] top-[232px] w-[356px]">{chart}</div>

                    <div className="absolute inset-x-[19px] top-[482px] flex items-center justify-between">
                        <p className="text-[14px] font-semibold">{t.recent}</p>
                        <button type="button" onClick={() => setTab(2)} className="flex items-center gap-[6px] text-[10.5px] font-medium" style={{ color: INDIGO }}>
                            {t.seeAll}
                            <ChevronRight className="size-[12px]" aria-hidden="true" />
                        </button>
                    </div>
                    <div className="absolute inset-x-[17px] top-[513px] space-y-[6px]">
                        {movements.slice(0, 4).map((item) => <MovementRow key={item.id} item={item} onOpen={setDetail} />)}
                    </div>
                </>
            )}

            {tab === 1 && <Charts t={t} chart={chart} income={income[range]} expenses={expenses[range]} />}
            {tab === 2 && <Transactions t={t} movements={movements} onOpen={setDetail} />}
            {tab === 3 && <Profile t={t} hidden={hidden} setHidden={setHidden} />}

            <nav aria-label="Wallet App" className="absolute left-[17px] top-[761px] z-10 flex h-[58px] w-[356px] items-center rounded-[20px] border border-white bg-[#f7f8ff] px-[8px] shadow-[0_8px_24px_rgba(80,95,190,.16)]">
                {[House, ChartNoAxesColumn, ArrowLeftRight, User].map((Icon, index) => (
                    <button
                        key={index}
                        type="button"
                        data-tour-tap
                        aria-current={tab === index ? "page" : undefined}
                        onClick={() => setTab(index)}
                        className="flex h-full flex-1 flex-col items-center justify-center gap-[4px] text-[9.5px] font-medium transition-colors duration-200"
                        style={{ color: tab === index ? INDIGO : MUTED }}
                    >
                        <Icon className="size-[18px]" fill={tab === index && index !== 2 ? "currentColor" : "none"} strokeWidth={1.9} aria-hidden="true" />
                        {t.tabs[index]}
                    </button>
                ))}
            </nav>

            <Sheet
                open={flow !== null}
                onClose={() => setFlow(null)}
                label={flow === "receive" ? t.receiveTitle : t.sendTitle}
                closeLabel={t.close}
                reducedMotion={reducedMotion}
                backdrop="rgba(20,26,80,.35)"
                className="bg-[#fafbff]"
            >
                <TransferForm t={t} flow={flow ?? "send"} balance={balance} onSubmit={submit} onClose={() => setFlow(null)} />
            </Sheet>

            <Sheet
                open={detail !== null}
                onClose={() => setDetail(null)}
                label={detail?.name ?? ""}
                closeLabel={t.close}
                reducedMotion={reducedMotion}
                backdrop="rgba(20,26,80,.35)"
                className="bg-[#fafbff]"
            >
                {detail && (
                    <Detail
                        t={t}
                        item={detail}
                        onRepeat={() => {
                            setDetail(null);
                            setFlow("send");
                        }}
                    />
                )}
            </Sheet>
        </div>
    );
};

interface ChartCardProps {
    t: WalletStrings;
    range: number;
    setRange: (range: number) => void;
    income: number[];
    expenses: number[];
    instant: boolean;
}

const ChartCard = ({ t, range, setRange, income, expenses, instant }: ChartCardProps) => (
    <Card className="h-[233px] px-[15px] pt-[14px]">
        <div className="flex items-start justify-between">
            <p className="text-[14px] font-semibold leading-[18px]">
                {t.chartTitle}
                <span className="block text-[10px] font-normal" style={{ color: MUTED }}>{t.rangeDates[range]}</span>
            </p>
            <div role="group" aria-label={t.chartTitle} className="flex h-[24px] rounded-full bg-[#eef0fb]">
                {t.ranges.map((label, index) => (
                    <button
                        key={label}
                        type="button"
                        aria-pressed={range === index}
                        aria-label={t.rangeNames[index]}
                        onClick={() => setRange(index)}
                        className="w-[29px] rounded-full text-[9.5px] font-semibold transition-colors duration-200"
                        style={range === index ? { background: "#d9dcff", color: INDIGO } : { color: MUTED }}
                    >
                        {label}
                    </button>
                ))}
            </div>
        </div>
        <div className="mt-[14px]">
            <FlowChart t={t} range={range} income={income} expenses={expenses} labels={t.labels[range]} instant={instant} />
        </div>
        <div className="mt-[13px] flex gap-[18px] pl-[5px] text-[9.5px]">
            {[[t.income, "#2ebd94"], [t.expenses, "#7a80f5"]].map(([name, color]) => (
                <span key={name} className="flex items-center gap-[7px]">
                    <span className="size-[8px] rounded-full" style={{ background: color }} />
                    {name}
                </span>
            ))}
        </div>
    </Card>
);

interface TransferFormProps {
    t: WalletStrings;
    flow: Flow;
    balance: number;
    onSubmit: (contact: string, flow: Flow, amount: number) => void;
    onClose: () => void;
}

const TransferForm = ({ t, flow, balance, onSubmit, onClose }: TransferFormProps) => {
    const [contact, setContact] = useState(CONTACTS[0]);
    const [text, setText] = useState("25");
    const [done, setDone] = useState(false);
    const amount = Math.round((Number(text.replace(",", ".")) || 0) * 100) / 100;
    const tooMuch = flow === "send" && amount > balance;

    if (done) {
        return (
            <div className="flex flex-col items-center py-6 text-center" role="status">
                <span className="flex size-[72px] items-center justify-center rounded-full bg-[#cdf0e4] transition-[scale] duration-300 starting:scale-50" style={{ color: GREEN }}>
                    <Check className="size-9" strokeWidth={2.5} aria-hidden="true" />
                </span>
                <p className="mt-4 text-[19px] font-semibold">{flow === "send" ? t.sent : t.received}</p>
                <p className="mt-1 text-[30px] font-semibold tabular-nums" style={{ color: flow === "send" ? RED : GREEN }}>{signed(flow === "send" ? -amount : amount)}</p>
                <p className="mt-1 text-[14px]" style={{ color: MUTED }}>{flow === "send" ? t.to : t.from} {contact}</p>
                <p className="mt-4 text-[13px]" style={{ color: MUTED }}>{t.newBalance}: <strong style={{ color: INK }}>{money(balance)}</strong></p>
                <SubmitButton onClick={onClose}>{t.done}</SubmitButton>
            </div>
        );
    }

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                if (amount <= 0 || tooMuch) return;
                onSubmit(contact, flow, amount);
                setDone(true);
            }}
        >
            <p className="text-[21px] font-semibold">{flow === "send" ? t.sendTitle : t.receiveTitle}</p>
            <p className="mb-2 mt-4 text-[13px]" style={{ color: MUTED }}>{flow === "send" ? t.to : t.from}</p>
            <div className="flex justify-between">
                {CONTACTS.map((name, index) => (
                    <button key={name} type="button" aria-pressed={contact === name} onClick={() => setContact(name)} className="flex w-[76px] flex-col items-center gap-1.5 text-[12px] font-medium">
                        <span
                            className="flex size-[52px] items-center justify-center rounded-full text-[19px] font-semibold text-white transition-shadow duration-200"
                            style={{ background: CONTACT_COLORS[index], boxShadow: contact === name ? `0 0 0 3px #fafbff, 0 0 0 6px ${INDIGO}` : "none" }}
                        >
                            {name[0]}
                        </span>
                        {name}
                    </button>
                ))}
            </div>
            <label className="mt-5 block text-[13px]" style={{ color: MUTED }}>
                {t.amount}
                <span className="mt-1.5 flex h-[62px] items-center rounded-[16px] border border-[#dfe3fa] bg-white px-4 text-[30px] font-semibold focus-within:border-[#4f55f0]" style={{ color: INK }}>
                    $
                    <input
                        value={text}
                        onChange={(event) => setText(event.target.value.replace(/[^\d.,]/g, "").slice(0, 7))}
                        inputMode="decimal"
                        className="w-full min-w-0 bg-transparent pl-1 text-[30px] font-semibold tabular-nums outline-none"
                    />
                </span>
            </label>
            <p className="mt-1.5 text-[12px]" style={{ color: tooMuch ? RED : MUTED }} aria-live="polite">{tooMuch ? t.tooMuch : t.available(money(balance))}</p>
            <div className="mt-3 flex gap-2">
                {QUICK.map((value) => (
                    <button key={value} type="button" aria-pressed={amount === value} onClick={() => setText(String(value))} className="h-[38px] flex-1 rounded-full text-[13px] font-semibold transition-colors" style={amount === value ? { background: "#d9dcff", color: INDIGO } : { background: "#eef0fb", color: MUTED }}>
                        ${value}
                    </button>
                ))}
            </div>
            <SubmitButton disabled={amount <= 0 || tooMuch}>{flow === "send" ? t.send : t.receive} {money(amount)}</SubmitButton>
        </form>
    );
};

const SubmitButton = ({ children, disabled, onClick }: { children: React.ReactNode; disabled?: boolean; onClick?: () => void }) => (
    <button
        type={onClick ? "button" : "submit"}
        onClick={onClick}
        disabled={disabled}
        className="mt-5 h-[52px] w-full rounded-[16px] bg-[linear-gradient(180deg,#666cf8,#474df0)] text-[16px] font-semibold text-white shadow-[0_8px_20px_rgba(79,85,240,.35)] transition-[scale,opacity] duration-150 active:scale-[.98] disabled:opacity-40"
    >
        {children}
    </button>
);

const Detail = ({ t, item, onRepeat }: { t: WalletStrings; item: Movement; onRepeat: () => void }) => (
    <div className="flex flex-col items-center">
        <DirectionIcon amount={item.amount} size={60} />
        <p className="mt-3 text-[17px] font-semibold">{item.name}</p>
        <p className="text-[32px] font-semibold tabular-nums" style={{ color: item.amount < 0 ? RED : GREEN }}>{signed(item.amount)}</p>
        <dl className="mt-4 w-full divide-y divide-[#e7eafa] rounded-[16px] border border-[#e7eafa] bg-white px-4 text-[14px]">
            {[
                [t.status, t.completed],
                [t.category, item.category],
                [t.date, item.date],
                [t.reference, `WA-${1040 + item.id.length * 37 + item.id.charCodeAt(item.id.length - 1)}`],
            ].map(([name, value]) => (
                <div key={name} className="flex h-[46px] items-center justify-between">
                    <dt style={{ color: MUTED }}>{name}</dt>
                    <dd className="font-medium">{value}</dd>
                </div>
            ))}
        </dl>
        {item.amount < 0 && <SubmitButton onClick={onRepeat}>{t.repeat}</SubmitButton>}
    </div>
);

const Title = ({ children }: { children: string }) => <p className="absolute left-[19px] top-[58px] text-[26px] font-semibold tracking-[-.02em]">{children}</p>;

const SHARES = [0.42, 0.28, 0.18, 0.12];
const SHARE_COLORS = ["#4f55f0", "#2ebd94", "#f3a04b", "#ef6b86"];

const Charts = ({ t, chart, income, expenses }: { t: WalletStrings; chart: React.ReactNode; income: number[]; expenses: number[] }) => {
    const [selected, setSelected] = useState(0);
    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
    const spent = sum(expenses);

    return (
        <>
            <Title>{t.tabs[1]}</Title>
            <div className="absolute left-[17px] top-[108px] w-[356px]">{chart}</div>
            <Card className="absolute left-[17px] top-[356px] flex h-[62px] w-[356px] items-center justify-between px-5 text-[13px]">
                <span style={{ color: MUTED }}>{t.net}</span>
                <span className="text-[20px] font-semibold tabular-nums" style={{ color: GREEN }}>{signed(sum(income) - spent)}</span>
            </Card>
            <Card className="absolute left-[17px] top-[433px] w-[356px] p-[18px]">
                <p className="text-[14px] font-semibold">{t.byCategory}</p>
                <div className="mt-3 flex items-center gap-5">
                    <div className="relative size-[124px] shrink-0">
                        <svg viewBox="0 0 124 124" className="-rotate-90" aria-hidden="true">
                            {SHARES.map((share, index) => {
                                const start = SHARES.slice(0, index).reduce((total, value) => total + value, 0);
                                return (
                                    <circle key={index} cx="62" cy="62" r="50" fill="none" pathLength="1" stroke={SHARE_COLORS[index]} strokeWidth={selected === index ? 18 : 12} strokeDasharray={`${share - 0.012} 1`} strokeDashoffset={-start} opacity={selected === index ? 1 : 0.55} className="transition-[stroke-width,opacity] duration-200" />
                                );
                            })}
                        </svg>
                        <p className="absolute inset-0 flex flex-col items-center justify-center text-[19px] font-semibold">{Math.round(SHARES[selected] * 100)}%</p>
                    </div>
                    <ul className="flex-1">
                        {t.categories.map((name, index) => (
                            <li key={name}>
                                <button type="button" aria-pressed={selected === index} onClick={() => setSelected(index)} className="flex h-[36px] w-full items-center gap-2 rounded-[10px] px-2 text-[12px] transition-colors" style={{ background: selected === index ? "#eef0fd" : "transparent" }}>
                                    <span className="size-[8px] rounded-full" style={{ background: SHARE_COLORS[index] }} />
                                    <span className="flex-1 text-left">{name}</span>
                                    <span className="font-semibold tabular-nums">${Math.round(spent * SHARES[index]).toLocaleString("en-US")}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            </Card>
        </>
    );
};

const Transactions = ({ t, movements, onOpen }: { t: WalletStrings; movements: Movement[]; onOpen: (item: Movement) => void }) => {
    const [filter, setFilter] = useState(0);
    const [query, setQuery] = useState("");
    const needle = query.trim().toLowerCase();
    const list = movements.filter(
        (item) => (filter === 0 || (filter === 1) === item.amount > 0) && `${item.name} ${item.category}`.toLowerCase().includes(needle)
    );

    return (
        <>
            <Title>{t.tabs[2]}</Title>
            <label className="absolute left-[17px] top-[106px] flex h-[46px] w-[356px] items-center gap-2 rounded-[16px] border border-white bg-white/90 px-4 shadow-[0_4px_14px_rgba(80,95,190,.1)]">
                <Search className="size-[17px]" style={{ color: MUTED }} aria-hidden="true" />
                <input type="search" aria-label={t.search} placeholder={t.search} value={query} onChange={(event) => setQuery(event.target.value)} className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[#8a91b0]" />
            </label>
            <div role="group" aria-label={t.tabs[2]} className="absolute left-[17px] top-[164px] flex gap-2">
                {t.filters.map((name, index) => (
                    <button key={name} type="button" aria-pressed={filter === index} onClick={() => setFilter(index)} className="h-[34px] rounded-full px-4 text-[13px] font-semibold transition-colors" style={filter === index ? { background: INDIGO, color: "#fff" } : { background: "#eceffc", color: MUTED }}>
                        {name}
                    </button>
                ))}
            </div>
            <div className="absolute inset-x-0 bottom-[86px] top-[210px] space-y-[7px] overflow-y-auto px-[17px] pb-4 [scrollbar-width:none]">
                {list.map((item) => <MovementRow key={item.id} item={item} onOpen={onOpen} />)}
                {!list.length && <p className="pt-16 text-center text-[14px]" style={{ color: MUTED }}>{t.noResults}</p>}
            </div>
        </>
    );
};

const Profile = ({ t, hidden, setHidden }: { t: WalletStrings; hidden: boolean; setHidden: (value: boolean) => void }) => {
    const [flags, setFlags] = useState([true, true]);
    const [limit, setLimit] = useState(1500);
    const Icon = hidden ? EyeOff : Eye;

    return (
        <>
            <Title>{t.tabs[3]}</Title>
            <Card className="absolute left-[17px] top-[110px] flex h-[96px] w-[356px] items-center gap-4 px-5">
                <span className="flex size-[58px] items-center justify-center rounded-full bg-[linear-gradient(140deg,#7f85ff,#474df0)] text-[22px] font-semibold text-white" aria-hidden="true">A</span>
                <p className="text-[18px] font-semibold">Alex R.<span className="block text-[13px] font-normal" style={{ color: MUTED }}>{t.account}</span></p>
            </Card>
            <Card className="absolute left-[17px] top-[222px] w-[356px] divide-y divide-[#e7eafa] px-5 text-[14px] font-medium">
                <div className="flex h-[58px] items-center gap-3">
                    <Icon className="size-[18px]" style={{ color: INDIGO }} aria-hidden="true" />
                    <span className="flex-1">{t.hideBalance}</span>
                    <Switch label={t.hideBalance} checked={hidden} onChange={setHidden} color={INDIGO} offColor="#d6daee" />
                </div>
                {[t.alerts, t.biometrics].map((name, index) => (
                    <div key={name} className="flex h-[58px] items-center">
                        <span className="flex-1">{name}</span>
                        <Switch label={name} checked={flags[index]} onChange={(value) => setFlags(flags.map((flag, i) => (i === index ? value : flag)))} color={INDIGO} offColor="#d6daee" />
                    </div>
                ))}
            </Card>
            <Card className="absolute left-[17px] top-[414px] w-[356px] p-5">
                <label className="block text-[14px] font-medium">
                    <span className="flex justify-between">{t.monthlyLimit}<span className="tabular-nums" style={{ color: INDIGO }}>${limit.toLocaleString("en-US")}</span></span>
                    <input type="range" min={500} max={5000} step={100} value={limit} onChange={(event) => setLimit(Number(event.target.value))} className="mt-4 block w-full" style={{ accentColor: INDIGO }} />
                </label>
            </Card>
        </>
    );
};

export default WalletApp;
