import { ArrowBigUp, Check, ChevronDown, Delete, Globe } from "lucide-react";
import { useState } from "react";

interface KeyboardProps {
    layout: "text" | "digits";
    enterLabel?: string;
    onKey: (char: string) => void;
    onDelete: () => void;
    onEnter: () => void;
    onHide: () => void;
}

const TEXT_ROWS = ["qwertyuiop", "asdfghjklñ", "zxcvbnm"];

/**
 * The phone's on-screen keyboard. Every input it serves is a real one with
 * `inputMode="none"`: a physical keyboard types straight into it, and a real
 * phone does not cover this fake one with its own. So for assistive tech it
 * would only be noise, hence aria-hidden and no tab stops.
 */
const Keyboard = ({ layout, onKey, onDelete, onEnter, onHide }: KeyboardProps) => {
    const [caps, setCaps] = useState(false);

    const key = (content: React.ReactNode, act: () => void, className = "", id?: string) => (
        <button
            key={id ?? String(content)}
            type="button"
            tabIndex={-1}
            className={`pch-key ${className}`}
            // Keeps the focus (and the caret) in the input
            onPointerDown={(e) => e.preventDefault()}
            onClick={act}
        >
            {content}
        </button>
    );
    const del = key(<Delete size={20} />, onDelete, "pch-key-alt", "del");
    const enter = key(<Check size={20} />, onEnter, "pch-key-alt", "enter");

    return (
        <div className={`pch-kb pch-kb-${layout}`} aria-hidden="true">
            {layout === "digits" ? (
                <div className="pch-kb-grid">
                    {["1", "2", "3"].map((d) => key(d, () => onKey(d)))}
                    {key("–", () => {}, "pch-key-alt")}
                    {["4", "5", "6"].map((d) => key(d, () => onKey(d)))}
                    {key("␣", () => {}, "pch-key-alt")}
                    {["7", "8", "9"].map((d) => key(d, () => onKey(d)))}
                    {del}
                    {key(",", () => {})}
                    {key("0", () => onKey("0"))}
                    {key(".", () => {})}
                    {enter}
                </div>
            ) : (
                <>
                    {TEXT_ROWS.map((row, i) => (
                        <div key={row} className="pch-kb-row">
                            {i === 2 && key(<ArrowBigUp size={20} fill={caps ? "currentColor" : "none"} />, () => setCaps(!caps), "pch-key-alt pch-key-wide", "caps")}
                            {[...row].map((c) => {
                                const ch = caps ? c.toUpperCase() : c;
                                return key(ch, () => { onKey(ch); setCaps(false); }, "", c);
                            })}
                            {i === 2 && key(<Delete size={20} />, onDelete, "pch-key-alt pch-key-wide", "del")}
                        </div>
                    ))}
                    <div className="pch-kb-row">
                        {key("@", () => onKey("@"), "pch-key-alt")}
                        {key(<Globe size={18} />, () => {}, "", "globe")}
                        {key("ES • EN", () => onKey(" "), "pch-key-space", "space")}
                        {key(".", () => onKey("."), "pch-key-alt")}
                        {enter}
                    </div>
                </>
            )}
            <div className="pch-kb-foot">
                <button type="button" tabIndex={-1} onPointerDown={(e) => e.preventDefault()} onClick={onHide}><ChevronDown size={18} /></button>
                <Globe size={17} />
            </div>
        </div>
    );
};

export default Keyboard;
