// Geometry of the guided tour: where its card sits next to what it explains,
// and the shape of the veil around it. No DOM in here.

export type Box = { x: number; y: number; w: number; h: number };
/** A part of the page the veil leaves sharp and usable, in viewport px. */
export type TourTarget = Box & {
    /** The same id across steps moves one hole; a new one opens another. */
    id: string;
    /** Corner radius. */
    r: number;
};
export type TourSide = "above" | "below" | "left" | "right";

const MARGIN = 16;
const GAP = 16;

const vertical = (side: TourSide) => side === "above" || side === "below";

/** The box around all of them. */
export function around(boxes: Box[]): Box {
    const x = Math.min(...boxes.map((b) => b.x));
    const y = Math.min(...boxes.map((b) => b.y));
    return {
        x,
        y,
        w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
        h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
    };
}

/**
 * The first side in `order` with room for the card. `scrolls`: the page can
 * be moved to make that room, so above and below only have to fit the screen
 * together. With no room anywhere the card takes the roomier of above and
 * below (or the preferred one, if the page scrolls) and the hole gives way:
 * see cutHole().
 */
export function pickSide(order: TourSide[], area: Box, card: Box, W: number, H: number, scrolls: boolean): TourSide {
    const above = area.y - GAP - MARGIN;
    const below = H - area.y - area.h - GAP - MARGIN;
    const fits: Record<TourSide, boolean> = {
        above: scrolls ? area.h + card.h + GAP + 2 * MARGIN <= H : above >= card.h,
        below: scrolls ? area.h + card.h + GAP + 2 * MARGIN <= H : below >= card.h,
        left: area.x - GAP - MARGIN >= card.w,
        right: W - area.x - area.w - GAP - MARGIN >= card.w,
    };
    const side = order.find((s) => fits[s]);
    if (side) return side;
    if (scrolls) return order.find(vertical) ?? "below";
    return above >= below ? "above" : "below";
}

/** Top-left corner of the card: beside `area`, in line with `focus`, on screen. */
export function placeCard(side: TourSide, area: Box, focus: Box, card: Box, W: number, H: number) {
    let x = focus.x + focus.w / 2 - card.w / 2;
    let y = focus.y + focus.h / 2 - card.h / 2;
    if (side === "above") y = area.y - GAP - card.h;
    if (side === "below") y = area.y + area.h + GAP;
    if (side === "left") x = area.x - GAP - card.w;
    if (side === "right") x = area.x + area.w + GAP;
    return {
        x: Math.max(MARGIN, Math.min(W - MARGIN - card.w, x)),
        y: Math.max(MARGIN, Math.min(H - MARGIN - card.h, y)),
    };
}

/** What is left of a hole once the card has its place: never any part under it. */
export function cutHole(hole: TourTarget, side: TourSide, card: Box): TourTarget {
    const top = side === "above" ? Math.max(hole.y, card.y + card.h + GAP) : hole.y;
    const bottom = side === "below" ? Math.min(hole.y + hole.h, card.y - GAP) : hole.y + hole.h;
    return { ...hole, y: top, h: Math.max(0, bottom - top) };
}

/** How far the page has to scroll for the holes and the card to fit the screen. */
export function scrollToFit(side: TourSide, area: Box, card: Box, H: number, keep: "start" | "end") {
    const extra = vertical(side) ? card.h + GAP : 0;
    const top = area.y - (side === "above" ? extra : 0);
    const height = area.h + extra;
    if (height + 2 * MARGIN <= H) return top - (H - height) / 2;
    return keep === "start" ? top - MARGIN : top + height - (H - MARGIN);
}

const n = (v: number) => v.toFixed(1);

/** The whole screen minus the holes, for `clip-path: path(evenodd, ...)`. */
export function veilPath(W: number, H: number, holes: TourTarget[]) {
    let d = `M0 0H${W}V${H}H0Z`;
    for (const { x, y, w, h, r } of holes) {
        if (w < 2 || h < 2) continue;
        const c = Math.min(r, w / 2, h / 2);
        const arc = `A${n(c)} ${n(c)} 0 0 1`;
        d += `M${n(x + c)} ${n(y)}H${n(x + w - c)}${arc} ${n(x + w)} ${n(y + c)}V${n(y + h - c)}${arc} ${n(x + w - c)} ${n(y + h)}`
            + `H${n(x + c)}${arc} ${n(x)} ${n(y + h - c)}V${n(y + c)}${arc} ${n(x + c)} ${n(y)}Z`;
    }
    return d;
}
