// Everything that touches three.js for the campus map. Plain JS on purpose:
// this repo has no direct @types/three, so a .ts file could not import it.
//
// The whole city is flat colour with baked shading, like the real app's map:
// no lights, no shadow maps, no textures. It is a handful of draw calls:
// sky, ground, shadows, route, buildings, trees.
//
// The ground layers are coplanar, so they skip the depth buffer and rely on
// draw order (painter's algorithm) instead of tiny y offsets that would
// z-fight at the horizon.
//
// The layout is a hand-made schematic inspired by the campus, not map data.
import * as THREE from "three";

import { basis, FOV, horizonY, VIEW_H, VIEW_W } from "./mapCamera";

const MAP_THEMES = {
    dark: {
        land: "#22222c", road: "#3a3a47", roadMajor: "#46465a", hill: "#223127", hillAlt: "#1d2a23",
        park: "#24382c", campus: "#3f5d4a", campusEdge: "#8f93a8", lawn: "#48694f", field: "#4a7055", line: "#8fae98",
        plaza: "#3d5560", path: "#7f869c", lot: "#443d3a", lotLine: "#564e4a", water: "#1e5f6d", waterEdge: "#2f7b88", mark: "#8c8ca0",
        roof: "#303243", wallA: "#262b3f", wallB: "#161b2b", roofTop: "#3a3c4e", shadow: "#0a0f1e", shadowA: 0.42,
        trunk: "#231f24", leafA: "#2b4a35", leafB: "#1d3427", route: "#53d8ff",
        skyTop: "#123c6b", skyMid: "#29406b", skyLow: "#4a4967", fog: "#2b2d3c", stars: 1,
    },
    light: {
        land: "#a9a8b1", road: "#7d7f92", roadMajor: "#74778e", hill: "#7ba07d", hillAlt: "#6d9471",
        park: "#7fae81", campus: "#dfe5c6", campusEdge: "#9a9db0", lawn: "#cfdeb0", field: "#c3dba4", line: "#f5f8ea",
        plaza: "#c9dcd8", path: "#f6f4ee", lot: "#cbbd9f", lotLine: "#dccfb4", water: "#7fd0e6", waterEdge: "#a9e2ef", mark: "#e6e6ee",
        roof: "#f3eadf", wallA: "#e2d4c5", wallB: "#c8b8a8", roofTop: "#fbf5ec", shadow: "#56503f", shadowA: 0.2,
        trunk: "#8a7257", leafA: "#7fbf72", leafB: "#5da35c", route: "#1590e6",
        skyTop: "#6fa8e8", skyMid: "#a5c8ee", skyLow: "#e4ebee", fog: "#c9d2d2", stars: 0,
    },
};

/** Deterministic noise, so the trees do not move between mounts or themes. */
const rng = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
};

const CAMPUS = [
    [-312, 112], [-322, 20], [-306, -80], [-232, -160], [-150, -214], [-66, -204], [16, -180], [70, -150], [150, -158],
    [236, -148], [312, -58], [392, 34], [330, 92], [298, 112], [96, 112], [96, 224], [30, 224], [30, 112],
];

// [x, z, width, depth, height, rotation in degrees]
const BUILDINGS = [
    // Library: a long slab with two wings
    [-112, -34, 78, 30, 21], [-136, -62, 30, 30, 15], [-90, -62, 26, 30, 15],
    // Engineering row, south-west
    [-168, 66, 62, 26, 17], [-184, 34, 30, 40, 13], [-236, 74, 44, 30, 11], [-108, 78, 40, 34, 24], [-108, 40, 40, 20, 12],
    [-262, 34, 34, 28, 9], [-274, 78, 24, 26, 8],
    // Sciences, west
    [-206, -84, 46, 34, 14], [-250, -52, 30, 50, 11], [-206, -34, 34, 22, 9], [-168, -106, 26, 40, 12], [-262, -4, 26, 26, 9],
    [-226, 0, 30, 24, 12], [-176, -8, 22, 30, 10],
    // Around the main axis
    [-46, 74, 40, 46, 27], [-52, 34, 32, 22, 11], [46, -34, 50, 24, 12], [58, -8, 28, 18, 8], [104, -26, 34, 22, 11],
    [40, -66, 34, 20, 9], [112, -52, 22, 20, 9],
    // Dining halls and Casona La Perla
    [6, -122, 54, 24, 8, 8], [40, -132, 20, 30, 7, 8], [98, -122, 26, 16, 7], [90, -110, 12, 18, 6],
    // East side
    [286, 58, 40, 26, 12], [252, 74, 22, 22, 8], [322, 40, 26, 22, 9], [296, -10, 28, 18, 7, 24], [262, -108, 30, 18, 7, 20],
];
// Chamfered block of the auditorium
const AUDITORIUM = [
    [66, 48], [74, 34], [124, 34], [132, 48], [132, 80], [124, 90], [74, 90], [66, 80],
];

/** @type {[string, number][]} */
const CALLES = [["CALLE 10", 322], ["CALLE 11", 402], ["CALLE 12", 482], ["CALLE 13", 562], ["CALLE 14", 642], ["", 722], ["", 802], ["", 882], ["", 962]];
const CARRERAS = [-620, -520, -420, -320, -230, -140, -50, 63, 160, 250];
const ROUNDABOUT = [63, 322, 34];

/** Street names; the DOM label layer lays them along their street. */
export const STREET_LABELS = [
    { text: "CALLE 5", x: -272, z: -150, dx: 73, dz: -64 },
    { text: "CALLE 9", x: -150, z: 242, dx: 1, dz: 0 },
    { text: "CALLE 9", x: 210, z: 242, dx: 1, dz: 0 },
    ...CALLES.filter(([t]) => t).flatMap(([text, z]) => [
        { text, x: -185, z, dx: 1, dz: 0 },
        ...(z > 500 ? [{ text, x: 205, z, dx: 1, dz: 0 }] : []),
    ]),
    { text: "CARRERA 25", x: -230, z: 442, dx: 0, dz: 1 },
    { text: "CARRERA 26", x: -50, z: 442, dx: 0, dz: 1 },
    { text: "CARRERA 27", x: 63, z: 442, dx: 0, dz: 1 },
    { text: "CARRERA 30", x: 330, z: 520, dx: 0, dz: 1 },
];

const curve = (pts, n = 10) =>
    new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)))
        .getPoints(pts.length * n)
        .map((v) => [v.x, v.z]);

const turned = (x, z, deg, list) => {
    const c = Math.cos((deg * Math.PI) / 180);
    const s = Math.sin((deg * Math.PI) / 180);
    return list.map(([u, v]) => [x + u * c - v * s, z + u * s + v * c]);
};

const rect = (x, z, w, d, rot = 0) =>
    turned(x, z, rot, [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]);

const ring = (x, z, rx, rz = rx, n = 36) =>
    Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return [x + Math.cos(a) * rx, z + Math.sin(a) * rz];
    });

/** Rectangle with round ends, for running tracks. */
const capsule = (x, z, w, d, rot = 0) => {
    const r = d / 2;
    const arc = Array.from({ length: 13 }, (_, i) => (i / 12) * Math.PI);
    return turned(x, z, rot, [
        ...arc.map((a) => [w / 2 - r + Math.sin(a) * r, -Math.cos(a) * r]),
        ...arc.map((a) => [-w / 2 + r - Math.sin(a) * r, Math.cos(a) * r]),
    ]);
};

/** Collects coloured triangles; everything ends up in one BufferGeometry. */
class Mesher {
    pos = [];
    col = [];

    tri(a, b, c, ca, cb = ca, cc = ca) {
        this.pos.push(...a, ...b, ...c);
        for (const k of [ca, cb, cc]) this.col.push(k.r, k.g, k.b);
    }

    /** Filled polygon lying at height y. */
    poly(pts, color, y = 0) {
        const c = new THREE.Color(color);
        const v = pts.map(([x, z]) => new THREE.Vector2(x, z));
        for (const t of THREE.ShapeUtils.triangulateShape(v, [])) {
            this.tri(...t.map((i) => [pts[i][0], y, pts[i][1]]), c);
        }
    }

    /** Polyline of constant width with round joins. */
    line(pts, width, color, closed = false) {
        const c = new THREE.Color(color);
        const r = width / 2;
        const p = closed ? [...pts, pts[0]] : pts;
        for (let i = 0; i < p.length - 1; i++) {
            const [x0, z0] = p[i];
            const [x1, z1] = p[i + 1];
            const l = Math.hypot(x1 - x0, z1 - z0) || 1;
            const nx = (-(z1 - z0) / l) * r;
            const nz = ((x1 - x0) / l) * r;
            const a = [x0 + nx, 0, z0 + nz];
            const b = [x0 - nx, 0, z0 - nz];
            const d = [x1 + nx, 0, z1 + nz];
            const e = [x1 - nx, 0, z1 - nz];
            this.tri(a, b, d, c);
            this.tri(b, e, d, c);
            if (i > 0 || closed) this.dot(x0, z0, r, c);
        }
    }

    dot(x, z, r, c, n = 8) {
        const k = ring(x, z, r, r, n);
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            this.tri([x, 0, z], [k[i][0], 0, k[i][1]], [k[j][0], 0, k[j][1]], c);
        }
    }

    /** Extruded block, its walls darker towards the ground (cheap baked AO). */
    prism(pts, y0, y1, pal) {
        const lit = new THREE.Color(pal.wallA);
        const dim = new THREE.Color(pal.wallB);
        for (let i = 0; i < pts.length; i++) {
            const [ax, az] = pts[i];
            const [bx, bz] = pts[(i + 1) % pts.length];
            const l = Math.hypot(bx - ax, bz - az) || 1;
            // Sun from the south-west
            const k = THREE.MathUtils.clamp(0.5 + (((bz - az) / l) * -0.55 - ((bx - ax) / l) * 0.35) * 0.9, 0, 1);
            const top = dim.clone().lerp(lit, k);
            const bot = top.clone().multiplyScalar(0.72);
            const A = [ax, y0, az];
            const C = [bx, y1, bz];
            this.tri(A, [bx, y0, bz], C, bot, bot, top);
            this.tri(A, C, [ax, y1, az], bot, top, top);
        }
        this.poly(pts, pal.roof, y1);
    }

    build() {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
        g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
        return g;
    }
}

/** Convex hull (monotone chain), used for the shadows. */
const hull = (pts) => {
    const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (list) => {
        const h = [];
        for (const q of list) {
            while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
            h.push(q);
        }
        h.pop();
        return h;
    };
    return [...half(p), ...half([...p].reverse())];
};

/** Irregular rounded patch of vegetation. */
const blob = (x, z, r, seed, sx = 1) => {
    const next = rng(seed);
    const pts = Array.from({ length: 11 }, (_, i) => {
        const a = (i / 11) * Math.PI * 2;
        const k = r * (0.72 + next() * 0.5);
        return [x + Math.cos(a) * k * sx, z + Math.sin(a) * k];
    });
    return curve([...pts, pts[0]], 6).slice(0, -1);
};

function buildGround(t) {
    const g = new Mesher();
    const F = 9000;
    g.poly([[-F, -F], [F, -F], [F, F], [-F, F]], t.land);

    // Hills north and east, with their winding roads
    g.poly(blob(-330, -520, 260, 3, 1.3), t.hill);
    g.poly(blob(250, -480, 230, 9, 1.5), t.hill);
    g.poly(blob(-40, -900, 300, 5, 2), t.hillAlt);
    g.poly(blob(-1100, -700, 480, 12, 1.2), t.hill);
    g.poly(blob(1100, -620, 460, 15, 1.4), t.hillAlt);
    g.poly(blob(300, -1500, 520, 21, 2.4), t.hill);
    g.poly(blob(-1300, -1800, 600, 23, 2), t.hillAlt);
    g.poly(blob(1500, 300, 420, 27, 1), t.hill);
    g.poly(blob(-1300, 300, 300, 29, 0.9), t.hillAlt);
    for (const pts of [
        [[-322, 20], [-420, -90], [-400, -240], [-520, -380], [-470, -560], [-640, -760], [-600, -1000]],
        [[-150, -214], [-120, -290], [-190, -360], [-120, -430], [-10, -470], [-60, -600], [60, -720], [20, -900], [160, -1100]],
        [[70, -150], [90, -240], [40, -300], [130, -350], [240, -330], [330, -400], [300, -520], [440, -640], [420, -820]],
        [[236, -148], [330, -200], [420, -180], [520, -260], [660, -250], [720, -400], [900, -460]],
        [[392, 34], [480, 10], [560, -60], [700, -40], [820, -140], [1000, -120]],
        [[-120, -430], [-260, -420], [-330, -330], [-430, -330]],
        [[130, -350], [120, -440], [200, -500], [180, -620], [60, -720]],
        [[-600, -1000], [-300, -1060], [20, -900]],
        [[420, -820], [700, -900], [900, -1200]],
    ]) {
        g.line(curve(pts, 9), 8, t.road);
    }

    // City grid to the south
    for (const [, z] of CALLES) {
        g.line([[-1400, z], [z > 500 ? 1200 : 330, z]], z === 322 ? 17 : 10, z === 322 ? t.roadMajor : t.road);
    }
    for (const x of CARRERAS) {
        g.line([[x, x === 160 || x === 250 ? 562 : 242], [x, 1500]], x === 63 ? 19 : 10, x === 63 ? t.roadMajor : t.road);
    }
    for (const x of [450, 560, 680, 800]) g.line([[x, 562], [x, 1500]], 10, t.road);
    // West streets keep going past the campus
    for (const z of [60, 150]) g.line([[-1400, z - 30], [-330, z]], 9, t.road);
    for (const x of [-420, -520, -620]) g.line([[x, 242], [x + 20, -60]], 9, t.road);

    // Sports park, south-east
    g.poly([[110, 262], [300, 262], [322, 300], [322, 545], [84, 545], [84, 372], [104, 346]], t.park);
    g.poly(capsule(222, 420, 170, 104, 14), t.lotLine);
    g.poly(capsule(222, 420, 146, 80, 14), t.field);
    g.line(rect(222, 420, 92, 56, 14), 1.6, t.line, true);
    g.line(curve([[330, 242], [334, 420], [326, 560], [340, 800], [330, 1500]], 8), 14, t.roadMajor);

    // Calle 5 and Calle 9: the streets hugging the campus
    g.line(curve([[-340, 242], [-346, 20], [-326, -92], [-246, -178], [-156, -234], [-64, -224], [18, -200], [72, -170], [150, -178], [246, -166], [330, -68], [416, 36], [340, 112], [330, 242]], 10), 11, t.road);
    g.line([[-1400, 242], [335, 242]], 16, t.roadMajor);

    // School lots between the campus and Calle 9
    for (const [x0, x1] of [[-304, 22], [104, 300]]) {
        g.poly([[x0, 122], [x1, 122], [x1, 230], [x0, 230]], t.lot);
        for (let x = x0 + 46; x < x1 - 20; x += 62) g.line([[x, 132], [x, 220]], 1.4, t.lotLine);
        g.line([[x0 + 12, 176], [x1 - 12, 176]], 1.4, t.lotLine);
    }

    // Campus
    g.line(CAMPUS, 7, t.campusEdge, true);
    g.poly(CAMPUS, t.campus);
    g.poly(blob(-84, -160, 40, 33, 1.3), t.lawn);
    g.poly(blob(64, -124, 24, 35, 1.1), t.lawn);
    g.poly([[-20, -6], [78, 8], [60, 28], [-22, 26]], t.lawn);
    // Plazas: Plazoleta Che, the library forecourt and the main gate
    g.poly([[-24, 30], [58, 30], [58, 112], [-24, 112]], t.plaza);
    g.poly([[-160, -18], [-66, -18], [-66, 18], [-160, 18]], t.plaza);
    g.poly([[36, 116], [90, 116], [90, 206], [36, 206]], t.plaza);

    // Walkways
    for (const [pts, w] of [
        [[[63, 242], [63, 116], [10, 104], [8, 24], [2, -100], [-10, -178]], 9],
        [[[36, 112], [36, 30]], 5], [[[-300, 104], [58, 104], [300, 104]], 6],
        [[[-304, 20], [-150, 20], [8, 20], [140, 18], [150, 104]], 6],
        [[[-290, -70], [-150, -76], [0, -84], [146, -88]], 5],
        [[[-240, -150], [-150, -130], [-30, -146]], 4], [[[-150, 100], [-146, 20], [-150, -120]], 5], [[[-76, 100], [-72, 20], [-70, -84]], 5],
        [[[-234, 100], [-242, 20], [-228, -74]], 4], [[[150, 20], [154, -146]], 6], [[[150, 20], [250, 26], [340, 82]], 6],
        [[[232, 100], [234, 26]], 5], [[[154, -40], [140, -60], [146, -88]], 3], [[[-20, 112], [30, 60], [58, 40]], 3],
        [[[250, 26], [300, -36]], 5], [[[-118, -132], [-90, -178], [-40, -164]], 3],
    ]) {
        g.line(pts, w, t.path);
    }

    // Estadio 1 de Mayo, the south pitch and two courts
    g.poly(capsule(230, -64, 128, 74, 8), t.lot);
    g.poly(capsule(230, -64, 110, 56, 8), t.field);
    g.line(rect(230, -64, 70, 40, 8), 1.2, t.line, true);
    g.line([[232.8, -83.8], [227.2, -44.2]], 1.2, t.line);
    g.line(ring(230, -64, 7, 7, 18), 1, t.line, true);
    g.poly(rect(192, 58, 62, 40), t.field);
    g.line(rect(192, 58, 54, 32), 1, t.line, true);
    g.line([[192, 42], [192, 74]], 1, t.line);
    for (const z of [-126, -104]) {
        g.poly(rect(184, z, 28, 16), t.waterEdge);
        g.line(rect(184, z, 24, 12), 0.8, t.line, true);
    }

    // Turtle pond
    const pond = curve([[-44, -14], [-30, -26], [-12, -22], [-8, -8], [-20, 2], [-26, -4], [-40, 2], [-44, -14]], 8).slice(0, -1);
    g.line(pond, 5, t.waterEdge, true);
    g.poly(pond, t.water);

    // Roundabout on Calle 10 and the crossings around it
    const [rx, rz, rr] = ROUNDABOUT;
    g.poly(ring(rx, rz, rr + 9), t.roadMajor);
    g.poly(ring(rx, rz, rr - 8), t.park);
    g.line(ring(rx, rz, rr - 8), 1.6, t.mark, true);
    const zebra = (x, z, alongX) => {
        for (let i = -3; i <= 3; i++) {
            g.poly(alongX ? rect(x + i * 2.4, z, 1.2, 6) : rect(x, z + i * 2.4, 6, 1.2), t.mark);
        }
    };
    zebra(63, 262, true);
    zebra(63, 224, true);
    zebra(63, 376, true);
    zebra(4, 322, false);
    zebra(40, 242, false);
    for (const z of [402, 482, 562]) zebra(63, z + 16, true);
    return g.build();
}

function buildShadows(t) {
    const g = new Mesher();
    const cast = (pts, h) => g.poly(hull([...pts, ...pts.map(([x, z]) => [x + h * 0.75, z - h * 0.5])]), t.shadow);
    for (const [x, z, w, d, h, r] of BUILDINGS) cast(rect(x, z, w, d, r), h);
    cast(AUDITORIUM, 20);
    return g.build();
}

function buildBuildings(t) {
    const g = new Mesher();
    const penthouse = { ...t, roof: t.roofTop };
    for (const [x, z, w, d, h, r] of BUILDINGS) {
        g.prism(rect(x, z, w, d, r), 0, h, t);
        // A small plant room breaks up the big flat roofs
        if (w * d > 900) g.prism(rect(x - w * 0.2, z, w * 0.24, d * 0.4, r), h, h + 3, penthouse);
    }
    g.prism(AUDITORIUM, 0, 17, t);
    g.prism(rect(104, 58, 34, 34), 17, 23, penthouse);
    // Stands of the two stadiums
    g.prism(rect(236, -110, 74, 8, 8), 0, 7, t);
    g.prism(rect(206, 482, 92, 12, 14), 0, 10, t);
    g.prism(rect(238, 358, 92, 12, 14), 0, 10, t);
    // Coliseum
    g.prism(ring(150, 296, 30, 22, 18), 0, 13, t);
    // Schools
    for (const [x, z, w, d, h] of [[-250, 150, 70, 20, 9], [-60, 204, 90, 18, 8], [250, 150, 60, 22, 9], [146, 206, 50, 18, 8]]) {
        g.prism(rect(x, z, w, d), 0, h, t);
    }
    return g.build();
}

function treeSpots() {
    const r = rng(77);
    const out = [];
    const blocked = (x, z) =>
        BUILDINGS.some(([bx, bz, w, d]) => Math.abs(x - bx) < w / 2 + 4 && Math.abs(z - bz) < d / 2 + 4) ||
        (x > 60 && x < 138 && z > 28 && z < 96) ||
        Math.hypot((x + 26) / 26, (z + 12) / 21) < 1; // the pond
    const scatter = (x, z, sx, sz, n, s = 1) => {
        for (let i = 0; i < n; i++) {
            const px = x + (r() + r() - 1) * sx;
            const pz = z + (r() + r() - 1) * sz;
            if (!blocked(px, pz)) out.push([px, pz, s * (0.75 + r() * 0.6)]);
        }
    };
    scatter(-86, -160, 58, 34, 62, 1.15); // El Bosque
    scatter(64, -132, 30, 20, 16);
    scatter(-26, -34, 30, 16, 14);
    scatter(-10, 6, 40, 12, 10);
    scatter(-190, -130, 60, 20, 16);
    scatter(146, 60, 6, 40, 12);
    scatter(270, 30, 60, 20, 12);
    scatter(330, 20, 40, 40, 12);
    scatter(-290, 0, 14, 90, 16);
    for (let x = 74; x <= 130; x += 11) out.push([x, 97, 0.8 + r() * 0.3]);
    for (let z = 122; z <= 214; z += 15) out.push([42, z, 0.8], [84, z, 0.8]);
    for (let i = 0; i < 46; i++) {
        const e = i % 2 ? [100 + r() * 24, 372 + r() * 160] : [296 + r() * 20, 280 + r() * 250];
        out.push([...e, 0.8 + r() * 0.6]);
    }
    scatter(63, 322, 18, 18, 7, 0.8);
    return out;
}

function buildTree(t) {
    const pos = [];
    const col = [];
    const paint = (geo, color, under) => {
        const p = geo.attributes.position;
        const a = new THREE.Color(color);
        const b = new THREE.Color(under);
        geo.computeBoundingBox();
        const { min, max } = geo.boundingBox;
        for (let i = 0; i < p.count; i++) {
            const c = b.clone().lerp(a, (p.getY(i) - min.y) / (max.y - min.y));
            pos.push(p.getX(i), p.getY(i), p.getZ(i));
            col.push(c.r, c.g, c.b);
        }
        geo.dispose();
    };
    paint(new THREE.CylinderGeometry(0.35, 0.5, 4, 5, 1, true).toNonIndexed().translate(0, 2, 0), t.trunk, t.trunk);
    paint(new THREE.IcosahedronGeometry(2.9, 1).translate(0, 6, 0), t.leafA, t.leafB);
    paint(new THREE.IcosahedronGeometry(2.1, 1).translate(1.7, 8, 0.6), t.leafA, t.leafB);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    return g;
}

/** Full-screen gradient that starts at the projected horizon, plus stars. */
const skyMaterial = (t) =>
    new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        transparent: true,
        uniforms: {
            uTop: { value: new THREE.Color(t.skyTop) },
            uMid: { value: new THREE.Color(t.skyMid) },
            uLow: { value: new THREE.Color(t.skyLow) },
            uStars: { value: t.stars },
            uHorizon: { value: -1 },
            uBearing: { value: 0 },
        },
        vertexShader: `varying vec2 vPx; void main(){ vPx = vec2((position.x*.5+.5)*${VIEW_W}., (.5-position.y*.5)*${VIEW_H}.); gl_Position = vec4(position.xy, 1., 1.); }`,
        fragmentShader: `
            varying vec2 vPx; uniform vec3 uTop, uMid, uLow; uniform float uStars, uHorizon, uBearing;
            float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
            void main(){
                float up = max(0., uHorizon - vPx.y);
                vec3 c = mix(uLow, uMid, smoothstep(0., 90., up));
                c = mix(c, uTop, smoothstep(60., 380., up));
                vec2 q = vec2(vPx.x + uBearing * 14., up) / 26.;
                vec2 cell = floor(q);
                vec2 o = fract(q) - vec2(h(cell), h(cell + 7.));
                float s = step(.72, h(cell + 3.)) * smoothstep(.045, .0, length(o));
                c += uStars * s * smoothstep(30., 200., up) * .55;
                gl_FragColor = vec4(c, 1.);
                #include <colorspace_fragment>
            }`,
    });

/**
 * Builds the scene for one theme. Call `dispose()` when done with it.
 * @param {"dark" | "light"} themeName
 */
export function createWorld(themeName) {
    const t = MAP_THEMES[themeName];
    const root = new THREE.Group();
    const fog = new THREE.Fog(new THREE.Color(t.fog), 800, 4000);
    // Everything is flagged transparent so three.js keeps it all in one list
    // and `renderOrder` alone decides the order (opaque objects always go
    // first otherwise, which would put the ground shadows over the buildings).
    const flat = (extra) => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: true, ...extra });
    const onGround = { depthTest: false, depthWrite: false, side: THREE.DoubleSide };
    const add = (geo, mat, order) => {
        const m = new THREE.Mesh(geo, mat);
        m.renderOrder = order;
        m.frustumCulled = false;
        root.add(m);
        return m;
    };

    const sky = add(new THREE.PlaneGeometry(2, 2), skyMaterial(t), 0);
    add(buildGround(t), flat(onGround), 1);
    add(buildShadows(t), flat({ ...onGround, opacity: t.shadowA }), 2);
    const route = add(new THREE.BufferGeometry(), flat(onGround), 3);
    route.visible = false;
    add(buildBuildings(t), flat({ side: THREE.DoubleSide }), 4);

    const spots = treeSpots();
    const trees = new THREE.InstancedMesh(buildTree(t), flat(), spots.length);
    const m = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    spots.forEach(([x, z, s], i) => {
        turn.setFromAxisAngle(Y, i * 2.4);
        m.compose(new THREE.Vector3(x, 0, z), turn, new THREE.Vector3(s, s, s));
        trees.setMatrixAt(i, m);
    });
    trees.renderOrder = 5;
    trees.frustumCulled = false;
    root.add(trees);

    const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

    return {
        root,
        fog,
        /**
         * @param {any} camera three.js PerspectiveCamera
         * @param {import("./mapCamera").Cam} cam
         */
        applyCamera(camera, cam) {
            const k = basis(cam);
            camera.position.copy(V(k.pos));
            camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(k.right), V(k.up), V(k.fwd).negate()));
            camera.fov = FOV;
            camera.aspect = VIEW_W / VIEW_H;
            camera.near = Math.max(1, cam.d * 0.03);
            camera.far = 14000;
            camera.setViewOffset(VIEW_W, VIEW_H, 0, cam.oy, VIEW_W, VIEW_H);
            fog.near = cam.d * 1.5 + 250;
            fog.far = cam.d * 2.5 + 3400;
            sky.material.uniforms.uHorizon.value = horizonY(cam);
            sky.material.uniforms.uBearing.value = cam.b;
        },
        /**
         * Draws (or clears, with null) the glowing walking route.
         * @param {number[][] | null} points
         */
        setRoute(points) {
            route.geometry.dispose();
            route.visible = Boolean(points);
            if (!points) return;
            const g = new Mesher();
            g.line(points, 9, new THREE.Color(t.route).lerp(new THREE.Color(t.path), 0.55));
            g.line(points, 5, t.route);
            route.geometry = g.build();
        },
        dispose() {
            root.traverse((o) => {
                o.geometry?.dispose();
                o.material?.dispose();
                if (o.isInstancedMesh) o.dispose();
            });
        },
    };
}
