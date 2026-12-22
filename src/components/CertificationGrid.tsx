import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import { createPortal } from "react-dom";

import { useMotionPreference } from "../context/MotionPreference";

export type Certification = {
    title: string;
    issuer: string;
    imgPath: string;
    link: string;
    date: string;
    description?: string;
    credentialId?: string;
    skills?: string[];
};

export type CertificationGridLabels = {
    list: string;
    open: (title: string) => string;
    close: string;
    issued: string;
    credential: string;
    skills: string;
    verify: string;
};

type Props = {
    items: Certification[];
    labels: CertificationGridLabels;
    /** "sheet" (phones): bottom sheet. "expand" (desktop): the tile grows into a centred panel. */
    variant?: "sheet" | "expand";
};

// Matches the .cert-sheet transform transition in index.css.
const CLOSE_MS = 260;
// How far (px) the sheet has to be dragged down, or how fast (px/ms), to
// dismiss on release instead of springing back.
const DISMISS_DISTANCE = 110;
const DISMISS_VELOCITY = 0.6;

// Desktop expand/collapse timing.
const EXPAND_MS = 420;
const COLLAPSE_MS = 340;
const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const certKey = (cert: Certification) => `${cert.issuer}|${cert.title}`;

/**
 * The certifications grid, on every screen size (Certifications.jsx): each
 * certificate's logo with a short title under it — two SENA certificates
 * share one logo, so the title is what tells them apart. Phones get a
 * bottom sheet with the details on tap; desktop grows the tile itself into
 * a centred panel. Deliberately plain: no GlowCard, no per-tile backdrop
 * blur and no JS animation per tile, since the stacked cards it replaced
 * felt heavy on phones. The section's own GSAP entrance
 * (Certifications.jsx) fades the whole grid in.
 */
const CertificationGrid = ({ items, labels, variant = "sheet" }: Props) => {
    const [selected, setSelected] = useState<Certification | null>(null);
    const originRef = useRef<HTMLButtonElement | null>(null);

    const onClosed = useCallback(() => setSelected(null), []);

    return (
        <>
            <ul className="cert-grid" data-variant={variant} aria-label={labels.list}>
                {items.map((cert) => (
                    <li key={certKey(cert)}>
                        <button
                            type="button"
                            className="cert-grid-item"
                            onClick={(e) => {
                                originRef.current = e.currentTarget;
                                setSelected(cert);
                            }}
                            aria-label={labels.open(cert.title)}
                            aria-haspopup="dialog"
                        >
                            <span className="cert-grid-tile">
                                <img src={cert.imgPath} alt="" loading="lazy" decoding="async" />
                            </span>
                            <span className="cert-grid-title" aria-hidden="true">
                                {cert.title}
                            </span>
                        </button>
                    </li>
                ))}
            </ul>

            {selected && (
                <CertificationDetail
                    key={certKey(selected)}
                    cert={selected}
                    labels={labels}
                    variant={variant}
                    origin={originRef.current ? tileOrigin(originRef.current) : null}
                    onClosed={onClosed}
                />
            )}
        </>
    );
};

/**
 * Where the expand panel grows from and shrinks back into: a rectangle read
 * at open and at close (the thing may have moved), and optionally the
 * element to mark `data-expanded` meanwhile (the grid hides its tile).
 */
export type DetailOrigin = {
    rect: () => DOMRect;
    el?: HTMLElement | null;
};

const tileOrigin = (button: HTMLButtonElement): DetailOrigin => ({
    rect: () => (button.querySelector(".cert-grid-tile") ?? button).getBoundingClientRect(),
    el: button,
});

type DetailEntryProps = {
    cert: Certification;
    labels: CertificationGridLabels;
    variant: "sheet" | "expand";
    origin: DetailOrigin | null;
    onClosed: () => void;
};

/**
 * One certificate's details, as the grid opens them: the panel growing out
 * of `origin` on desktop, the bottom sheet on phones. `origin` returns a
 * rectangle on screen rather than an element, so anything can open it. Key
 * it by certificate.
 */
export const CertificationDetail = ({ cert, labels, variant, origin, onClosed }: DetailEntryProps) =>
    variant === "expand" && origin ? (
        <CertificationExpand cert={cert} labels={labels} origin={origin} onClosed={onClosed} />
    ) : (
        <CertificationSheet cert={cert} labels={labels} onClosed={onClosed} />
    );

const SCROLL_AREA = ".cert-expand-body, .cert-sheet-body";
const SCROLL_KEYS = new Set([" ", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"]);

const canScroll = (el: Element | null | undefined, dy: number) =>
    !!el && (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1);

/**
 * Shared modal behaviour for the sheet and the expand panel, with the same
 * conventions as ProjectDetailModal: page scroll locked, focus moved to the
 * close button, Escape closes, Tab stays inside, focus goes back to the
 * tile on unmount. A layout effect so the scroll lock is in place before
 * the expand panel measures the tile.
 *
 * Two ways to lock the page. With no classic scrollbar (phones, overlay
 * scrollbars) it's overflow: hidden on html as well as body: both set
 * overflow-x, so body's own overflow no longer propagates to the viewport
 * and locking body alone doesn't stop the page. With a classic scrollbar,
 * removing it moves things by its width (the fixed navbar, or the page if
 * the gutter is kept instead), so the scrollbar stays and the wheel and
 * scrolling keys are cancelled outside the panel's own scroll area.
 */
const useModal = (
    containerRef: RefObject<HTMLElement | null>,
    closeRef: RefObject<HTMLButtonElement | null>,
    requestClose: () => void
) => {
    useLayoutEffect(() => {
        const html = document.documentElement;
        const body = document.body;
        const previousFocus = document.activeElement as HTMLElement | null;
        const hasScrollbar = window.innerWidth - html.clientWidth > 0;
        let unlock: () => void;

        if (hasScrollbar) {
            const area = (t: EventTarget | null) => (t instanceof Element ? t.closest(SCROLL_AREA) : null);
            const onWheel = (e: WheelEvent) => {
                if (!canScroll(area(e.target), e.deltaY)) e.preventDefault();
            };
            const onKey = (e: KeyboardEvent) => {
                // Space on a focused button or link is a press, not a scroll.
                const press = e.key === " " && e.target instanceof Element && e.target.closest("button, a");
                if (SCROLL_KEYS.has(e.key) && !press && !area(e.target)) e.preventDefault();
            };
            window.addEventListener("wheel", onWheel, { passive: false });
            window.addEventListener("keydown", onKey);
            unlock = () => {
                window.removeEventListener("wheel", onWheel);
                window.removeEventListener("keydown", onKey);
            };
        } else {
            const previous = { html: html.style.overflow, body: body.style.overflow };
            html.style.overflow = "hidden";
            body.style.overflow = "hidden";
            unlock = () => {
                html.style.overflow = previous.html;
                body.style.overflow = previous.body;
            };
        }
        closeRef.current?.focus({ preventScroll: true });

        return () => {
            unlock();
            previousFocus?.focus?.({ preventScroll: true });
        };
    }, [closeRef]);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                requestClose();
                return;
            }
            const root = containerRef.current;
            if (e.key !== "Tab" || !root) return;
            const els = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
                (el) => el.tabIndex >= 0 && el.getClientRects().length > 0
            );
            if (els.length === 0) return;
            const first = els[0];
            const last = els[els.length - 1];
            const current = document.activeElement as HTMLElement | null;
            const outside = !current || !root.contains(current);
            if (e.shiftKey ? outside || current === first : outside || current === last) {
                e.preventDefault();
                (e.shiftKey ? last : first).focus();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [containerRef, requestClose]);
};

type DetailProps = {
    cert: Certification;
    labels: CertificationGridLabels;
};

const CloseIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
);

const CLOSE_BUTTON =
    "glass-panel flex size-10 shrink-0 items-center justify-center self-start rounded-full text-white-50 transition-colors duration-300 hover:text-white";

/** Date, credential, description, skills and verify link — same in both views. */
const CertificationDetails = ({ cert, labels }: DetailProps) => (
    <>
        <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-black-200/60 px-3 py-2">
                <dt className="text-xs text-blue-50">{labels.issued}</dt>
                <dd className="text-white-50">{cert.date}</dd>
            </div>
            {cert.credentialId && (
                <div className="min-w-0 rounded-xl bg-black-200/60 px-3 py-2">
                    <dt className="text-xs text-blue-50">{labels.credential}</dt>
                    <dd className="truncate font-mono text-white-50" title={cert.credentialId}>
                        {cert.credentialId}
                    </dd>
                </div>
            )}
        </dl>

        {cert.description && <p className="mt-4 text-base leading-relaxed text-white-50">{cert.description}</p>}

        {cert.skills && cert.skills.length > 0 && (
            <>
                <h4 className="mt-5 text-xs font-medium uppercase tracking-[0.08em] text-blue-50">{labels.skills}</h4>
                <ul className="mt-2 flex flex-wrap gap-2">
                    {cert.skills.map((skill) => (
                        <li
                            key={skill}
                            className="rounded-full border border-blue-50/20 bg-black-200 px-3 py-1 text-xs text-white-50"
                        >
                            {skill}
                        </li>
                    ))}
                </ul>
            </>
        )}

        {cert.link && cert.link !== "#" && (
            <a
                href={cert.link}
                target="_blank"
                rel="noopener noreferrer"
                className="glass-panel mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white-50 transition-colors duration-300 hover:text-white"
            >
                {labels.verify}
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                    />
                </svg>
            </a>
        )}
    </>
);

type SheetProps = DetailProps & { onClosed: () => void };

/**
 * Phone bottom sheet with one certificate's details. Portalled to <body>;
 * a backdrop tap closes it too, and the handle/header can be dragged down
 * to dismiss. It animates out before telling the parent to unmount it
 * (`onClosed`).
 */
const CertificationSheet = ({ cert, labels, onClosed }: SheetProps) => {
    const { reducedMotion } = useMotionPreference();
    const [open, setOpen] = useState(false);
    const sheetRef = useRef<HTMLDivElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const closingRef = useRef(false);
    const drag = useRef<{ id: number; startY: number; lastY: number; lastT: number; v: number } | null>(null);

    const onClosedRef = useRef(onClosed);
    useEffect(() => {
        onClosedRef.current = onClosed;
    }, [onClosed]);

    const requestClose = useCallback(() => {
        if (closingRef.current) return;
        closingRef.current = true;
        setOpen(false);
        if (reducedMotion) onClosedRef.current();
        else window.setTimeout(() => onClosedRef.current(), CLOSE_MS);
    }, [reducedMotion]);

    useModal(sheetRef, closeRef, requestClose);

    // Slide in on the frame after mounting so the transition has a start.
    useEffect(() => {
        const id = requestAnimationFrame(() => setOpen(true));
        return () => cancelAnimationFrame(id);
    }, []);

    // Drag-to-dismiss on the handle + header. The offset is written straight
    // to the element's style (no React state per pointermove).
    const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if ((e.target as HTMLElement).closest("button, a")) return;
        drag.current = { id: e.pointerId, startY: e.clientY, lastY: e.clientY, lastT: e.timeStamp, v: 0 };
        e.currentTarget.setPointerCapture(e.pointerId);
        sheetRef.current?.classList.add("is-dragging");
    };

    const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId || !sheetRef.current) return;
        const dt = e.timeStamp - d.lastT;
        if (dt > 0) d.v = (e.clientY - d.lastY) / dt;
        d.lastY = e.clientY;
        d.lastT = e.timeStamp;
        // Upward drags resist instead of lifting the sheet off the bottom.
        const dy = e.clientY - d.startY;
        const offset = dy > 0 ? dy : dy / 6;
        sheetRef.current.style.transform = `translate3d(0, ${offset}px, 0)`;
    };

    const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId || !sheetRef.current) return;
        drag.current = null;
        const sheet = sheetRef.current;
        sheet.classList.remove("is-dragging");
        const dy = e.clientY - d.startY;
        // Either way the stylesheet's transform takes over from here.
        sheet.style.transform = "";
        if (dy > DISMISS_DISTANCE || (dy > 20 && d.v > DISMISS_VELOCITY)) requestClose();
    };

    return createPortal(
        <div className="cert-sheet-root" data-open={open || undefined}>
            <div className="cert-sheet-backdrop" onClick={requestClose} aria-hidden="true" />
            <div
                ref={sheetRef}
                className="cert-sheet glass-panel-strong"
                role="dialog"
                aria-modal="true"
                aria-labelledby="cert-sheet-title"
            >
                <div
                    className="cert-sheet-drag"
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                >
                    <span className="cert-sheet-handle" aria-hidden="true" />
                    <div className="flex items-center gap-4 px-5 pb-4 pt-2">
                        <span className="cert-grid-tile cert-sheet-logo">
                            <img src={cert.imgPath} alt="" />
                        </span>
                        <div className="min-w-0 flex-1">
                            <h3 id="cert-sheet-title" className="text-lg font-semibold leading-snug text-white">
                                {cert.title}
                            </h3>
                            <p className="text-sm text-blue-50">{cert.issuer}</p>
                        </div>
                        <button ref={closeRef} type="button" onClick={requestClose} aria-label={labels.close} className={CLOSE_BUTTON}>
                            <CloseIcon />
                        </button>
                    </div>
                </div>

                <div className="cert-sheet-body">
                    <CertificationDetails cert={cert} labels={labels} />
                </div>
            </div>
        </div>,
        document.body
    );
};

type ExpandProps = SheetProps & { origin: DetailOrigin };

// The transform that puts an element laid out at `to` over the rect `from`
// (transform-origin 0 0).
const invert = (from: DOMRect, to: DOMRect) =>
    `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;

/**
 * Desktop detail panel. The tile grows into it (FLIP, transform and opacity
 * only, via the Web Animations API): the panel's surface and its logo both
 * start over the tile's rect and animate to their own, the text fades in
 * once they are most of the way there, and closing runs the same thing
 * backwards into the tile, from wherever the opening had got to. The tile
 * itself is hidden while the panel is up, so it reads as one object.
 */
const CertificationExpand = ({ cert, labels, origin, onClosed }: ExpandProps) => {
    const { reducedMotion } = useMotionPreference();
    const rootRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const surfaceRef = useRef<HTMLDivElement>(null);
    const logoRef = useRef<HTMLSpanElement>(null);
    const backdropRef = useRef<HTMLDivElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const closingRef = useRef(false);

    const onClosedRef = useRef(onClosed);
    useEffect(() => {
        onClosedRef.current = onClosed;
    }, [onClosed]);

    const tileRect = useCallback(() => origin.rect(), [origin]);

    const fades = () => [...(panelRef.current?.querySelectorAll<HTMLElement>(".cert-expand-fade") ?? [])];

    const requestClose = useCallback(() => {
        if (closingRef.current) return;
        closingRef.current = true;
        const surface = surfaceRef.current;
        const logo = logoRef.current;
        if (reducedMotion || !surface || !logo) {
            onClosedRef.current();
            return;
        }

        const from = tileRect();
        const back = (el: HTMLElement) => {
            // Start from wherever an unfinished opening got to.
            const current = getComputedStyle(el).transform;
            el.getAnimations().forEach((a) => a.cancel());
            const to = el.getBoundingClientRect();
            return el.animate([{ transform: current === "none" ? "none" : current }, { transform: invert(from, to) }], {
                duration: COLLAPSE_MS,
                easing: EASE,
                fill: "forwards",
            });
        };
        const fadeOut = (el: HTMLElement, duration: number) => {
            const current = getComputedStyle(el).opacity;
            el.getAnimations().forEach((a) => a.cancel());
            el.animate([{ opacity: current }, { opacity: 0 }], { duration, easing: "ease-out", fill: "forwards" });
        };

        fades().forEach((el) => fadeOut(el, 120));
        if (backdropRef.current) fadeOut(backdropRef.current, COLLAPSE_MS);
        back(logo);
        back(surface)
            .finished.catch(() => undefined)
            .then(() => onClosedRef.current());
    }, [reducedMotion, tileRect]);

    useModal(rootRef, closeRef, requestClose);

    // Runs after useModal's layout effect, so the scroll lock (and the
    // scrollbar gutter) are already in place when the tile is measured.
    useLayoutEffect(() => {
        origin.el?.setAttribute("data-expanded", "");
        const surface = surfaceRef.current;
        const logo = logoRef.current;
        const started: Animation[] = [];
        if (!reducedMotion && surface && logo) {
            const from = tileRect();
            const grow = (el: HTMLElement) =>
                el.animate([{ transform: invert(from, el.getBoundingClientRect()) }, { transform: "none" }], {
                    duration: EXPAND_MS,
                    easing: EASE,
                });
            started.push(grow(surface), grow(logo));
            fades().forEach((el) =>
                started.push(
                    el.animate([{ opacity: 0 }, { opacity: 1 }], {
                        duration: 200,
                        delay: EXPAND_MS * 0.45,
                        easing: "ease-out",
                        fill: "backwards",
                    })
                )
            );
            const backdrop = backdropRef.current;
            if (backdrop) started.push(backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" }));
        }
        return () => {
            // Cancelled so a re-run (StrictMode mounts twice in dev) measures
            // the panel untransformed instead of from the tile.
            started.forEach((a) => a.cancel());
            origin.el?.removeAttribute("data-expanded");
        };
        // Only on mount: the panel opens once per instance (keyed by cert).
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return createPortal(
        <div ref={rootRef} className="cert-expand-root">
            <div ref={backdropRef} className="cert-expand-backdrop" onClick={requestClose} aria-hidden="true" />
            <div ref={panelRef} className="cert-expand" role="dialog" aria-modal="true" aria-labelledby="cert-expand-title">
                <div ref={surfaceRef} className="cert-expand-surface" aria-hidden="true" />
                <div className="cert-expand-inner">
                    <div className="flex items-center gap-5 px-7 pb-5 pt-7">
                        <span ref={logoRef} className="cert-grid-tile cert-expand-logo">
                            <img src={cert.imgPath} alt="" />
                        </span>
                        <div className="cert-expand-fade min-w-0 flex-1">
                            <h3 id="cert-expand-title" className="text-2xl font-semibold leading-snug text-white">
                                {cert.title}
                            </h3>
                            <p className="mt-1 text-sm text-blue-50">{cert.issuer}</p>
                        </div>
                        <button
                            ref={closeRef}
                            type="button"
                            onClick={requestClose}
                            aria-label={labels.close}
                            className={`cert-expand-fade ${CLOSE_BUTTON}`}
                        >
                            <CloseIcon />
                        </button>
                    </div>
                    <div className="cert-expand-fade cert-expand-body">
                        <CertificationDetails cert={cert} labels={labels} />
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default CertificationGrid;
