import { ChevronRight, ClipboardList, FileSearch, FileSpreadsheet, PencilLine, QrCode, RotateCcw, ShieldCheck, SlidersHorizontal, UsersRound, type LucideIcon } from "lucide-react";
import { useState } from "react";

import Sheet from "../ui/Sheet";
import Switch from "../ui/Switch";
import { Card, Code, Primary, Screen } from "./parts";
import { ago, describe, IMPORT_ROWS, USERS, type Dispatch, type Store } from "./store";
import type { AdipackStrings } from "./strings";

interface MoreScreenProps {
    t: AdipackStrings;
    store: Store;
    dispatch: Dispatch;
    notify: (text: string) => void;
    reducedMotion: boolean;
    onAdjust: () => void;
}

type Panel = "codes" | "import" | "fill" | "audit" | "edit" | "users";

const MENU: { panel: Panel | "adjust"; Icon: LucideIcon }[] = [
    { panel: "codes", Icon: QrCode },
    { panel: "adjust", Icon: SlidersHorizontal },
    { panel: "import", Icon: FileSpreadsheet },
    { panel: "fill", Icon: FileSearch },
    { panel: "audit", Icon: ClipboardList },
    { panel: "edit", Icon: PencilLine },
];

const FIELD = "h-[48px] w-full rounded-[14px] border border-white/12 bg-[#0c0c14] px-4 text-[16px] text-white outline-none focus:border-[#5b86ff]";

const MoreScreen = ({ t, store, dispatch, notify, reducedMotion, onAdjust }: MoreScreenProps) => {
    const [open, setOpen] = useState(false);
    // Outlives `open`, so the sheet keeps its content while it slides away.
    const [panel, setPanel] = useState<Panel>("codes");
    const [enabled, setEnabled] = useState([true, true, false]);

    const show = (next: Panel) => {
        setPanel(next);
        setOpen(true);
    };
    const finish = (message: string) => {
        setOpen(false);
        notify(message);
    };
    const title = panel === "users" ? t.users[0] : t.menu[MENU.findIndex((entry) => entry.panel === panel)][0];

    return (
        <>
            <Screen title={t.tabs[4]} subtitle={t.moreSub}>
                <Card className="flex h-[82px] items-center gap-[13px] px-[16px]">
                    <span className="flex size-[49px] items-center justify-center rounded-full bg-[#5b86ff] text-[16px] font-semibold" aria-hidden="true">DE</span>
                    <p className="text-[15.5px] font-medium">
                        {USERS[0]}
                        <span className="mt-[4px] flex h-[22px] items-center gap-[5px] rounded-full bg-[#222450] px-[9px] text-[12px] text-[#8f7bff]">
                            <ShieldCheck className="size-[12px]" aria-hidden="true" />
                            {t.admin}
                        </span>
                    </p>
                </Card>

                <SectionTitle>{t.control}</SectionTitle>
                <Card className="overflow-hidden">
                    {MENU.map(({ panel: target, Icon }, index) => (
                        <MenuRow key={target} Icon={Icon} text={t.menu[index]} divided={index > 0} onClick={() => (target === "adjust" ? onAdjust() : show(target))} />
                    ))}
                </Card>

                <SectionTitle>{t.administration}</SectionTitle>
                <Card><MenuRow Icon={UsersRound} text={t.users} onClick={() => show("users")} /></Card>

                <SectionTitle>{t.demo}</SectionTitle>
                <Card>
                    <MenuRow
                        Icon={RotateCcw}
                        text={t.reset}
                        onClick={() => {
                            dispatch({ type: "reset" });
                            notify(t.resetToast);
                        }}
                    />
                </Card>
            </Screen>

            <Sheet open={open} onClose={() => setOpen(false)} label={title} closeLabel={t.close} reducedMotion={reducedMotion} className="border-t border-white/12 bg-[#15151d] text-white">
                <p className="mb-4 text-[20px] font-semibold">{title}</p>
                {panel === "codes" && (
                    <NewCode
                        t={t}
                        store={store}
                        onCreate={(code) => {
                            dispatch({ type: "create", code });
                            finish(t.created(code));
                        }}
                    />
                )}
                {panel === "import" && (
                    <>
                        <p className="flex items-center gap-2 text-[13px] text-[#9a9aa8]"><FileSpreadsheet className="size-4 text-[#4fdc8b]" aria-hidden="true" />{t.importFile}</p>
                        <ul className="my-3 divide-y divide-white/8">
                            {IMPORT_ROWS.map(([code, quantity]) => (
                                <li key={code} className="flex h-[44px] items-center justify-between"><Code>{code}</Code><span className="font-semibold tabular-nums text-[#4fdc8b]">+{quantity}</span></li>
                            ))}
                        </ul>
                        <Primary
                            onClick={() => {
                                dispatch({ type: "register", entries: IMPORT_ROWS.map(([code, delta]) => ({ code, kind: "in", delta })) });
                                finish(t.imported);
                            }}
                        >
                            {t.importButton}
                        </Primary>
                    </>
                )}
                {panel === "fill" && (
                    <FillDescriptions
                        t={t}
                        store={store}
                        onFill={() => {
                            dispatch({ type: "fill" });
                            finish(t.filled);
                        }}
                    />
                )}
                {panel === "audit" && (
                    <ul className="divide-y divide-white/8">
                        {store.movements.slice(0, 8).map((movement) => (
                            <li key={movement.id} className="flex h-[52px] items-center justify-between text-[13px]">
                                <span>{movement.user}<span className="block text-[12px] text-[#9a9aa8]">{movement.cancelled ? t.cancelled : t[movement.kind]} · {movement.code}</span></span>
                                <span className="text-[12px] text-[#9a9aa8]">{ago(movement.age, t)}</span>
                            </li>
                        ))}
                    </ul>
                )}
                {panel === "edit" && (
                    <EditItem
                        t={t}
                        store={store}
                        onSave={(code, text) => {
                            dispatch({ type: "describe", code, text });
                            finish(t.saved);
                        }}
                    />
                )}
                {panel === "users" && (
                    <ul className="divide-y divide-white/8">
                        {USERS.map((user, index) => (
                            <li key={user} className="flex h-[62px] items-center justify-between text-[14.5px]">
                                <span>{user}<span className="block text-[12px] text-[#9a9aa8]">{user}@example.com</span></span>
                                <Switch label={`${t.active}: ${user}`} color="#5b86ff" checked={enabled[index]} onChange={(value) => setEnabled(enabled.map((flag, i) => (i === index ? value : flag)))} />
                            </li>
                        ))}
                    </ul>
                )}
            </Sheet>
        </>
    );
};

const SectionTitle = ({ children }: { children: string }) => <p className="mb-[9px] mt-[18px] pl-[4px] text-[12px] font-medium tracking-[.05em] text-[#9a9aa8]">{children}</p>;

const MenuRow = ({ Icon, text, divided, onClick }: { Icon: LucideIcon; text: string[]; divided?: boolean; onClick: () => void }) => (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-[13px] pl-[16px] text-left transition-colors hover:bg-white/[.03]">
        <span className="flex size-[36px] shrink-0 items-center justify-center rounded-[11px] bg-[#1e2540] text-[#6890ff]"><Icon className="size-[17px]" aria-hidden="true" /></span>
        <span className={`flex h-[65px] flex-1 items-center justify-between pr-[18px] ${divided ? "border-t border-white/8" : ""}`}>
            <span className="text-[15px] font-medium">{text[0]}<span className="block text-[12px] font-normal text-[#9a9aa8]">{text[1]}</span></span>
            <ChevronRight className="size-[17px] text-[#a5a5b2]" aria-hidden="true" />
        </span>
    </button>
);

const NewCode = ({ t, store, onCreate }: { t: AdipackStrings; store: Store; onCreate: (code: string) => void }) => {
    const [code, setCode] = useState("");
    const exists = store.items.some((item) => item.code === code);

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                if (code && !exists) onCreate(code);
            }}
        >
            <label className="block text-[13px] text-[#9a9aa8]">
                {t.newCode}
                <input value={code} placeholder="ABC-1234" onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 10))} className={`${FIELD} mt-1.5 font-mono placeholder:text-white/25`} />
            </label>
            <p className="mb-2 mt-1.5 h-5 text-[12.5px] text-[#ff7a7a]" role="alert">{exists && t.codeExists}</p>
            <Primary disabled={code.length < 3 || exists}>{t.create}</Primary>
        </form>
    );
};

const FillDescriptions = ({ t, store, onFill }: { t: AdipackStrings; store: Store; onFill: () => void }) => {
    const missing = store.items.filter((item) => !describe(item, t));
    if (!missing.length) return <p className="pb-4 text-[14px] text-[#9a9aa8]">{t.allFilled}</p>;

    return (
        <>
            <p className="text-[14px] text-[#9a9aa8]">{t.missing(missing.length)}</p>
            <ul className="my-3 divide-y divide-white/8">
                {missing.map((item) => <li key={item.code} className="flex h-[44px] items-center"><Code>{item.code}</Code></li>)}
            </ul>
            <Primary onClick={onFill}>{t.fill}</Primary>
        </>
    );
};

const EditItem = ({ t, store, onSave }: { t: AdipackStrings; store: Store; onSave: (code: string, text: string) => void }) => {
    const [code, setCode] = useState(store.items[0].code);
    const [text, setText] = useState(describe(store.items[0], t));

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                if (text.trim()) onSave(code, text.trim());
            }}
        >
            <div role="group" aria-label={t.tabs[0]} className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
                {store.items.map((item) => (
                    <button
                        key={item.code}
                        type="button"
                        aria-pressed={code === item.code}
                        onClick={() => {
                            setCode(item.code);
                            setText(describe(item, t));
                        }}
                        className={`h-[36px] shrink-0 rounded-full border px-3 font-mono text-[12.5px] transition-colors ${code === item.code ? "border-[#5b86ff] bg-[#5b86ff]" : "border-white/14"}`}
                    >
                        {item.code}
                    </button>
                ))}
            </div>
            <label className="my-4 block text-[13px] text-[#9a9aa8]">
                {t.description}
                <input value={text} maxLength={40} onChange={(event) => setText(event.target.value)} className={`${FIELD} mt-1.5`} />
            </label>
            <Primary disabled={!text.trim()}>{t.save}</Primary>
        </form>
    );
};

export default MoreScreen;
