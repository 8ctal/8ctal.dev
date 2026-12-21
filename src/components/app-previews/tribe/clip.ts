/**
 * The clip the "subject" is watching: three short illustrated scenes drawn on
 * a 2D canvas from the playback time alone, so scrubbing and speed changes
 * need no media file. Also derives how strongly each moment drives the brain.
 */

export const DURATION = 24;
const SCENE_LENGTH = 8;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

const sunrise = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const rise = clamp(t / 6);
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, `hsl(${250 - rise * 30} 45% ${14 + rise * 24}%)`);
    sky.addColorStop(1, `hsl(${345 + rise * 40} 75% ${34 + rise * 30}%)`);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const sunY = h * (0.86 - rise * 0.5);
    const glow = ctx.createRadialGradient(w / 2, sunY, 0, w / 2, sunY, h * 0.75);
    glow.addColorStop(0, "rgba(255,226,150,.9)");
    glow.addColorStop(1, "rgba(255,180,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ffe9b0";
    ctx.beginPath();
    ctx.arc(w / 2, sunY, h * 0.15, 0, Math.PI * 2);
    ctx.fill();

    ["#5b3a6e", "#3b2a58", "#211a3a"].forEach((color, layer) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let step = 0; step <= 24; step++) {
            const x = (step / 24) * w;
            const wave = Math.sin((x / w) * (5 + layer * 2) + layer * 2 + t * (0.25 + layer * 0.2));
            ctx.lineTo(x, h * (0.68 + layer * 0.1) + wave * h * 0.05);
        }
        ctx.lineTo(w, h);
        ctx.fill();
    });
};

const city = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.fillStyle = "#0d1430";
    ctx.fillRect(0, 0, w, h);
    for (let index = 0; index < 11; index++) {
        const height = h * (0.35 + 0.5 * Math.abs(Math.sin(index * 2.3)));
        const width = w / 8;
        const x = ((((index * width * 1.05 - t * w * 0.05) % (w * 1.3)) + w * 1.3) % (w * 1.3)) - width;
        ctx.fillStyle = index % 2 ? "#1b2654" : "#25336b";
        ctx.fillRect(x, h - height, width, height);
        for (let row = 0; row < height / (h * 0.09) - 1; row++) {
            for (let column = 0; column < 3; column++) {
                const lit = Math.sin(index * 7.1 + row * 3.7 + column * 5.3 + Math.floor(t * 2 + index) * 1.9) > 0.1;
                ctx.fillStyle = lit ? "#ffd98a" : "rgba(255,255,255,.08)";
                ctx.fillRect(x + width * (0.16 + column * 0.27), h - height + h * (0.05 + row * 0.09), width * 0.14, h * 0.04);
            }
        }
    }
};

const rhythm = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    ctx.fillStyle = "#1a0d2e";
    ctx.fillRect(0, 0, w, h);
    const beat = Math.abs(Math.sin(t * Math.PI));
    const colors = ["#ff6b8b", "#ffb15c", "#5ad1c9", "#7f8bff"];
    for (let ring = 6; ring > 0; ring--) {
        ctx.strokeStyle = colors[ring % 4];
        ctx.globalAlpha = 0.25 + ring * 0.1;
        ctx.lineWidth = h * 0.028;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, h * (0.07 * ring + 0.05 * beat), t * (ring % 2 ? 1 : -1) + ring, t * (ring % 2 ? 1 : -1) + ring + 4.2);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let index = 0; index < 8; index++) {
        const angle = (index / 8) * Math.PI * 2 + t * 0.5;
        ctx.fillStyle = colors[index % 4];
        ctx.beginPath();
        ctx.arc(w / 2 + Math.cos(angle) * w * 0.4, h / 2 + Math.sin(angle) * h * 0.4, h * (0.025 + 0.02 * beat), 0, Math.PI * 2);
        ctx.fill();
    }
};

const SCENES = [sunrise, city, rhythm];

export const drawClip = (canvas: HTMLCanvasElement, time: number) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { width, height } = canvas;
    const index = Math.min(SCENES.length - 1, Math.floor(time / SCENE_LENGTH));
    const local = time - index * SCENE_LENGTH;
    SCENES[index](ctx, width, height, local);
    // Short dip to black between scenes.
    const fade = Math.max(1 - local / 0.4, (local - SCENE_LENGTH + 0.4) / 0.4);
    if (fade > 0) {
        ctx.fillStyle = `rgba(0,0,0,${clamp(fade)})`;
        ctx.fillRect(0, 0, width, height);
    }
};

/** Three seconds per caption. */
export const captionAt = (time: number, count: number) => Math.min(count - 1, Math.floor((time / DURATION) * count));

/** [visual, auditory, language], 0..1: a burst at each cut, the beat of the
 * last scene, and speech while a caption is being said. */
export const driveAt = (time: number): [number, number, number] => {
    const scene = Math.min(SCENES.length - 1, Math.floor(time / SCENE_LENGTH));
    const local = time - scene * SCENE_LENGTH;
    const speech = Math.max(0, Math.sin(((time % 3) / 3) * Math.PI));
    return [
        0.62 + 0.38 * Math.exp(-local * 0.6),
        0.15 + 0.45 * speech + (scene === 2 ? 0.3 * Math.abs(Math.sin(local * Math.PI)) : 0),
        0.1 + 0.8 * speech,
    ];
};
