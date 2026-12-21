import type { ReactNode } from "react";

import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../types";

// The frame drawing's own geometry (viewBox units).
const FRAME = { w: 433, h: 882 };
const SCREEN = { x: 21.25, y: 19.25, w: 389.5, h: 843.5, r: 55.75 };

export const PHONE_ASPECT_RATIO = FRAME.h / FRAME.w;

// The visitor's own system font, as a real app would use: Mona Sans is the
// site's voice, not the voice of the products shown inside the phones.
const SYSTEM_FONT =
    '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI Variable Text", "Segoe UI", Roboto, system-ui, sans-serif';

interface PhoneFrameProps {
    /** Rendered width of the whole phone, in CSS pixels. */
    width: number;
    /** Fill of the Dynamic Island. */
    islandColor?: string;
    className?: string;
    /** Painted under the content: shows as a hairline at the rounded edge. */
    screenColor?: string;
    /** Laid out in a fixed 390x844 box and scaled to the screen cutout. */
    children?: ReactNode;
}

/**
 * A realistic iPhone 15 Pro frame (pure SVG) with an HTML screen laid over
 * it. Ported from a reference component; only the original's "dark mode"
 * palette is kept (a light/silver device), since this site never switches to
 * a light page background.
 *
 * The screen is a sibling of the SVG rather than a <foreignObject>: Safari
 * misplaces canvases and transformed content inside foreignObject. That also
 * means no clipPath, so there are no ids to collide when two phones (the
 * carousel's and the project modal's) are on the page together.
 */
const PhoneFrame = ({ width, islandColor = "#000", screenColor = "#000", className, children }: PhoneFrameProps) => {
    const k = width / FRAME.w;

    return (
        <div className={className} style={{ position: "relative", width, height: width * PHONE_ASPECT_RATIO }}>
            <svg
                width="100%"
                height="100%"
                viewBox={`0 0 ${FRAME.w} ${FRAME.h}`}
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                className="block"
            >
                {/* Outer frame */}
                <path
                    d="M2 73C2 32.6832 34.6832 0 75 0H357C397.317 0 430 32.6832 430 73V809C430 849.317 397.317 882 357 882H75C34.6832 882 2 849.317 2 809V73Z"
                    fill="#DADADA"
                />
                {/* side nubs */}
                <path d="M0 171C0 170.448 0.447715 170 1 170H3V204H1C0.447715 204 0 203.552 0 203V171Z" fill="#DADADA" />
                <path d="M1 234C1 233.448 1.44772 233 2 233H3.5V300H2C1.44772 300 1 299.552 1 299V234Z" fill="#DADADA" />
                <path d="M1 319C1 318.448 1.44772 318 2 318H3.5V385H2C1.44772 385 1 384.552 1 384V319Z" fill="#DADADA" />
                <path d="M430 279H432C432.552 279 433 279.448 433 280V384C433 384.552 432.552 385 432 385H430V279Z" fill="#DADADA" />
                {/* inner body */}
                <path
                    d="M6 74C6 35.3401 37.3401 4 76 4H356C394.66 4 426 35.3401 426 74V808C426 846.66 394.66 878 356 878H76C37.3401 878 6 846.66 6 808V74Z"
                    fill="#F0F0F0"
                />
                <path opacity="0.5" d="M174 5H258V5.5C258 6.60457 257.105 7.5 256 7.5H176C174.895 7.5 174 6.60457 174 5.5V5Z" fill="#DADADA" />
                {/* highlight */}
                <path
                    d="M76 4C37.3401 4 6 35.3401 6 74V808C6 846.66 37.3401 878 76 878H356C394.66 878 426 846.66 426 808V74C426 35.3401 394.66 4 356 4H76Z"
                    stroke="white"
                    strokeOpacity="0.2"
                    strokeWidth="0.5"
                />
            </svg>

            <div
                style={{
                    position: "absolute",
                    left: SCREEN.x * k,
                    top: SCREEN.y * k,
                    width: SCREEN.w * k,
                    height: SCREEN.h * k,
                    borderRadius: SCREEN.r * k,
                    overflow: "hidden",
                    // Own stacking context: Safari only clips composited
                    // children (canvas, transforms) to the radius inside one.
                    isolation: "isolate",
                    background: screenColor,
                }}
            >
                <div
                    style={{
                        position: "absolute",
                        inset: "0 auto auto 0",
                        width: SCREEN_WIDTH,
                        height: SCREEN_HEIGHT,
                        fontFamily: SYSTEM_FONT,
                        transformOrigin: "0 0",
                        // The cutout is a hair (0.1%) shorter than 390x844 in
                        // proportion, hence two factors instead of one.
                        transform: `scale(${(SCREEN.w * k) / SCREEN_WIDTH}, ${(SCREEN.h * k) / SCREEN_HEIGHT})`,
                    }}
                >
                    {children}
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute left-1/2 top-[11px] z-50 h-[36px] w-[122px] -translate-x-1/2 rounded-full"
                        style={{ background: islandColor }}
                    >
                        <span className="absolute right-[10px] top-1/2 size-[13px] -translate-y-1/2 rounded-full bg-[#0b0d16] shadow-[inset_0_0_0_2px_#14161f]" />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PhoneFrame;
