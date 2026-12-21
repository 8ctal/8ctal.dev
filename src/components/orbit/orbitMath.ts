// Geometry shared by the black hole shader and the DOM cards that orbit it.
// Both sides read the camera from here on purpose: the ring only looks like it
// lies in the accretion disc's plane if the cards are projected through the
// exact same camera the rays leave from.

const RAD = Math.PI / 180;

/** Scroll that turns the pinned ring by one project, in viewport heights. */
export const ORBIT_STEP = 0.5;

export type OrbitCamera = {
    /** Distance from the hole, in horizon radii. */
    distance: number;
    /** Degrees above the disc. */
    elevation: number;
    azimuth: number;
    /** Degrees about the line of sight. */
    roll: number;
    /** Vertical field of view, in degrees. */
    fov: number;
};

/** Camera position and screen axes for an orbit about the hole at the origin. */
export function cameraBasis({ distance, elevation, azimuth, roll }: OrbitCamera) {
    const az = azimuth * RAD;
    const el = Math.max(-88, Math.min(88, elevation)) * RAD;
    const dist = Math.max(2.2, distance);
    const ce = Math.cos(el);
    const camX = dist * ce * Math.cos(az);
    const camY = dist * Math.sin(el);
    const camZ = dist * ce * Math.sin(az);

    // Look at the hole. Then roll about the line of sight, which changes
    // nothing in space and only decides how the disc lies across the frame.
    const fx = -camX / dist, fy = -camY / dist, fz = -camZ / dist;
    let rx = fz, ry = 0, rz = -fx; // cross(fwd, worldUp), worldUp = +y
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    const ux = ry * fz - rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy - ry * fx;
    const cr = Math.cos(roll * RAD);
    const sr = Math.sin(roll * RAD);
    return {
        dist,
        pos: [camX, camY, camZ],
        fwd: [fx, fy, fz],
        right: [rx * cr + ux * sr, ry * cr + uy * sr, rz * cr + uz * sr],
        up: [-rx * sr + ux * cr, -ry * sr + uy * cr, -rz * sr + uz * cr],
    };
}

export const tanHalfFov = (fov: number) => Math.tan(Math.max(8, Math.min(110, fov)) * 0.5 * RAD);

/** Radius of the hole's shadow on screen, in px, for a frame `height` px tall. */
export function shadowRadius(cam: OrbitCamera, height: number) {
    // 2.598 is the critical impact parameter (3√3/2 horizon radii).
    const s = Math.min(0.95, (2.598 * Math.sqrt(1 - 1 / cam.distance)) / cam.distance);
    return (Math.tan(Math.asin(s)) / (2 * tanHalfFov(cam.fov))) * height;
}

/** Where a point on the disc plane lands, in px from the hole, and how deep it is. */
export function projectOnDisc(cam: OrbitCamera, height: number, r: number, angle: number) {
    const { pos: eye, fwd, right, up } = cameraBasis(cam);
    const k = height / (2 * tanHalfFov(cam.fov));
    const phi = angle + cam.azimuth * RAD;
    const dx = r * Math.cos(phi) - eye[0];
    const dy = -eye[1];
    const dz = r * Math.sin(phi) - eye[2];
    const depth = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
    return {
        x: ((dx * right[0] + dy * right[1] + dz * right[2]) / depth) * k,
        y: (-(dx * up[0] + dy * up[1] + dz * up[2]) / depth) * k,
        depth,
    };
}

export type RingLayout = {
    cam: OrbitCamera;
    /** Hole centre in the frame, in px. */
    cx: number;
    cy: number;
    /** Frame height the projection is scaled to, in px. */
    height: number;
    /** Ring radius, in horizon radii. */
    radius: number;
    /** Ring position in projects: 2 puts project 2 in front. */
    pos: number;
    /** 0 = still inside the hole, 1 = settled on the ring. */
    emerge: number;
    /** Slots on the ring; spacing is a full turn divided by this. */
    slots: number;
};

export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Smoothstep of `v` between `a` and `b`. */
export const ramp = (v: number, a: number, b: number) => {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
};
export const mod = (v: number, n: number) => ((v % n) + n) % n;

/** Signed number of slots from the front, wrapped to the shorter way round. */
export const ringOffset = (index: number, pos: number, n: number) =>
    mod(index - pos + n / 2, n) - n / 2;

/** Stacking order by distance; the hole itself takes its own place in it. */
export const depthIndex = (depth: number) => Math.round(1000 - depth * 10);

/**
 * Writes one frame of the ring to the card elements. Styles only, no React:
 * this runs every frame while the ring turns.
 */
export function layoutRing(cards: (HTMLElement | null)[], ring: RingLayout) {
    const { cam, cx, cy, height, radius, pos, emerge, slots } = ring;
    const near = cam.distance - radius;
    // Cards spiral out of the disc: they start near its inner rim, most of a
    // turn behind, and unwind into place.
    const r = lerp(3, radius, emerge);
    const wound = (1 - emerge) * -2.6;

    // Every size is read before anything is written: a read in between would
    // force the browser to redo styles once per card.
    const sizes = cards.map((el) => (el ? [el.offsetWidth, el.offsetHeight] : [0, 0]));

    cards.forEach((el, index) => {
        if (!el) return;
        const offset = ringOffset(index, pos, cards.length);
        const a = (offset / slots) * Math.PI * 2 + wound;
        const at = projectOnDisc(cam, height, r, a);
        const { depth } = at;
        const x = cx + at.x;
        const y = cy + at.y;

        const facing = Math.cos(a); // 1 in front, -1 behind the hole
        const scale = (near / depth) * lerp(0.2, 1, emerge);
        const tilt = -34 * Math.sin(a);
        const lean = cam.roll * 0.35 * (1 - facing) * 0.5;
        const [w, h] = sizes[index];

        el.style.transform =
            `translate3d(${(x - w / 2).toFixed(1)}px, ${(y - h / 2).toFixed(1)}px, 0) ` +
            `rotateZ(${lean.toFixed(2)}deg) perspective(1100px) rotateY(${tilt.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
        el.style.zIndex = String(depthIndex(depth));
        el.style.opacity = ramp(emerge, 0.02, 0.45).toFixed(3);
        // Light falls off with distance. A black veil with a layer of its own:
        // a filter, or a variable read by a pseudo-element, would repaint the
        // (large) picture on every frame.
        const veil = el.lastElementChild as HTMLElement | null;
        if (veil) veil.style.opacity = (0.74 * ramp(1 - facing, 0.05, 1.7)).toFixed(3);
    });
}

/**
 * The front card's box once the ring has settled on it (emerge 1, a whole
 * `pos`), in px within the ring: no tilt or lean there, just the depth scale
 * layoutRing() gives it about its centre. `w`/`h` are the card's own size.
 */
export function frontRestRect(ring: Pick<RingLayout, "cam" | "cx" | "cy" | "height" | "radius">, w: number, h: number) {
    const at = projectOnDisc(ring.cam, ring.height, ring.radius, 0);
    const s = (ring.cam.distance - ring.radius) / at.depth;
    return { x: ring.cx + at.x - (w * s) / 2, y: ring.cy + at.y - (h * s) / 2, w: w * s, h: h * s };
}

/** Lays the front-slot box (see .orbit-front-slot) over a rect from frontRestRect(). */
export function placeSlot(slot: HTMLElement | null, rect: { x: number; y: number; w: number; h: number }) {
    if (!slot) return;
    slot.style.width = `${rect.w.toFixed(1)}px`;
    slot.style.height = `${rect.h.toFixed(1)}px`;
    slot.style.transform = `translate3d(${rect.x.toFixed(1)}px, ${rect.y.toFixed(1)}px, 0)`;
}
