import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";

interface SheetProps {
    open: boolean;
    onClose: () => void;
    /** Accessible name of the dialog. */
    label: string;
    closeLabel: string;
    reducedMotion: boolean;
    /** Look of the panel; the sheet itself only handles behaviour. */
    className?: string;
    backdrop?: string;
    children: ReactNode;
}

/** iOS-style bottom sheet, contained in the phone's screen (absolute, not
 * fixed). Closes with the backdrop, Escape, or its handle. */
const Sheet = ({ open, ...props }: SheetProps) => (
    <AnimatePresence>{open && <SheetBody {...props} />}</AnimatePresence>
);

const SheetBody = ({
    onClose,
    label,
    closeLabel,
    reducedMotion,
    className = "",
    backdrop = "rgba(0,0,0,.55)",
    children,
}: Omit<SheetProps, "open">) => {
    const panelRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        // preventScroll: the page must not jump to line the phone up.
        panelRef.current?.focus({ preventScroll: true });
        return () => previous?.focus?.({ preventScroll: true });
    }, []);

    return (
        <div
            className="absolute inset-0 z-30"
            onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                // Only this sheet: the project modal also closes on Escape.
                event.stopPropagation();
                event.nativeEvent.stopImmediatePropagation();
                onClose();
            }}
        >
            <motion.button
                type="button"
                tabIndex={-1}
                aria-label={closeLabel}
                onClick={onClose}
                className="absolute inset-0 h-full w-full"
                style={{ background: backdrop }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.2 }}
            />
            <motion.div
                ref={panelRef}
                role="dialog"
                aria-label={label}
                tabIndex={-1}
                className={`absolute inset-x-0 bottom-0 max-h-[88%] overflow-y-auto rounded-t-[28px] px-5 pb-10 pt-2 outline-none [scrollbar-width:none] ${className}`}
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 38 }}
            >
                <button type="button" aria-label={closeLabel} onClick={onClose} className="mx-auto mb-3 flex h-6 w-20 items-center justify-center">
                    <span className="h-[5px] w-9 rounded-full bg-current opacity-25" />
                </button>
                {children}
            </motion.div>
        </div>
    );
};

export default Sheet;
