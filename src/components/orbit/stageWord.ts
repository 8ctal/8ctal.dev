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

/*
 * The flying word, feeling the hole before it reaches it.
 *
 * Three copies of the word sit on top of each other: sharp, then "pulled" and
 * "torn" (see .hero-fly in index.css). The later two carry their own static
 * blur, glow and colour split, and letters already bent off the baseline the
 * way the lens bends them, so nothing is filtered per frame: the flight only
 * crossfades the copies and stretches the whole word, with a transform, along
 * the pull. That is cheap enough for phones, and it lands as a smear that the
 * lensed word (shader or still) takes over from.
 */

/** Builds the three copies of `text` inside the flying-word element. */
export function fillFlyWord(fly: HTMLElement, text: string) {
    const letters = Array.from(text);
    const n = letters.length;
    fly.replaceChildren();
    ["sharp", "pulled", "torn"].forEach((kind, layer) => {
        const copy = document.createElement("span");
        copy.className = `hero-fly-copy hero-fly-copy--${kind}`;
        letters.forEach((ch, i) => {
            const span = document.createElement("span");
            span.textContent = ch;
            if (layer > 0) {
                // -1 at the first letter, 1 at the last. The middle sinks toward
                // the hole and squeezes; the ends tip in toward it, as the
                // letters nearest the hole bend into arcs in the lensed word.
                const u = n > 1 ? (2 * i) / (n - 1) - 1 : 0;
                const k = layer === 1 ? 1 : 2.4;
                span.style.transform =
                    `translateY(${((1 - u * u) * 0.05 * k).toFixed(3)}em) ` +
                    `rotate(${(-u * 5 * k).toFixed(1)}deg) scale(${(1 + 0.03 * k * u * u).toFixed(3)}, ${(1 - 0.06 * k * (1 - u * u)).toFixed(3)})`;
            }
            copy.append(span);
        });
        fly.append(copy);
    });
}

/**
 * Poses the flying word. `x`/`y` its centre and `scale` its size (against the
 * 200px it is set at), `pull` 0 (still in the headline) to 1 (at the hole),
 * `toward` the screen angle of the pull in degrees, `opacity` its own.
 */
export function poseFlyWord(fly: HTMLElement, x: number, y: number, scale: number, pull: number, toward: number, opacity: number) {
    // Spaghettified: long along the pull, thin across it.
    const s = 0.28 * pull * pull;
    fly.style.transform =
        `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) ` +
        `rotate(${toward.toFixed(2)}deg) scale(${(1 + s).toFixed(4)}, ${(1 - 0.35 * s).toFixed(4)}) rotate(${(-toward).toFixed(2)}deg) ` +
        `scale(${scale.toFixed(4)})`;
    fly.style.opacity = opacity.toFixed(3);
    const [sharp, pulled, torn] = Array.from(fly.children) as HTMLElement[];
    if (!torn) return;
    // Sharp → pulled over the middle of the flight, pulled → torn at its end.
    const a = clamp01((pull - 0.25) / 0.4);
    const b = clamp01((pull - 0.65) / 0.35);
    sharp.style.opacity = (1 - a).toFixed(3);
    pulled.style.opacity = (a * (1 - b)).toFixed(3);
    torn.style.opacity = b.toFixed(3);
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Angle the pull runs along, in degrees: from where the word set out toward
 * the hole, turning to the disc's own tilt (`roll`) as it arrives, so the smear
 * lies the way the lensed word will.
 */
export function pullAngle(fromX: number, fromY: number, toX: number, toY: number, roll: number, pull: number) {
    const along = (Math.atan2(toY - fromY, toX - fromX) * 180) / Math.PI;
    // The stretch is symmetric, so an axis and its opposite are the same.
    const axis = ((along % 180) + 180) % 180;
    const disc = ((roll % 180) + 180) % 180;
    let d = disc - axis;
    if (d > 90) d -= 180;
    if (d < -90) d += 180;
    const t = clamp01((pull - 0.55) / 0.45);
    return axis + d * t * t * (3 - 2 * t);
}
