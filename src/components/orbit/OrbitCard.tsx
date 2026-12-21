import { useEffect, useRef, useState } from "react";

import type { Project } from "./types";

type OrbitCardProps = {
    project: Project;
    isFront: boolean;
    label: string;
    /** Holds the download back until the ring is about to be needed. */
    load: boolean;
    onSelect: () => void;
    cardRef: (el: HTMLButtonElement | null) => void;
};

/**
 * One project on the ring: landscape art for web, a phone-shaped card for
 * mobile. Position, depth and dimming are written straight to the element by
 * layoutRing(); React only renders the picture.
 */
const OrbitCard = ({ project, isFront, label, load, onSelect, cardRef }: OrbitCardProps) => {
    const src = project.imagePath;
    const canvasRef = useRef<HTMLCanvasElement>(null);
    /** "bitmap" is the normal path, "img" the fallback, "empty" no picture at all. */
    const [picture, setPicture] = useState<{ src: string; as: "bitmap" | "img" | "empty" }>({ src: "", as: "bitmap" });
    const as = !src ? "empty" : picture.src === src ? picture.as : "bitmap";

    // The screenshots are up to 1400x3000. Left as <img>, the browser keeps
    // dropping and re-decoding those full-size pictures as the ring turns; so
    // each is decoded once, off the main thread, at the size it is shown.
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!load || !src || !canvas) return undefined;
        const abort = new AbortController();
        (async () => {
            try {
                const response = await fetch(src, { signal: abort.signal });
                if (!response.ok) throw new Error(String(response.status));
                const bitmap = await createImageBitmap(await response.blob(), {
                    // A little over the card's width: wide art is cropped to fit.
                    resizeWidth: Math.ceil(canvas.clientWidth * 1.3 * Math.min(2, window.devicePixelRatio || 1)) || 640,
                    resizeQuality: "high",
                });
                if (abort.signal.aborted) return bitmap.close();
                canvas.width = bitmap.width;
                canvas.height = bitmap.height;
                canvas.getContext("bitmaprenderer")?.transferFromImageBitmap(bitmap);
                setPicture({ src, as: "bitmap" });
            } catch {
                if (!abort.signal.aborted) setPicture({ src, as: "img" });
            }
        })();
        return () => abort.abort();
    }, [load, src]);

    return (
        <button
            ref={cardRef}
            type="button"
            // Only the front card is a tab stop: prev/next already reach the
            // rest, and focus landing behind the hole helps nobody.
            tabIndex={isFront ? 0 : -1}
            aria-label={label}
            onClick={onSelect}
            className={`orbit-card ${project.category === "mobile" ? "orbit-card--phone" : ""} ${isFront ? "is-front" : ""}`}
        >
            {as === "bitmap" && <canvas ref={canvasRef} className="orbit-card-art" />}
            {as === "img" && (
                <img
                    src={src}
                    alt=""
                    className="orbit-card-art"
                    draggable={false}
                    decoding="async"
                    onError={() => setPicture({ src, as: "empty" })}
                />
            )}
            {as === "empty" && <span className="orbit-card-empty">{project.title}</span>}
            {/* Last child on purpose: layoutRing() sets its opacity. */}
            <span className="orbit-card-veil" aria-hidden="true" />
        </button>
    );
};

export default OrbitCard;
