// The headline's slider word, which both stages (HeroStage, PhoneStage) lift
// out of the headline and fly to the hole as the giant word.

/** Width of a word in the giant word's own face, in ems. */
export function emWidth(text: string) {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return text.length * 0.7;
    ctx.font = '800 100px "Mona Sans", sans-serif';
    return ctx.measureText(text).width / 100;
}

/** The slider entry currently showing in the headline, and where it is. */
export function currentWord(root: HTMLElement) {
    const slot = root.querySelector<HTMLElement>(".slide");
    const strip = slot?.querySelector<HTMLElement>(".wrapper");
    if (!slot || !strip) return null;
    const box = slot.getBoundingClientRect();
    const middle = box.top + box.height / 2;
    let best: { text: string; rect: DOMRect; off: number } | null = null;
    for (const entry of Array.from(strip.children)) {
        const word = entry.lastElementChild;
        if (!word) continue;
        const rect = word.getBoundingClientRect();
        const off = Math.abs(rect.top + rect.height / 2 - middle);
        if (!best || off < best.off) best = { text: word.textContent ?? "", rect, off };
    }
    return best;
}
