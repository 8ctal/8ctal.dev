import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, LoaderCircle, Mail, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { ASSETS, ME } from "./data";
import Keyboard from "./Keyboard";
import type { Strings } from "./strings";

interface LoginProps {
    t: Strings;
    active: boolean;
    reducedMotion: boolean;
    /** Signed in: the app shows its splash and then the map. */
    onEnter: () => void;
}

const GoogleMark = () => (
    <svg viewBox="0 0 48 48" width="24" height="24" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
        <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z" />
        <path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z" />
        <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z" />
    </svg>
);

/** Login: floating island, onboarding sheet, and the email + code steps. */
const Login = ({ t, active, reducedMotion, onEnter }: LoginProps) => {
    const [step, setStep] = useState<"home" | "email" | "code">("home");
    const [mail, setMail] = useState(ME.email);
    const [bad, setBad] = useState(false);
    const [code, setCode] = useState("");
    const [busy, setBusy] = useState(false);
    const [wait, setWait] = useState(60);
    const [keys, setKeys] = useState(true);
    const mailInput = useRef<HTMLInputElement>(null);
    const codeInput = useRef<HTMLInputElement>(null);

    // preventScroll: a plain focus() would scroll the site to the phone.
    useEffect(() => {
        const field = step === "email" ? mailInput.current : step === "code" ? codeInput.current : null;
        field?.focus({ preventScroll: true });
    }, [step]);

    useEffect(() => {
        if (step !== "code" || !active || wait === 0) return;
        const id = setTimeout(() => setWait(wait - 1), 1000);
        return () => clearTimeout(id);
    }, [step, active, wait]);

    // Any six digits get in. The short wait is the "verifying" spinner.
    useEffect(() => {
        if (!busy || !active) return;
        const id = setTimeout(onEnter, reducedMotion ? 0 : 850);
        return () => clearTimeout(id);
    }, [busy, active, reducedMotion, onEnter]);

    const typeCode = (next: string) => {
        if (busy) return;
        const clean = next.replace(/\D/g, "").slice(0, 6);
        setCode(clean);
        if (clean.length === 6) setBusy(true);
    };
    const sendCode = (e?: FormEvent) => {
        e?.preventDefault();
        if (!/^\S+@\S+\.\S+$/.test(mail)) {
            setBad(true);
            return;
        }
        setCode("");
        setWait(60);
        setKeys(true);
        setStep("code");
    };
    const open = (next: "home" | "email") => {
        setBusy(false);
        setBad(false);
        setKeys(true);
        setStep(next);
    };

    const spring = reducedMotion ? { duration: 0 } : { type: "spring" as const, stiffness: 320, damping: 34 };
    const sheet = (title: string, body: ReactNode, keyboard: ReactNode) => (
        <motion.div
            key={title}
            className="pch-login-sheet"
            role="dialog"
            aria-label={title}
            initial={{ y: 800 }}
            animate={{ y: 0 }}
            exit={{ y: 800 }}
            transition={spring}
            onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                e.stopPropagation(); // closes this sheet, not the dialog holding the phone
                open("home");
            }}
        >
            <span className="pch-grip" />
            <header>
                <button type="button" className="pch-round" aria-label={t.close} onClick={() => open("home")}><X size={22} /></button>
                <strong>{title}</strong>
            </header>
            {body}
            <AnimatePresence initial={false}>
                {keys && !busy && (
                    <motion.div className="pch-kb-slot" initial={{ y: 320 }} animate={{ y: 0 }} exit={{ y: 320 }} transition={spring}>
                        {keyboard}
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );

    return (
        <div className="pch-login">
            <div className="pch-sky" aria-hidden="true">
                <img src={`${ASSETS}cloudL.webp`} alt="" className="pch-cloud-l" draggable={false} />
                <img src={`${ASSETS}cloudR.webp`} alt="" className="pch-cloud-r" draggable={false} />
                <div className="pch-island">
                    <img src={`${ASSETS}island.webp`} alt="" draggable={false} />
                    <img src={`${ASSETS}pinL.webp`} alt="" className="pch-pin-l" draggable={false} />
                    <img src={`${ASSETS}pinR.webp`} alt="" className="pch-pin-r" draggable={false} />
                </div>
            </div>

            <div className="pch-welcome" inert={step !== "home"}>
                {/* The recording never leaves the first of the three slides */}
                <div className="pch-dots" aria-hidden="true"><i /><i /><i /></div>
                <div className="pch-brand">
                    <img src={`${ASSETS}icon.webp`} alt="" width="45" height="45" draggable={false} />
                    <img src={`${ASSETS}wordmark.webp`} alt="Parchuis" width="172" height="50" draggable={false} />
                </div>
                <p className="pch-h1">{t.title}</p>
                <p className="pch-lead">{t.subtitle}</p>
                <button type="button" className="pch-btn pch-btn-line" data-tour-tap onClick={onEnter}><GoogleMark />{t.google}</button>
                <button type="button" className="pch-btn pch-btn-soft" onClick={() => open("email")}><Mail size={22} />{t.email}</button>
                <p className="pch-terms">{t.terms}</p>
            </div>

            <AnimatePresence>
                {step !== "home" && (
                    <motion.div key="veil" className="pch-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 0.25 }} />
                )}
                        {step === "email" && sheet(t.emailBar, (
                            <form className="pch-pad" onSubmit={sendCode} noValidate>
                                <p className="pch-h1">{t.emailTitle}</p>
                                <p className="pch-lead">{t.emailText}</p>
                                <label className="pch-label" htmlFor="pch-mail">{t.emailLabel}</label>
                                <div className="pch-field" data-bad={bad}>
                                    <Mail size={22} aria-hidden="true" />
                                    <input
                                        id="pch-mail" ref={mailInput} type="text" inputMode="none" autoComplete="off" spellCheck={false}
                                        value={mail} aria-invalid={bad} aria-describedby="pch-mail-hint"
                                        onFocus={() => setKeys(true)}
                                        onChange={(e) => { setMail(e.target.value); setBad(false); }}
                                    />
                                </div>
                                <p id="pch-mail-hint" className="pch-hint" data-bad={bad} role={bad ? "alert" : undefined}>{bad ? t.emailBad : t.emailHint}</p>
                                <button type="submit" className="pch-btn pch-btn-white">{t.sendCode}<ArrowRight size={22} /></button>
                            </form>
                        ), (
                            <Keyboard layout="text" onKey={(c) => { setMail(mail + c); setBad(false); }} onDelete={() => setMail(mail.slice(0, -1))} onEnter={() => sendCode()} onHide={() => setKeys(false)} />
                        ))}
                        {step === "code" && sheet(t.codeBar, (
                            <div className="pch-pad">
                                <p className="pch-h1">{t.codeTitle}</p>
                                <p className="pch-lead">{t.codeText(mail)}</p>
                                {/* One real input over six drawn boxes: paste, delete and
                                    screen readers all work as in any text field. */}
                                <div className="pch-code">
                                    {Array.from({ length: 6 }, (_, i) => (
                                        <span key={i} data-current={i === code.length && !busy} aria-hidden="true">{code[i]}</span>
                                    ))}
                                    <input
                                        ref={codeInput} type="text" inputMode="none" autoComplete="off" aria-label={t.codeLabel}
                                        value={code} disabled={busy} onFocus={() => setKeys(true)} onChange={(e) => typeCode(e.target.value)}
                                    />
                                </div>
                                <button type="button" className="pch-link" disabled={busy} onClick={() => typeCode("482615")}>{t.fill}</button>
                                {wait > 0
                                    ? <p className="pch-hint pch-resend">{t.resendIn(`${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, "0")}`)}</p>
                                    : <button type="button" className="pch-link pch-resend" onClick={() => setWait(60)}>{t.resend}</button>}
                                <button type="button" className="pch-btn pch-btn-white" disabled={code.length < 6 || busy} aria-label={busy ? t.loading : undefined} onClick={() => setBusy(true)}>
                                    {busy ? <LoaderCircle size={22} className="pch-spin" /> : <>{t.verify}<ArrowRight size={22} /></>}
                                </button>
                            </div>
                        ), (
                            <Keyboard layout="digits" onKey={(c) => typeCode(code + c)} onDelete={() => setCode(code.slice(0, -1))} onEnter={() => code.length === 6 && setBusy(true)} onHide={() => setKeys(false)} />
                        ))}
            </AnimatePresence>
        </div>
    );
};

export default Login;
