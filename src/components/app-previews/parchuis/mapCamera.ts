/**
 * Camera state and projection maths for the campus map, with no three.js in
 * it: the DOM labels are projected with the very same numbers the WebGL camera
 * uses (world.js `applyCamera`), so both layers always line up.
 *
 * World units are metres. +x is east, +z is south, y is up.
 */
export interface Cam {
    /** Ground point the camera looks at. */
    x: number;
    z: number;
    /** Distance to that point. */
    d: number;
    /** Degrees: 0 looks straight down, 90 would look at the horizon. */
    p: number;
    /** Compass bearing in degrees: 0 has north at the top. */
    b: number;
    /** How far (px) the focus point sits above the middle of the screen, so it
     * clears whatever card or sheet covers the bottom. */
    oy: number;
}

export const VIEW_W = 390;
export const VIEW_H = 844;
export const FOV = 40;
const FOCAL = VIEW_H / 2 / Math.tan((FOV * Math.PI) / 360);

const LIMITS = { minD: 70, maxD: 1300, maxP: 80, x: [-430, 470], z: [-330, 720] } as const;

const RAD = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const clampCam = (c: Cam): Cam => {
    c.d = clamp(c.d, LIMITS.minD, LIMITS.maxD);
    c.p = clamp(c.p, 0, LIMITS.maxP);
    c.x = clamp(c.x, LIMITS.x[0], LIMITS.x[1]);
    c.z = clamp(c.z, LIMITS.z[0], LIMITS.z[1]);
    return c;
};

export const basis = (c: Cam) => {
    const sp = Math.sin(c.p * RAD);
    const cp = Math.cos(c.p * RAD);
    const fx = Math.sin(c.b * RAD);
    const fz = -Math.cos(c.b * RAD);
    return {
        pos: [c.x - fx * c.d * sp, c.d * cp, c.z - fz * c.d * sp] as const,
        right: [-fz, 0, fx] as const,
        up: [fx * cp, sp, fz * cp] as const,
        fwd: [fx * sp, -cp, fz * sp] as const,
    };
};
type Basis = ReturnType<typeof basis>;

/** World point to screen px. `depth` near 0 or below means it is behind the camera. */
export const project = (c: Cam, k: Basis, x: number, y: number, z: number) => {
    const rx = x - k.pos[0];
    const ry = y - k.pos[1];
    const rz = z - k.pos[2];
    const depth = rx * k.fwd[0] + ry * k.fwd[1] + rz * k.fwd[2];
    const inv = depth > 0.5 ? FOCAL / depth : 0;
    return {
        sx: VIEW_W / 2 + (rx * k.right[0] + rz * k.right[2]) * inv,
        sy: VIEW_H / 2 - c.oy - (rx * k.up[0] + ry * k.up[1] + rz * k.up[2]) * inv,
        depth,
    };
};

/** Screen y of the horizon (far above the screen when looking down). */
export const horizonY = (c: Cam) =>
    VIEW_H / 2 - c.oy - (FOCAL * Math.cos(c.p * RAD)) / Math.max(0.001, Math.sin(c.p * RAD));

/** Screen px to the ground. Points at or near the horizon are pulled down a
 * bit, or a small drag up there would throw the map kilometres away. */
export const unproject = (c: Cam, sx: number, sy: number): [number, number] => {
    const k = basis(c);
    const y = Math.max(sy, horizonY(c) + 90);
    const u = sx - VIEW_W / 2;
    const v = VIEW_H / 2 - c.oy - y;
    const dx = k.fwd[0] * FOCAL + k.right[0] * u + k.up[0] * v;
    const dy = k.fwd[1] * FOCAL + k.up[1] * v;
    const dz = k.fwd[2] * FOCAL + k.right[2] * u + k.up[2] * v;
    const t = -k.pos[1] / Math.min(dy, -0.01);
    return [k.pos[0] + dx * t, k.pos[2] + dz * t];
};

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

interface Flight {
    from: Cam;
    to: Cam;
    t: number;
    ms: number;
    /** Extra zoom-out in the middle, so long hops read as a flight. */
    hump: number;
}

/** Owns the camera: flights, inertia and smoothed zoom. `step` returns true
 * when something moved and a new frame is needed. */
export class CameraRig {
    cam: Cam;
    dirty = true;
    /** Reduced motion: every move lands at once. */
    instant = false;
    private flight: Flight | null = null;
    private vel: [number, number] = [0, 0];
    private zoom: { d: number; sx: number; sy: number } | null = null;

    constructor(start: Cam) {
        this.cam = { ...start };
    }

    stop() {
        this.flight = null;
        this.vel = [0, 0];
        this.zoom = null;
    }

    flyTo(target: Partial<Cam>, ms = 1500) {
        const from = { ...this.cam };
        const to = clampCam({ ...from, ...target });
        // Turn the short way round.
        to.b = from.b + ((((to.b - from.b) % 360) + 540) % 360) - 180;
        this.stop();
        if (this.instant) {
            this.cam = to;
        } else {
            const dist = Math.hypot(to.x - from.x, to.z - from.z);
            this.flight = { from, to, t: 0, ms, hump: Math.min(0.55, dist / (from.d + to.d) / 2.2) };
        }
        this.dirty = true;
    }

    /** Where the camera is heading, or already is. */
    get goal(): Cam {
        return this.flight?.to ?? this.cam;
    }

    panBy(dx: number, dz: number) {
        this.cam.x += dx;
        this.cam.z += dz;
        clampCam(this.cam);
        this.dirty = true;
    }

    fling(vx: number, vz: number) {
        if (!this.instant) this.vel = [vx, vz];
    }

    orbitBy(db: number, dp: number) {
        this.flight = null;
        this.cam.b += db;
        this.cam.p += dp;
        clampCam(this.cam);
        this.dirty = true;
    }

    /** Zoom keeping the ground under (sx, sy) still. */
    zoomAt(factor: number, sx: number, sy: number, smooth: boolean) {
        this.flight = null;
        const d = clamp((this.zoom?.d ?? this.cam.d) * factor, LIMITS.minD, LIMITS.maxD);
        if (smooth && !this.instant) {
            this.zoom = { d, sx, sy };
        } else {
            this.zoom = null;
            this.applyZoom(d, sx, sy);
        }
        this.dirty = true;
    }

    private applyZoom(d: number, sx: number, sy: number) {
        const a = unproject(this.cam, sx, sy);
        this.cam.d = d;
        const b = unproject(this.cam, sx, sy);
        this.cam.x += a[0] - b[0];
        this.cam.z += a[1] - b[1];
        clampCam(this.cam);
    }

    step(dt: number): boolean {
        const f = this.flight;
        if (f) {
            f.t = Math.min(1, f.t + dt / f.ms);
            const e = ease(f.t);
            const mix = (a: number, b: number) => a + (b - a) * e;
            this.cam = {
                x: mix(f.from.x, f.to.x),
                z: mix(f.from.z, f.to.z),
                d: Math.exp(mix(Math.log(f.from.d), Math.log(f.to.d)) + Math.sin(Math.PI * e) * f.hump),
                p: mix(f.from.p, f.to.p),
                b: mix(f.from.b, f.to.b),
                oy: mix(f.from.oy, f.to.oy),
            };
            if (f.t >= 1) this.flight = null;
            this.dirty = true;
        }
        if (this.zoom) {
            const { d, sx, sy } = this.zoom;
            const next = this.cam.d * (d / this.cam.d) ** (1 - Math.exp(-dt / 70));
            const done = Math.abs(next / d - 1) < 0.002;
            this.applyZoom(done ? d : next, sx, sy);
            if (done) this.zoom = null;
            this.dirty = true;
        }
        if (this.vel[0] || this.vel[1]) {
            this.panBy(this.vel[0] * dt, this.vel[1] * dt);
            const k = Math.exp(-dt / 220);
            this.vel = [this.vel[0] * k, this.vel[1] * k];
            if (Math.hypot(...this.vel) < this.cam.d * 0.00002) this.vel = [0, 0];
        }
        const moved = this.dirty;
        this.dirty = false;
        return moved;
    }
}

/** Start high above the city; MapScreen flies it down to the campus. */
export const START: Cam = { x: 20, z: 60, d: 1250, p: 8, b: 0, oy: 40 };
