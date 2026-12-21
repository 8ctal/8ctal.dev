import {
    BufferAttribute,
    BufferGeometry,
    Group,
    MathUtils,
    Mesh,
    PerspectiveCamera,
    Scene,
    ShaderMaterial,
    WebGLRenderer,
} from "three";

// Plain three.js in a .js file on purpose: @types/three isn't a dependency of
// this project, and one mesh pair with its own on-demand clock needs nothing
// from React Three Fiber.
//
// Axes, chosen so the rest pose is the view from above without any camera
// trickery: +y frontal lobe (screen up), -y occipital, +z top of the head
// (towards the viewer), x lateral. Only the left hemisphere is generated; the
// right one is the same geometry mirrored, with its own activation.

const SEGMENTS = 176;
const RINGS = 128;
const MAX_DPR = 1.5;

/** Deterministic, so the folds match the fallback still on every visit. */
const seededRandom = (seed) => () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
};

/** Classic gradient (Perlin) noise, roughly -0.8..0.8. */
const createNoise = (random) => {
    const table = Array.from({ length: 256 }, (_, index) => index);
    for (let i = 255; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [table[i], table[j]] = [table[j], table[i]];
    }
    const hash = (i) => table[i & 255];
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const lerp = (a, b, t) => a + (b - a) * t;
    const grad = (h, x, y, z) => {
        const u = (h & 15) < 8 ? x : y;
        const v = (h & 15) < 4 ? y : (h & 13) === 12 ? x : z;
        return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
    };
    return (x, y, z) => {
        const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
        const [fx, fy, fz] = [x - ix, y - iy, z - iz];
        const corner = (cx, cy, cz) => grad(hash(hash(hash(ix + cx) + iy + cy) + iz + cz), fx - cx, fy - cy, fz - cz);
        const [u, v] = [fade(fx), fade(fy)];
        const layer = (cz) => lerp(lerp(corner(0, 0, cz), corner(1, 0, cz), u), lerp(corner(0, 1, cz), corner(1, 1, cz), u), v);
        return lerp(layer(0), layer(1), fade(fz));
    };
};

const smoothstep = (a, b, value) => {
    const t = Math.min(1, Math.max(0, (value - a) / (b - a)));
    return t * t * (3 - 2 * t);
};

/**
 * Rounded ridges separated by narrow valleys: the zero crossings of a smooth
 * noise are long meandering lines, which is just what sulci look like, and
 * the distance to them gives each gyrus its tube-like profile.
 */
const fold = (value, width) => {
    const d = Math.min(1, Math.abs(value) / width);
    return 1 - (1 - d) ** 2.4;
};

const buildHemisphere = () => {
    const noise = createNoise(seededRandom(8));
    const count = 2 + (RINGS - 1) * SEGMENTS;
    const folded = new Float32Array(count * 3);
    const inflated = new Float32Array(count * 3);
    const depth = new Float32Array(count);
    let v = 0;

    const addVertex = (dx, dy, dz) => {
        // Fuller than an ellipsoid, like a real hemisphere seen from above.
        const boost = 1 / (Math.abs(dx) ** 2.5 + Math.abs(dy) ** 2.5 + Math.abs(dz) ** 2.5) ** (1 / 2.5);
        const [x, y, z] = [dx * boost, dy * boost, dz * boost];
        const lateral = Math.max(0, -x);

        // The medial wall is almost flat; the front is narrower than the back.
        const width = 0.97 * (1 - 0.2 * smoothstep(0, 1, y) - 0.1 * smoothstep(-0.55, -1, y));
        const px = x < 0 ? x * width : x * 0.1;
        const py = y * 1.12;
        // Flat underside, with the temporal lobe bulging low on the side.
        const temporal = Math.exp(-(((y - 0.1) / 0.5) ** 2)) * smoothstep(0.2, 0.9, lateral);
        const pz = (z > 0 ? z * 0.72 : z * 0.5) - 0.12 * temporal - 0.1 * y * y;

        const warpX = noise(px * 1.7 + 9, py * 1.7, pz * 1.7);
        const warpY = noise(px * 1.7, py * 1.7 + 17, pz * 1.7);
        const wx = px + warpX * 0.2;
        const wy = py + warpY * 0.2;
        const primary = fold(noise(wx * 1.9 + 0.3, wy * 1.9 + 0.4, pz * 1.9 + 0.5), 0.3);
        const secondary = fold(noise(wx * 2.9 + 31.4, wy * 2.9 + 0.2, pz * 2.9 + 0.7), 0.2);
        const height = Math.min(primary, 0.25 + 0.75 * secondary);
        const detail = noise(px * 7, py * 7, pz * 7) * 0.012;

        // Folds push along the outward direction, much less on the medial
        // wall so the two hemispheres can sit side by side.
        const amount = (height - 0.72) * (x > 0 ? 0.06 : 0.25) + detail;
        folded.set([px + (x < 0 ? dx : dx * 0.3) * amount, py + dy * amount, pz + dz * amount], v * 3);

        const round = 1.02;
        inflated.set([(x < 0 ? dx * 0.9 : dx * 0.22) * round, dy * 1.16 * round, dz * 0.74 * round], v * 3);
        depth[v] = height;
        v += 1;
    };

    // UV sphere with its poles on the x axis (the hidden medial wall and the
    // silhouette), and wrap-around indices so normals have no seam.
    addVertex(-1, 0, 0);
    for (let ring = 1; ring < RINGS; ring++) {
        const theta = (ring / RINGS) * Math.PI;
        for (let segment = 0; segment < SEGMENTS; segment++) {
            const phi = (segment / SEGMENTS) * Math.PI * 2;
            addVertex(-Math.cos(theta), Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi));
        }
    }
    addVertex(1, 0, 0);

    const index = [];
    const at = (ring, segment) => 1 + (ring - 1) * SEGMENTS + (segment % SEGMENTS);
    for (let segment = 0; segment < SEGMENTS; segment++) {
        index.push(0, at(1, segment + 1), at(1, segment));
        index.push(count - 1, at(RINGS - 1, segment), at(RINGS - 1, segment + 1));
        for (let ring = 1; ring < RINGS - 1; ring++) {
            const [a, b, c, d] = [at(ring, segment), at(ring, segment + 1), at(ring + 1, segment), at(ring + 1, segment + 1)];
            index.push(a, b, c, b, d, c);
        }
    }

    const geometry = new BufferGeometry();
    geometry.setIndex(index);
    // Two passes through computeVertexNormals: one per shape.
    geometry.setAttribute("position", new BufferAttribute(inflated, 3));
    geometry.computeVertexNormals();
    geometry.setAttribute("aInflated", geometry.getAttribute("position"));
    geometry.setAttribute("aInflatedNormal", geometry.getAttribute("normal"));
    geometry.deleteAttribute("normal");
    geometry.setAttribute("position", new BufferAttribute(folded, 3));
    geometry.computeVertexNormals();
    geometry.setAttribute("aHeight", new BufferAttribute(depth, 1));
    return geometry;
};

const vertexShader = /* glsl */ `
    attribute vec3 aInflated;
    attribute vec3 aInflatedNormal;
    attribute float aHeight;
    uniform float uInflate;
    uniform float uTime;
    uniform float uSide;
    uniform vec3 uDrive; // visual, auditory, language
    varying float vActivation;
    varying float vHeight;
    varying vec3 vNormal;
    varying vec3 vView;

    vec3 mod289(vec3 x) { return x - floor(x / 289.0) * 289.0; }
    vec4 mod289(vec4 x) { return x - floor(x / 289.0) * 289.0; }
    vec4 permute(vec4 x) { return mod289((x * 34.0 + 1.0) * x); }
    // Simplex noise, Ashima Arts / Ian McEwan (MIT).
    float snoise(vec3 v) {
        const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
        vec3 i = floor(v + dot(v, C.yyy));
        vec3 x0 = v - i + dot(i, C.xxx);
        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min(g.xyz, l.zxy);
        vec3 i2 = max(g.xyz, l.zxy);
        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy;
        vec3 x3 = x0 - 0.5;
        i = mod289(i);
        vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
        vec4 j = p - 49.0 * floor(p / 49.0);
        vec4 x_ = floor(j / 7.0);
        vec4 y_ = floor(j - 7.0 * x_);
        vec4 x = (x_ * 2.0 + 0.5) / 7.0 - 1.0;
        vec4 y = (y_ * 2.0 + 0.5) / 7.0 - 1.0;
        vec4 h = 1.0 - abs(x) - abs(y);
        vec4 b0 = vec4(x.xy, y.xy);
        vec4 b1 = vec4(x.zw, y.zw);
        vec4 s0 = floor(b0) * 2.0 + 1.0;
        vec4 s1 = floor(b1) * 2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));
        vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
        vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
        vec3 g0 = vec3(a0.xy, h.x);
        vec3 g1 = vec3(a0.zw, h.y);
        vec3 g2 = vec3(a1.xy, h.z);
        vec3 g3 = vec3(a1.zw, h.w);
        vec4 norm = 1.79284291400159 - 0.85373472095314 * vec4(dot(g0, g0), dot(g1, g1), dot(g2, g2), dot(g3, g3));
        g0 *= norm.x; g1 *= norm.y; g2 *= norm.z; g3 *= norm.w;
        vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
        m *= m;
        return 42.0 * dot(m * m, vec4(dot(g0, x0), dot(g1, x1), dot(g2, x2), dot(g3, x3)));
    }

    float region(vec3 p, vec3 center, float radius) {
        vec3 d = (p - center) / radius;
        return exp(-dot(d, d));
    }

    void main() {
        vec3 p = mix(position, aInflated, uInflate);
        // Activation lives on the cortex, so it is sampled at the folded
        // position in both shapes and simply travels with the surface.
        vec3 q = position + vec3(uSide * 3.0, 0.0, 0.0);
        float broad = snoise(q * 1.7 + vec3(0.0, uTime * 0.16, uTime * 0.1));
        float patches = snoise(q * vec3(5.2, 3.4, 5.2) + vec3(uTime * 0.12, 0.0, -uTime * 0.2));
        float fine = snoise(q * 10.0 + uTime * 0.25);
        float a = broad * 0.5 + patches * 0.52 + fine * 0.2 + 0.1;
        a += uDrive.x * 1.35 * region(position, vec3(-0.34, -1.0, 0.2), 0.58);
        a += uDrive.y * 0.95 * region(position, vec3(-0.85, -0.05, 0.0), 0.42);
        a += uDrive.z * (0.95 - uSide * 0.3) * region(position, vec3(-0.5, 0.62, 0.35), 0.4);
        a -= 0.45 * region(position, vec3(-0.75, -0.42, 0.35), 0.26);
        vActivation = a;
        vHeight = aHeight;

        vNormal = normalize(normalMatrix * mix(normal, aInflatedNormal, uInflate));
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        vView = -view.xyz;
        gl_Position = projectionMatrix * view;
    }
`;

const fragmentShader = /* glsl */ `
    precision highp float;
    uniform float uSulci;
    uniform float uInflate;
    varying float vActivation;
    varying float vHeight;
    varying vec3 vNormal;
    varying vec3 vView;

    // ColorBrewer RdBu, reversed: the usual map for signed brain responses.
    vec3 diverging(float t) {
        vec3 c = mix(vec3(0.02, 0.14, 0.32), vec3(0.13, 0.40, 0.67), smoothstep(-1.0, -0.62, t));
        c = mix(c, vec3(0.57, 0.77, 0.87), smoothstep(-0.62, -0.28, t));
        c = mix(c, vec3(0.94, 0.93, 0.92), smoothstep(-0.28, 0.0, t));
        c = mix(c, vec3(0.95, 0.65, 0.51), smoothstep(0.0, 0.3, t));
        c = mix(c, vec3(0.70, 0.10, 0.16), smoothstep(0.3, 0.66, t));
        return mix(c, vec3(0.42, 0.0, 0.11), smoothstep(0.66, 1.0, t));
    }

    void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(vView);
        vec3 light = normalize(vec3(-0.35, 0.45, 0.95));
        float diffuse = max(dot(n, light), 0.0);
        float facing = max(dot(n, v), 0.0);
        float shade = 0.24 + 0.62 * diffuse + 0.2 * facing;

        float open = smoothstep(0.1, 0.85, vHeight);
        // Folded: valleys are occluded. Inflated: they are only marked, as
        // darker patches on the smooth surface.
        float occlusion = mix(mix(0.62, 1.0, open), mix(0.6, 1.0, smoothstep(0.55, 0.7, vHeight)), uInflate);
        shade *= mix(mix(0.92, 1.0, open), occlusion, uSulci);

        vec3 color = diverging(clamp(vActivation, -1.0, 1.0)) * shade;
        color += 0.1 * pow(max(dot(reflect(-light, n), v), 0.0), 18.0);
        gl_FragColor = vec4(pow(color, vec3(0.94)), 1.0);
    }
`;

/**
 * Creates the brain inside `container` (which must be empty of canvases) and
 * returns its controls. It never schedules frames itself: the caller calls
 * `render(dt)` and stops when that returns false. Throws when WebGL is not
 * available.
 */
export function createBrainScene(container) {
    const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    const canvas = renderer.domElement;
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    container.appendChild(canvas);

    const scene = new Scene();
    const camera = new PerspectiveCamera(26, 1, 0.1, 30);
    const brain = new Group();
    scene.add(brain);

    const geometry = buildHemisphere();
    const shared = {
        uInflate: { value: 0 },
        uSulci: { value: 1 },
        uTime: { value: 0 },
        uDrive: { value: [0.9, 0.2, 0.2] },
    };
    const sides = [0, 1].map((side) => {
        const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, uSide: { value: side } } });
        const pivot = new Group();
        const mesh = new Mesh(geometry, material);
        mesh.scale.x = side ? -1 : 1;
        pivot.add(mesh);
        brain.add(pivot);
        return { pivot, material, sign: side ? 1 : -1 };
    });

    const target = { inflate: 0, open: 0, sulci: 1, yaw: 0, pitch: 0 };
    const current = { ...target };
    let sway = 0;

    const resize = () => {
        // The phone is scaled with a transform: measure what is really on
        // screen instead of the logical size.
        const rect = container.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
        renderer.setSize(rect.width, rect.height, false);
        camera.aspect = rect.width / rect.height;
        // Keep the 2.05-unit-wide brain inside the narrower dimension.
        const half = Math.tan(MathUtils.degToRad(camera.fov / 2));
        camera.position.z = Math.max(1.17 / half, 1.06 / (half * camera.aspect)) + 0.5;
        camera.updateProjectionMatrix();
    };
    resize();

    const render = (dt, instant = false) => {
        const ease = instant ? 1 : 1 - Math.exp(-dt * 7);
        let moving = false;
        for (const key of Object.keys(target)) {
            const distance = target[key] - current[key];
            if (Math.abs(distance) > 0.001) {
                current[key] += distance * ease;
                moving = !instant;
            } else {
                current[key] = target[key];
            }
        }
        shared.uInflate.value = current.inflate;
        shared.uSulci.value = current.sulci;
        brain.rotation.set(current.pitch, current.yaw + sway, 0);
        for (const { pivot, sign } of sides) {
            // "Open" turns each hemisphere outwards like the covers of a
            // book, showing the medial walls.
            pivot.position.x = sign * (0.055 + current.inflate * 0.12 + current.open * 0.3);
            pivot.rotation.y = sign * current.open * 0.95;
        }
        const zoom = 1 - current.open * 0.24 - current.inflate * 0.06;
        brain.scale.setScalar(zoom);
        renderer.render(scene, camera);
        return moving;
    };

    return {
        canvas,
        render,
        resize,
        setTarget: (values) => Object.assign(target, values),
        rotateBy: (yaw, pitch) => {
            target.yaw += yaw;
            target.pitch = Math.min(1.5, Math.max(-1.5, target.pitch + pitch));
        },
        resetView: () => {
            // Back the short way round, however many turns were made.
            current.yaw = Math.atan2(Math.sin(current.yaw), Math.cos(current.yaw));
            Object.assign(target, { yaw: 0, pitch: 0 });
        },
        setActivity: (time, drive, nextSway) => {
            shared.uTime.value = time;
            shared.uDrive.value = drive;
            sway = nextSway;
        },
        dispose: () => {
            geometry.dispose();
            sides.forEach(({ material }) => material.dispose());
            renderer.dispose();
            renderer.forceContextLoss();
            canvas.remove();
        },
    };
}
