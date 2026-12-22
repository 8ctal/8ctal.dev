import * as React from "react"

/*
 * Glass Cube: a 2×2×2 cube of frosted glass standing on its corner above a round pedestal, lit from inside by soft
 * coloured light. Halves of it turn now and then; the camera flies around it by itself until someone drags, scrolls or
 * presses a key. Ray traced in one WebGL 2 shader (no three.js): exact hits on the eight small cubes, the glass's light
 * worked out per cube as a plain box, and a second pass that smooths only the pixels on edges. It keeps its frame rate
 * by lowering the resolution on a slow GPU, only when that really makes frames faster and never below 70%, and draws
 * nothing while it is off screen or the tab is hidden.
 *
 * Ported from ref_components/glass_cube (21st.dev, @vilqor). What this site added on top (first for Certifications,
 * now the harness chapter of AgenticSkills.jsx): every small cube is a "block" that can carry a logo. A block has its own light,
 * a logo printed on a light plate just under each of its faces (from one texture atlas built once per set of logos),
 * and can be highlighted (brighter, lifted a little outwards), dimmed (light down, logo faded) or emptied of its logo.
 * Because blocks now differ, a finished half turn is no longer invisible: the blocks that turned are moved to their
 * new places (`blockAt`), so a logo leaves with its block. Pointing at the picture is answered in JS with the same
 * geometry as the shader (`pickPlace`), and a block's rectangle on screen comes from the same camera (`projectPoint`).
 * The wheel only zooms once the visitor has pressed on the cube, and on touch screens a vertical drag scrolls the page.
 */

type Vec3 = [number, number, number]

/** One certificate on the cube: its logo, and the title shown while it is pointed at. */
export interface GlassCubeBlock {
  image: string
  label: string
  /** Light down and logo faded (the technology filter left it out). */
  dimmed?: boolean
  /** No logo for now (its details are open and the logo flew out of the block). */
  hidden?: boolean
}

/** What the page can ask of a mounted cube. */
export interface GlassCubeHandle {
  /** Where block `index` is on screen (client pixels), or null when it is not drawn. */
  blockRect: (index: number) => DOMRect | null
}

/** Ready colour sets: the light inside, from the bottom corner to the top one, and the glass. */
// (exported in the reference; kept to this file here so Fast Refresh keeps working)
const GLASS_CUBE_PALETTES = {
  fire: { light: ["#e6264d", "#ff4d33", "#ff8c26", "#ffcc4d"], glass: "#ffe6db" },
  blue: { light: ["#1a2acc", "#2140f0", "#3366ff", "#5c8cff"], glass: "#ccd6f5" },
  violet: { light: ["#3030ff", "#4a3cff", "#6a4cff", "#8c6cff"], glass: "#d9d6f5" },
  sunset: { light: ["#4057ff", "#b84df2", "#ff5c80", "#ff8f38"], glass: "#edd6ff" },
  ocean: { light: ["#3340e6", "#338cff", "#33d9f2", "#73ffbf"], glass: "#d6edff" },
  lavender: { light: ["#734dff", "#a659ff", "#d980ff", "#ff99d9"], glass: "#ebdbff" },
  aurora: { light: ["#8040ff", "#3380ff", "#1ae6b3", "#80ff66"], glass: "#dbf5f2" },
  ice: { light: ["#5a78ff", "#8fb4ff", "#cfe6ff", "#ffffff"], glass: "#e8f0ff" },
  // this site's: a cool blue light under Signal White glass (DESIGN.md), next to the hero's black hole
  signal: { light: ["#2445b8", "#3460e0", "#5b8ef5", "#9cc2ff"], glass: "#d9ecff" },
} as const satisfies Record<string, { light: readonly [string, string, string, string]; glass: string }>

export type GlassCubePalette = keyof typeof GLASS_CUBE_PALETTES

export interface GlassCubeProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  /** A ready colour set. Default "fire". */
  palette?: GlassCubePalette
  /** Your own light colours, bottom corner to top: overrides the palette's. */
  lightColors?: [string, string, string, string]
  /** Your own glass colour: overrides the palette's. */
  glassColor?: string
  /** 0 frosted, 1 clear. Default 0.52. */
  clarity?: number
  /** How bright the light inside is. Default 1.9. */
  glow?: number
  /** How strongly the light through the glass marks the pedestal, 0 to 1.6. Default 1. */
  shadow?: number
  /** Colour of that light: 0 the glass's, 1 the light inside's. Default 0.8. */
  shadowTint?: number
  /** The camera flies around and the halves turn. With reduced motion everything stays still. Default true. */
  autoplay?: boolean
  /** Drag, pinch, arrow keys, + / − and Home move the camera. Default true. */
  interactive?: boolean
  /** The mouse wheel zooms. Set false when the cube sits in a scrolling page. Default true. */
  wheelZoom?: boolean
  /** The light studio (default), the dark "dusk" one, or "auto" to follow the page's light or dark theme. */
  theme?: "light" | "dark" | "auto"
  /** Up to eight certificates; the remaining small cubes stay plain glass, unlit and not pointable. */
  blocks?: GlassCubeBlock[]
  /** A block highlighted from outside (the button row under the cube). */
  highlight?: number | null
  /** Turn the camera so this block faces it (keyboard focus on its button). */
  face?: number | null
  /** A block was clicked or tapped; `rect` is where it is on screen. */
  onPick?: (index: number, rect: DOMRect) => void
  /** The block under the pointer changed. */
  onHoverChange?: (index: number | null) => void
  /** WebGL 2 is missing or the shaders did not build. */
  onUnsupported?: () => void
  /** Frames stayed slower than ~30 a second for a few seconds even at the lowest resolution. */
  onSlow?: () => void
  /** Highest device pixel ratio drawn (phones: 1.5). Default: the screen's. */
  maxDpr?: number
  /** Side of the texture holding the light on the pedestal. Default 384; phones use less. */
  floorLightSize?: number
  /** Turns the site's reduced-motion setting into the reference's still mode. */
  reducedMotion?: boolean
  /** Screen-reader and hint texts, in the page's language. */
  labels?: { orbit: string; hint: string; failed: string }
  handleRef?: React.Ref<GlassCubeHandle>
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Shaders                                                                                                            */
/* ------------------------------------------------------------------------------------------------------------------ */

// shared by the picture and the light on the pedestal: the eight small cubes, a turning half, the light inside
const CUBE = /* glsl */ `
uniform vec3 uCube;
uniform mat3 uOrient;
uniform vec3 uMove;
uniform vec3 uColors[8];
uniform vec3 uLight;
uniform vec3 uGlowColors[8];
uniform float uGlowSize;
// how far each place's small cube is pushed out of the cube (a highlighted block lifts a little)
uniform vec3 uLift[8];
// Always 8. Every loop counts to it (or a fraction of it) instead of to a constant: Chrome on Windows turns the shader
// into Direct3D's HLSL, whose compiler unrolls every constant loop and inlines every call, and the reference took about
// 40 s to compile there (measured), the page frozen meanwhile. Loops it cannot unroll compile in a fraction of that.
uniform int uEight;

const float PITCH = 0.96;
const float HALF = 0.45;
const float ROUND = 0.04;
// 1.59 in the reference; a lifted block reaches further
const float REACH = 1.68;
const float IOR = 1.5;

int placeOf(vec3 cell) {
  return (cell.x > 0.0 ? 4 : 0) + (cell.y > 0.0 ? 2 : 0) + (cell.z > 0.0 ? 1 : 0);
}

vec3 turnAround(vec3 p, int axis, float angle) {
  float c = cos(angle), s = sin(angle);
  if (axis == 0) return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
  if (axis == 1) return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}

vec3 toCube(vec3 p) { return transpose(uOrient) * (p - uCube); }
vec3 toCubeDir(vec3 d) { return transpose(uOrient) * d; }
vec3 fromCube(vec3 p) { return uOrient * p + uCube; }
vec3 fromCubeDir(vec3 d) { return uOrient * d; }

float roundedBox(vec3 p) {
  vec3 q = abs(p) - vec3(HALF - ROUND);
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - ROUND;
}

vec3 boxNormal(vec3 p) {
  vec3 q = abs(p) - vec3(HALF - ROUND);
  vec3 m = max(q, 0.0);
  if (dot(m, m) > 1e-12) return normalize(m) * sign(p);
  if (q.x > q.y && q.x > q.z) return vec3(sign(p.x), 0.0, 0.0);
  return q.y > q.z ? vec3(0.0, sign(p.y), 0.0) : vec3(0.0, 0.0, sign(p.z));
}

vec3 halfCell(vec3 q) {
  return vec3(q.x < 0.0 ? -0.5 : 0.5, q.y < 0.0 ? -0.5 : 0.5, q.z < 0.0 ? -0.5 : 0.5);
}

// the nearest small cube's own frame at q, and whether it belongs to the turning half
vec3 ownFrame(vec3 q, out bool turned) {
  int axis = int(uMove.x + 0.5);
  bool moving = uMove.x > -0.5;
  vec3 cell = halfCell(q);
  if (moving) cell[axis] = -0.5 * uMove.y;
  vec3 local = q - cell * PITCH - uLift[placeOf(cell)];
  turned = false;
  if (moving) {
    vec3 r = turnAround(q, axis, -uMove.z);
    vec3 c = halfCell(r);
    c[axis] = 0.5 * uMove.y;
    vec3 other = r - c * PITCH - uLift[placeOf(c)];
    if (roundedBox(other) < roundedBox(local)) {
      local = other;
      turned = true;
    }
  }
  return local;
}

vec3 ownToCube(vec3 v, bool turned) {
  return turned ? turnAround(v, int(uMove.x + 0.5), uMove.z) : v;
}

// from inside a small cube (own frame) along d to its surface, as a plain box
float boxExit(vec3 l, vec3 d) {
  vec3 side = vec3(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0, d.z < 0.0 ? -1.0 : 1.0);
  vec3 t = (HALF - l * side) / max(abs(d), vec3(1e-6));
  return max(min(t.x, min(t.y, t.z)), 0.0);
}

// where a ray from outside enters one small cube (own frame): the box exactly, the rounded edges by a few steps
float enterCube(vec3 o, vec3 d) {
  vec3 side = vec3(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0, d.z < 0.0 ? -1.0 : 1.0);
  vec3 slow = max(abs(d), vec3(1e-6));
  vec3 near = (-HALF - o * side) / slow;
  vec3 far = (HALF - o * side) / slow;
  float enter = max(near.x, max(near.y, near.z));
  float leave = min(far.x, min(far.y, far.z));
  if (enter > leave || enter <= 0.0) return -1.0;
  vec3 p = abs(o + d * enter) - (HALF - ROUND);
  if ((p.x > 0.0 ? 1 : 0) + (p.y > 0.0 ? 1 : 0) + (p.z > 0.0 ? 1 : 0) < 2) return enter;
  float t = enter;
  for (int i = 0; i < uEight; i++) {
    float s = roundedBox(o + d * t);
    if (s < 0.0002) return t;
    t += s;
    if (t > leave) return -1.0;
  }
  return t;
}

// the first small cube along a ray (cube frame): its distance or -1, and its cell
float hitCube(vec3 o, vec3 d, out float id) {
  id = -1.0;
  float b = dot(o, d);
  if (b * b - dot(o, o) + REACH * REACH < 0.0) return -1.0;
  int axis = int(uMove.x + 0.5);
  bool moving = uMove.x > -0.5;
  vec3 turnedO = moving ? turnAround(o, axis, -uMove.z) : o;
  vec3 turnedD = moving ? turnAround(d, axis, -uMove.z) : d;
  float best = 1e9;
  for (int i = 0; i < uEight; i++) {
    vec3 cell = vec3(float(i / 4), float((i / 2) % 2), float(i % 2)) - 0.5;
    bool turning = moving && cell[axis] * uMove.y > 0.0;
    float t = enterCube((turning ? turnedO : o) - cell * PITCH - uLift[i], turning ? turnedD : d);
    if (t > 0.0 && t < best) {
      best = t;
      id = float(i);
    }
  }
  return id < 0.0 ? -1.0 : best;
}

vec3 glowPlace(int i) {
  return (vec3(float(i / 4), float((i / 2) % 2), float(i % 2)) - 0.5) * PITCH;
}

// the light inside: a soft glow in each of the eight places, which stay put while a half turns through them
vec3 innerLight(vec3 s) {
  vec3 e = vec3(0.0);
  float k = 0.5 / (uGlowSize * uGlowSize);
  for (int i = 0; i < uEight; i++) {
    vec3 d = s - glowPlace(i);
    e += uGlowColors[i] * exp(-dot(d, d) * k);
  }
  return e;
}
`

// the round pedestal, drawn analytically
const STAGE = /* glsl */ `
const float STAGE_TOP = -1.06;
const float STAGE_SHOULDER = STAGE_TOP - 0.05;
const float STAGE_HEEL = STAGE_TOP - 0.55;
const float STAGE_BOTTOM = STAGE_TOP - 0.575;
const float STAGE_RADIUS = 2.42;
const float STAGE_TOP_RADIUS = 2.354;
const float STAGE_BOTTOM_RADIUS = 2.384;
const float STAGE_FLOOR = STAGE_BOTTOM - 0.004;

uniform vec3 uStageLow;
uniform vec3 uStageHigh;
uniform vec3 uStageLine;
uniform vec3 uStageShade;

vec3 stageTopLight(vec3 p, vec3 color);

struct StageHit {
  float depth;
  vec3 normal;
  bool isTop;
};

void stageDisk(vec3 origin, vec3 direction, float height, float radius, bool top, inout StageHit hit) {
  if (abs(direction.y) < 0.00001) return;
  float t = (height - origin.y) / direction.y;
  if (t <= 0.0 || t >= hit.depth) return;
  vec2 point = origin.xz + t * direction.xz;
  if (dot(point, point) > radius * radius) return;
  hit = StageHit(t, vec3(0.0, top ? 1.0 : -1.0, 0.0), top);
}

void stageSideHit(vec3 origin, vec3 direction, float t, vec2 heights, float slope, inout StageHit hit) {
  if (t <= 0.0 || t >= hit.depth) return;
  vec3 p = origin + t * direction;
  if (p.y < heights.x || p.y > heights.y) return;
  vec2 outward = normalize(p.xz);
  hit = StageHit(t, normalize(vec3(outward.x, -slope, outward.y)), false);
}

void stageSide(vec3 origin, vec3 direction, vec2 heights, vec2 radii, inout StageHit hit) {
  float slope = (radii.y - radii.x) / (heights.y - heights.x);
  float base = radii.x + slope * (origin.y - heights.x);
  float change = slope * direction.y;
  float a = dot(direction.xz, direction.xz) - change * change;
  float b = dot(origin.xz, direction.xz) - base * change;
  float c = dot(origin.xz, origin.xz) - base * base;
  // the reference tried each root with its own call; here the roots go through one call in a loop (see uEight)
  vec2 roots;
  int count = 2;
  if (abs(a) < 0.00001) {
    if (abs(b) <= 0.00001) return;
    roots = vec2(-0.5 * c / b);
    count = 1;
  } else {
    float discriminant = b * b - a * c;
    if (discriminant < 0.0) return;
    float radical = sqrt(discriminant);
    float root = 1.0 / a;
    roots = vec2(-b - radical, -b + radical) * root;
  }
  for (int i = 0; i < count; i++) stageSideHit(origin, direction, i == 0 ? roots.x : roots.y, heights, slope, hit);
}

float stageBand(float distance, float halfWidth) {
  return 1.0 - smoothstep(0.28 * halfWidth, halfWidth, abs(distance));
}

vec3 stageFinish(vec3 p, vec3 normal, bool top) {
  const vec3 light = vec3(-0.48, 0.77, 0.42);
  float key = max(dot(normal, light), 0.0);
  float sky = max(normal.y, 0.0);
  float fill = clamp(0.80 - 0.12 * p.x + 0.03 * p.z, 0.34, 1.0);
  float lit = clamp(0.52 * key + 0.36 * sky + 0.22 * fill, 0.0, 1.0);
  vec3 color = mix(uStageLow, uStageHigh, lit);
  float foot = 1.0 - smoothstep(STAGE_BOTTOM, STAGE_HEEL + 0.034, p.y);
  color = mix(color, color * uStageShade, foot * 0.34);
  if (top) {
    float radius = length(p.xz);
    float groove = stageBand(radius - 2.249, 0.021);
    float outerLip = stageBand(radius - 2.270, 0.014);
    float axial = min(abs(p.x), abs(p.z));
    float ticks = stageBand(axial, 0.036) * smoothstep(2.065, 2.095, radius) * (1.0 - smoothstep(2.214, 2.245, radius));
    float indexSpan = step(0.0, p.z) * smoothstep(0.32, 0.37, p.x) * (1.0 - smoothstep(0.82, 0.87, p.x));
    float indexMark = stageBand(radius - 2.113, 0.056) * indexSpan;
    float indexLip = stageBand(radius - 2.155, 0.026) * indexSpan;
    color = mix(color, mix(uStageHigh, vec3(1.0), 0.45), 0.55 * outerLip + 0.28 * indexLip);
    color = mix(color, uStageLine, 0.20 * groove + 0.42 * ticks + 0.58 * indexMark);
    color = stageTopLight(p, color);
  }
  return color;
}

vec4 stageFloorShadow(vec3 origin, vec3 direction, out float depth) {
  depth = 100.0;
  if (direction.y >= -0.00001) return vec4(0.0);
  float t = (STAGE_FLOOR - origin.y) / direction.y;
  if (t <= 0.0) return vec4(0.0);
  vec2 p = origin.xz + t * direction.xz;
  float radius = length(p - vec2(0.18, -0.15));
  float skirt = 1.0 - smoothstep(2.24, 3.14, radius);
  float contact = 1.0 - smoothstep(2.40, 2.63, length(p));
  float alpha = 0.25 * skirt + 0.18 * contact;
  if (alpha <= 0.0) return vec4(0.0);
  depth = t;
  return vec4(uStageLine * 0.62 * alpha, alpha);
}

vec4 renderStage(vec3 origin, vec3 direction, out float depth) {
  StageHit hit = StageHit(100.0, vec3(0.0), false);
  stageDisk(origin, direction, STAGE_TOP, STAGE_TOP_RADIUS, true, hit);
  stageDisk(origin, direction, STAGE_BOTTOM, STAGE_BOTTOM_RADIUS, false, hit);
  // the three bands of the side (heights, radii), in a loop so stageSide is compiled once (see uEight)
  vec4 sides[3] = vec4[3](
    vec4(STAGE_SHOULDER, STAGE_TOP, STAGE_RADIUS, STAGE_TOP_RADIUS),
    vec4(STAGE_HEEL, STAGE_SHOULDER, STAGE_RADIUS, STAGE_RADIUS),
    vec4(STAGE_BOTTOM, STAGE_HEEL, STAGE_BOTTOM_RADIUS, STAGE_RADIUS));
  for (int s = 0; s < uEight / 2 - 1; s++) stageSide(origin, direction, sides[s].xy, sides[s].zw, hit);
  depth = hit.depth;
  if (depth < 100.0) return vec4(stageFinish(origin + direction * depth, hit.normal, hit.isTop), 1.0);
  return stageFloorShadow(origin, direction, depth);
}
`

// the picture: room, pedestal, floor and the glass; two passes (the second smooths the edges)
const VIEW = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

in vec2 vUv;
out vec4 fragColor;

uniform float uAspect;
uniform float uViewHeight;
uniform float uCameraDistance;
uniform float uYaw;
uniform float uPitch;
uniform vec3 uLookAt;
uniform sampler2D uFloorLight;
uniform float uLightExtent;
uniform float uLightScale;
uniform int uPass;
uniform sampler2D uDrawn;
uniform float uDark;
uniform vec3 uBackLow;
uniform vec3 uBackHigh;
uniform vec3 uStudioLow;
uniform vec3 uStudioHigh;
uniform vec3 uBand;
uniform vec3 uFloorColor;
uniform float uVignette;
uniform float uSpill;
uniform vec3 uHalo;
uniform vec3 uGlass;
uniform float uShadow;
uniform float uMilk;
// the logos: a 4×2 atlas of light plates, which tile each place's block shows (-1 none), how strongly, and the world's
// up in the cube's frame (so a logo stands upright on whichever face it is printed)
uniform sampler2D uAtlas;
uniform float uPlate[8];
uniform float uFade[8];
uniform vec3 uUp;

${CUBE}

${STAGE}

vec3 orbit(vec3 p, vec2 yaw, vec2 pitch) {
  vec3 q = vec3(p.x, pitch.x * p.y - pitch.y * p.z, pitch.y * p.y + pitch.x * p.z);
  return vec3(yaw.x * q.x + yaw.y * q.z, q.y, yaw.x * q.z - yaw.y * q.x);
}

vec3 background(vec3 d) {
  return mix(uBackLow, uBackHigh, smoothstep(-0.35, 0.55, d.y));
}

// the studio as the glass sees it (blur softens it)
vec3 studio(vec3 r, float blur) {
  vec3 c = mix(uStudioLow, uStudioHigh, smoothstep(-0.3 - 0.3 * blur, 0.55 + 0.3 * blur, r.y));
  float band = (0.45 - 0.22 * blur) * (1.0 - smoothstep(0.0, 0.16 + 0.4 * blur, abs(r.y + 0.04)));
  c = mix(c, uBand, band * (1.0 - uDark));
  float soft = 0.2 * blur;
  float glow = smoothstep(0.93 - soft, 0.97, dot(r, normalize(vec3(-0.6, 0.6, 0.5))));
  c += mix(1.3, 0.5, uDark) * (1.0 - 0.5 * blur) * glow;
  return c;
}

float softbox(vec3 r, vec3 c, vec3 up, vec2 size, float softness) {
  float facing = dot(r, c);
  if (facing <= 0.0) return 0.0;
  vec3 side = normalize(cross(up, c));
  vec3 top = cross(c, side);
  vec2 q = abs(vec2(dot(r, side), dot(r, top)) / facing);
  vec2 inside = 1.0 - smoothstep(size - softness, size, q);
  return inside.x * inside.y;
}

// the lamps the glass mirrors: warm and cool boxes behind, a white one above, a strip in front, the sun's sparkle
// (this site: the warm box is a cool white too, vec3(1.0, 0.8, 0.9) in the reference, whose pink rims read as a
// second colour next to the blue light)
vec3 lamps(vec3 r) {
  vec3 l = vec3(0.86, 0.92, 1.0) * 2.8 * softbox(r, normalize(vec3(-0.78, 0.4, -0.48)), vec3(0.0, 1.0, 0.0), vec2(0.45, 0.3), 0.1);
  l += vec3(0.74, 0.84, 1.0) * 2.4 * softbox(r, normalize(vec3(0.78, 0.4, -0.48)), vec3(0.0, 1.0, 0.0), vec2(0.45, 0.3), 0.1);
  l += vec3(1.0) * 1.8 * softbox(r, normalize(vec3(-0.2, 0.9, 0.38)), vec3(0.0, 0.0, -1.0), vec2(0.5, 0.36), 0.16);
  l += vec3(1.0, 0.92, 0.95) * 1.6 * softbox(r, normalize(vec3(0.1, 0.25, 0.97)), vec3(0.0, 1.0, 0.0), vec2(0.6, 0.1), 0.05);
  l += vec3(24.0 * pow(max(dot(r, uLight), 0.0), 1500.0));
  return l * (1.0 + 0.6 * uDark);
}

// where world() adds the cube's light (set by stageTopLight or world itself; see below)
vec4 glowAt;

// the cube's own light on the pedestal and the floor
vec3 glowOn(vec3 p) {
  vec3 e = vec3(0.0);
  for (int i = 0; i < uEight; i++) {
    vec3 v = fromCube(glowPlace(i)) - p;
    float d2 = dot(v, v);
    e += uGlowColors[i] * max(v.y, 0.0) * inversesqrt(d2) / (d2 + 1.2);
  }
  return e;
}

vec3 stageTopLight(vec3 p, vec3 color) {
  vec2 uv = p.xz / (2.0 * uLightExtent) + 0.5;
  vec2 texel = 1.0 / vec2(textureSize(uFloorLight, 0));
  vec3 light = textureLod(uFloorLight, uv, 0.0).rgb * 0.4;
  light += textureLod(uFloorLight, uv + vec2(texel.x, texel.y), 0.0).rgb * 0.15;
  light += textureLod(uFloorLight, uv + vec2(-texel.x, texel.y), 0.0).rgb * 0.15;
  light += textureLod(uFloorLight, uv + vec2(texel.x, -texel.y), 0.0).rgb * 0.15;
  light += textureLod(uFloorLight, uv + vec2(-texel.x, -texel.y), 0.0).rgb * 0.15;
  float direct = mix(0.45, 0.3, uDark) * uShadow;
  glowAt = vec4(p, 1.0);
  return color * (1.0 - direct + direct * light * uLightScale);
}

vec3 floorAt(vec3 p) {
  float r2 = dot(p.xz, p.xz);
  return uFloorColor * mix(0.8, 1.0, exp(-r2 / 30.0));
}

// The cube's light on the pedestal's top or on the floor: both added glowOn(p) * uSpill where they were drawn; here
// they only note the point and how much of it shows (glowAt, above), and world() adds it with one call (see uEight).

vec3 world(vec3 o, vec3 d) {
  glowAt = vec4(0.0);
  float depth;
  vec4 stage = renderStage(o, d, depth);
  vec3 color;
  if (stage.a > 0.999) color = stage.rgb;
  else {
    vec3 back = background(d) + uHalo * exp(-22.0 * (1.0 - dot(d, normalize(uCube - o))));
    float t = d.y < -0.0001 ? (STAGE_FLOOR - o.y) / d.y : -1.0;
    if (t > 0.0) {
      float far = smoothstep(24.0, 90.0, t);
      color = stage.rgb + (1.0 - stage.a) * mix(floorAt(o + d * t), back, far);
      glowAt = vec4(o + d * t, (1.0 - stage.a) * (1.0 - far));
    } else color = stage.rgb + (1.0 - stage.a) * back;
  }
  if (glowAt.w > 0.0) color += glowOn(glowAt.xyz) * uSpill * glowAt.w;
  return color;
}

vec3 roomInside(vec3 s, vec3 sun) {
  float depth = max(HALF - max(abs(s.x), max(abs(s.y), abs(s.z))), 0.0);
  float toSun = boxExit(s, sun);
  vec3 fill = 0.5 * pow(uGlass, vec3(depth * 1.5)) * exp(-1.1 * depth);
  vec3 lit = 0.9 * pow(uGlass, vec3(toSun * 1.5)) * exp(-1.1 * toSun);
  return (fill + lit) * mix(0.48, 0.3, uDark);
}

// the light inside one small cube at a point of its own frame: a rounded cube of light that turns with its small cube,
// in the colour of the light where that cube is
vec3 cubeGlow(vec3 l, vec3 color) {
  vec3 a = abs(l);
  a *= a;
  float r2 = pow(a.x * a.x * a.x + a.y * a.y * a.y + a.z * a.z * a.z, 1.0 / 3.0);
  return color * exp(-r2 * 0.5 / (uGlowSize * uGlowSize));
}

float edgeness(vec3 own) {
  return 1.0 - max(abs(own.x), max(abs(own.y), abs(own.z)));
}

// The logo on the face a ray enters: a square plate, the same on all six faces of a block (so it needs no record of
// how the block has been turned), standing upright: its up is the world's up laid onto the face. The cube stands on a
// corner, so that up runs along the face's diagonal and the plate sits in it as a diamond's inner square.
const float PLATE = 0.58;

vec4 plateOn(int place, vec3 own, vec3 ownNormal, bool turned) {
  float tile = uPlate[place];
  if (tile < -0.5) return vec4(0.0);
  vec3 a = abs(ownNormal);
  vec3 face = a.x > a.y && a.x > a.z ? vec3(sign(ownNormal.x), 0.0, 0.0)
    : a.y > a.z ? vec3(0.0, sign(ownNormal.y), 0.0) : vec3(0.0, 0.0, sign(ownNormal.z));
  vec3 up = turned ? turnAround(uUp, int(uMove.x + 0.5), -uMove.z) : uUp;
  vec3 v = normalize(up - dot(up, face) * face);
  vec3 u = cross(v, face);
  vec2 st = vec2(dot(own, u), dot(own, v)) / PLATE + 0.5;
  if (any(lessThan(st, vec2(0.0))) || any(greaterThan(st, vec2(1.0)))) return vec4(0.0);
  vec2 cell = vec2(mod(tile, 4.0), floor(tile / 4.0));
  // a little blur: printed under frosted glass, not on it
  vec4 c = textureLod(uAtlas, (cell + vec2(st.x, 1.0 - st.y)) / vec2(4.0, 2.0), 0.6);
  return vec4(c.rgb, c.a * uFade[place]);
}

// one small cube of glass: light inside it, what is behind bent through it, its far edges, and the lamps' gloss.
// What is behind is not looked up here: the colour returned is everything else, and \`behind\` says how much of the
// world along (\`nextO\`, \`nextD\`) to add, or of the studio's reflection when the light cannot leave (\`toWorld\` false).
// shade() then calls world() once for both cases (see uEight on why one call site matters).
vec3 glassCube(vec3 o, vec3 d, float t, float id, out vec3 behind, out vec3 nextO, out vec3 nextD, out bool toWorld) {
  vec3 p = o + d * t;
  bool turned;
  vec3 own = ownFrame(p, turned);
  vec3 ownNormal = boxNormal(own);
  vec3 n = ownToCube(ownNormal, turned);
  int axis = int(uMove.x + 0.5);
  vec3 inside = refract(d, n, 1.0 / IOR);
  vec3 ownInside = turned ? turnAround(inside, axis, -uMove.z) : inside;
  vec3 sunCube = toCubeDir(uLight);
  vec3 ownSun = turned ? turnAround(sunCube, axis, -uMove.z) : sunCube;
  vec3 q = p - n * 0.003;
  vec3 ownQ = own - ownNormal * 0.003;
  float chord = boxExit(ownQ, ownInside);
  // each block's own light (the reference mixed the eight places' lights at the cube's centre; here blocks differ, and
  // a block keeps its light while it turns: id is the place it turns from, which is the block's until the turn ends)
  int place = int(id + 0.5);
  vec3 glowColor = uGlowColors[place];
  float step = chord / 4.0;
  float scattered = 1.0 - exp(-uMilk * step);
  vec3 pass = pow(uGlass, vec3(step * 1.5)) * exp(-uMilk * step);
  vec3 seen = vec3(0.0);
  vec3 through = vec3(1.0);
  for (int i = 0; i < uEight / 2; i++) {
    float along = step * (float(i) + 0.5);
    seen += through * (scattered * roomInside(ownQ + ownInside * along, ownSun) * uGlass + cubeGlow(ownQ + ownInside * along, glowColor) * step);
    through *= pass;
  }
  vec3 far = q + inside * chord;
  vec3 ownFar = boxNormal(ownQ + ownInside * chord);
  vec3 nFar = ownToCube(ownFar, turned);
  vec3 leaving = refract(inside, -nFar, IOR);
  toWorld = dot(leaving, leaving) > 1e-6;
  nextO = fromCube(far + nFar * 0.004);
  nextD = toWorld ? fromCubeDir(leaving) : fromCubeDir(reflect(inside, nFar));
  behind = through * uGlass;
  seen += through * smoothstep(0.006, 0.03, edgeness(ownFar)) * mix(uGlass, vec3(1.0), 0.5) * 0.45;
  seen += smoothstep(0.0005, 0.004, edgeness(ownNormal)) * cubeGlow(own - ownNormal * 0.12, glowColor) * 0.35;
  // the logo's plate, just under the surface: it hides what is behind and takes a little of the block's light
  vec4 plate = plateOn(place, own, ownNormal, turned);
  if (plate.a > 0.0) {
    float lit = 0.58 + 0.22 * clamp(dot(glowColor, vec3(0.3, 0.5, 0.2)), 0.0, 1.0);
    vec3 printed = plate.rgb * lit + glowColor * 0.05;
    seen = mix(seen, printed, plate.a * 0.94);
    behind *= 1.0 - plate.a * 0.94;
  }
  vec3 r = fromCubeDir(reflect(d, n));
  float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(-d, n), 0.0, 1.0), 5.0);
  behind *= 1.0 - f;
  return mix(seen, studio(r, 0.0), f) + f * lamps(r);
}

vec3 shade(vec3 origin, vec3 direction) {
  vec3 o = toCube(origin);
  vec3 d = toCubeDir(direction);
  float id;
  float t = hitCube(o, d, id);
  if (t < 0.0) return world(origin, direction);
  vec3 behind;
  vec3 nextO;
  vec3 nextD;
  bool toWorld;
  vec3 seen = glassCube(o, d, t, id, behind, nextO, nextD, toWorld);
  return seen + behind * (toWorld ? world(nextO, nextD) : studio(nextD, 0.7));
}

vec3 render(vec2 uv) {
  vec2 screen = (uv - vec2(0.5, 0.45)) * vec2(uAspect, 1.0) * uViewHeight;
  vec2 yaw = vec2(cos(uYaw), sin(uYaw));
  vec2 pitch = vec2(cos(uPitch), sin(uPitch));
  vec3 origin = orbit(vec3(0.0, 0.0, uCameraDistance), yaw, pitch) + uLookAt;
  vec3 direction = normalize(orbit(vec3(screen, 0.0), yaw, pitch) + uLookAt - origin);
  vec3 color = shade(origin, direction);
  vec2 edge = (uv - vec2(0.5, 0.5)) * vec2(uAspect * 0.8, 1.0);
  color *= 1.0 - uVignette * smoothstep(0.3, 1.05, length(edge));
  color = color / (1.0 + 0.14 * max(color - 1.0, 0.0));
  return min(color, vec3(1.0));
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

// One call to render() in the whole program (the reference called it once for the picture and four times for the
// edges, and the HLSL compiler copies the ray tracer into every call): the first pass draws one sample through the
// loop below, the second pass four more on edge pixels only.
const vec2 EDGE_SAMPLES[4] = vec2[4](vec2(-0.125, -0.375), vec2(0.375, -0.125), vec2(0.125, 0.375), vec2(-0.375, 0.125));

void main() {
  vec3 sum = vec3(0.0);
  int samples = 1;
  float count = 1.0;
  vec2 texel = vec2(0.0);
  if (uPass == 1) {
    ivec2 size = textureSize(uDrawn, 0);
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec3 c = texelFetch(uDrawn, p, 0).rgb;
    float l0 = luma(c);
    float l1 = luma(texelFetch(uDrawn, clamp(p + ivec2(1, 0), ivec2(0), size - 1), 0).rgb);
    float l2 = luma(texelFetch(uDrawn, clamp(p - ivec2(1, 0), ivec2(0), size - 1), 0).rgb);
    float l3 = luma(texelFetch(uDrawn, clamp(p + ivec2(0, 1), ivec2(0), size - 1), 0).rgb);
    float l4 = luma(texelFetch(uDrawn, clamp(p - ivec2(0, 1), ivec2(0), size - 1), 0).rgb);
    float lo = min(l0, min(min(l1, l2), min(l3, l4)));
    float hi = max(l0, max(max(l1, l2), max(l3, l4)));
    if (hi - lo < 0.07) {
      fragColor = vec4(c, 1.0);
      return;
    }
    texel = 1.0 / vec2(size);
    sum = c;
    samples = uEight / 2;
    count = 5.0;
  }
  for (int k = 0; k < samples; k++) {
    vec2 offset = uPass == 1 ? EDGE_SAMPLES[k] : vec2(0.0);
    sum += render(vUv + offset * texel);
  }
  fragColor = vec4(sum / count, 1.0);
}
`

// the sun's light on the pedestal's top through the glass, a texel per spot, soft-edged
const FLOOR = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

in vec2 vUv;
out vec4 outColor;

uniform float uExtent;
uniform float uStageTop;
uniform float uScale;
uniform float uShadowTint;

${CUBE}

const int SAMPLES = 12;
const float SUN_SIZE = 0.045;
const float COLOUR = 1.7;

vec3 throughGlass(vec3 o, vec3 d) {
  vec3 tint = vec3(1.0);
  float crossed = 0.0;
  float bright = 1.0;
  for (int e = 0; e < uEight / 2 - 1; e++) {
    float id;
    float t = hitCube(o, d, id);
    if (t < 0.0) break;
    vec3 q = o + d * t;
    bool turned;
    vec3 own = ownFrame(q, turned);
    vec3 ownD = turned ? turnAround(d, int(uMove.x + 0.5), -uMove.z) : d;
    float chord = boxExit(own, ownD);
    vec3 glow = innerLight(q + d * (0.5 * chord));
    vec3 hue = glow / max(max(glow.r, glow.g), max(glow.b, 0.001));
    tint *= mix(pow(uColors[int(id + 0.5)], vec3(COLOUR)), mix(vec3(1.0), hue, 0.7), uShadowTint);
    crossed += 1.0;
    bright *= mix(0.78, 0.98, smoothstep(0.2, 0.9, chord / (2.0 * HALF)));
    o = q + d * (chord + 0.006);
  }
  if (crossed < 0.5) return vec3(1.0);
  return pow(tint, vec3(1.0 / crossed)) * bright;
}

void main() {
  vec2 xz = (vUv * 2.0 - 1.0) * uExtent;
  vec3 o = toCube(vec3(xz.x, uStageTop, xz.y));
  vec3 L = uLight;
  vec3 u = normalize(cross(L, vec3(0.0, 1.0, 0.0)));
  vec3 v = cross(L, u);
  float turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.0);
  for (int k = 0; k < SAMPLES * uEight / 8; k++) {
    float r = sqrt((float(k) + 0.5) / float(SAMPLES)) * SUN_SIZE;
    float a = float(k) * 2.39996 + turn;
    sum += throughGlass(o, toCubeDir(normalize(L + (u * cos(a) + v * sin(a)) * r)));
  }
  outColor = vec4(sum / float(SAMPLES) / uScale, 1.0);
}
`

const VERTEX = /* glsl */ `#version 300 es
out vec2 vUv;
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`

/* ------------------------------------------------------------------------------------------------------------------ */
/* Renderer                                                                                                           */
/* ------------------------------------------------------------------------------------------------------------------ */

interface Room {
  dark: number
  back: [Vec3, Vec3]
  floor: Vec3
  studio: [Vec3, Vec3]
  band: Vec3
  stage: [Vec3, Vec3, Vec3, Vec3]
  vignette: number
  spill: number
  halo: Vec3
}

const ROOMS: Record<"light" | "dark", Room> = {
  light: {
    dark: 0,
    back: [
      [0.79, 0.79, 0.797],
      [0.9, 0.9, 0.906],
    ],
    floor: [0.82, 0.82, 0.827],
    studio: [
      [0.72, 0.725, 0.74],
      [0.96, 0.962, 0.97],
    ],
    band: [0.5, 0.51, 0.56],
    stage: [
      [0.62, 0.62, 0.632],
      [0.82, 0.82, 0.828],
      [0.55, 0.55, 0.565],
      [0.74, 0.74, 0.76],
    ],
    vignette: 0.3,
    spill: 0.3,
    halo: [0, 0, 0],
  },
  // "Soft dusk": dark grey with a violet tint and a violet glow behind the cube, the glass staying light (the founder
  // found the black one «слишком черная» and chose this one on 30.11)
  // This site: the same dusk taken down to the page's own black (Ink #000, Void #0e0e10, Graphite #1c1c21) and
  // turned from violet to a cool blue, so the canvas has no visible edge on the section and the only colour is the
  // light inside the glass. The reference's values were back 0.14→0.25, floor 0.18, stage 0.19→0.36, halo violet.
  dark: {
    dark: 0.62,
    back: [
      [0.0, 0.0, 0.0],
      [0.012, 0.014, 0.02],
    ],
    floor: [0.004, 0.005, 0.008],
    studio: [
      [0.05, 0.06, 0.08],
      [0.36, 0.41, 0.5],
    ],
    band: [0.04, 0.045, 0.06],
    stage: [
      [0.035, 0.038, 0.048],
      [0.11, 0.12, 0.145],
      [0.05, 0.056, 0.07],
      [0.6, 0.64, 0.72],
    ],
    vignette: 0.5,
    spill: 0.3,
    halo: [0.012, 0.025, 0.055],
  },
}

interface Look {
  light: readonly [string, string, string, string]
  glass: string
  glow: number
  clarity: number
  shadow: number
  shadowTint: number
}

interface Frame {
  yaw: number
  pitch: number
  distance: number
  look: number
  centre: Vec3
  orient: Float32Array
  move: Vec3
}

const SUN: Vec3 = (() => {
  const raw: Vec3 = [-0.22, 1, -0.2]
  const length = Math.hypot(...raw)
  return raw.map((v) => v / length) as Vec3
})()
const LIGHT_EXTENT = 2.6
const STAGE_TOP = -1.06
const PIXEL_BUDGET = 5_000_000

function hexToRgb(value: string): Vec3 {
  const hex = value.replace("#", "")
  const full = hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex
  const n = Number.parseInt(full.slice(0, 6), 16)
  if (!Number.isFinite(n)) return [1, 1, 1]
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

function createRenderer(canvas: HTMLCanvasElement, LIGHT_SIZE = 384, maxDpr = Infinity) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" })
  if (!gl) return null

  // Compiling and linking are only started here; whether they worked is asked in poll(), once the GPU says they are
  // done. With KHR_parallel_shader_compile that question doesn't wait, so the page keeps scrolling while the GPU
  // process compiles (a few seconds on a weak Windows GPU, then cached by the browser); without it, poll() waits.
  const parallel = gl.getExtension("KHR_parallel_shader_compile")

  function compile(type: number, source: string) {
    const shader = gl!.createShader(type)!
    gl!.shaderSource(shader, source)
    gl!.compileShader(shader)
    return shader
  }

  function program(fragment: string) {
    const p = gl!.createProgram()!
    const fs = compile(gl!.FRAGMENT_SHADER, fragment)
    gl!.attachShader(p, compile(gl!.VERTEX_SHADER, VERTEX))
    gl!.attachShader(p, fs)
    gl!.linkProgram(p)
    const done = () => !parallel || gl!.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR)
    const failure = () =>
      gl!.getProgramParameter(p, gl!.LINK_STATUS) ? null : gl!.getShaderInfoLog(fs) || gl!.getProgramInfoLog(p) || "program"
    const cache = new Map<string, WebGLUniformLocation | null>()
    const at = (name: string) => {
      if (!cache.has(name)) cache.set(name, gl!.getUniformLocation(p, name))
      return cache.get(name)!
    }
    return { p, at, done, failure }
  }

  function texture(filter: number) {
    const t = gl!.createTexture()!
    gl!.bindTexture(gl!.TEXTURE_2D, t)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, filter)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, filter)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE)
    return t
  }

  const view = program(VIEW)
  const floor = program(FLOOR)
  let state: "compiling" | "ready" | "failed" = "compiling"
  // what was set before the programs were ready, applied once they are
  const waiting = new Map<string, () => void>()
  const whenReady = (key: string, apply: () => void) => {
    if (state === "ready") apply()
    else waiting.set(key, apply)
  }

  // the sun's light on the pedestal: half floats where the GPU can draw into them, otherwise bytes holding half of it
  gl.activeTexture(gl.TEXTURE0)
  const light = texture(gl.LINEAR)
  let lightScale = 1
  if (gl.getExtension("EXT_color_buffer_float")) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, LIGHT_SIZE, LIGHT_SIZE, 0, gl.RGBA, gl.HALF_FLOAT, null)
  } else {
    lightScale = 2
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, LIGHT_SIZE, LIGHT_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  }
  const lightTarget = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, lightTarget)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, light, 0)

  // the first pass's picture, which the second pass reads to smooth the edges
  gl.activeTexture(gl.TEXTURE1)
  const drawn = texture(gl.NEAREST)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  const drawnTarget = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, drawnTarget)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, drawn, 0)
  gl.bindTexture(gl.TEXTURE_2D, null)

  // the logos' atlas, on its own unit so it stays bound; empty (clear) until the logos have loaded
  gl.activeTexture(gl.TEXTURE2)
  const atlas = texture(gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  gl.generateMipmap(gl.TEXTURE_2D)

  gl.activeTexture(gl.TEXTURE0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)

  function setup() {
    for (const target of [view, floor]) {
      gl!.useProgram(target.p)
      gl!.uniform1i(target.at("uEight"), 8)
    }
    gl!.useProgram(view.p)
    gl!.uniform1i(view.at("uFloorLight"), 0)
    gl!.uniform1i(view.at("uDrawn"), 1)
    gl!.uniform1i(view.at("uAtlas"), 2)
    gl!.uniform1f(view.at("uLightExtent"), LIGHT_EXTENT)
    gl!.uniform1f(view.at("uLightScale"), lightScale)
    gl!.uniform3fv(view.at("uLight"), SUN)
    gl!.useProgram(floor.p)
    gl!.uniform1f(floor.at("uExtent"), LIGHT_EXTENT)
    gl!.uniform1f(floor.at("uStageTop"), STAGE_TOP)
    gl!.uniform1f(floor.at("uScale"), lightScale)
    gl!.uniform3fv(floor.at("uLight"), SUN)
  }

  /** "compiling" until the GPU has the programs, then "ready" (set up on the way) or "failed". */
  function poll() {
    if (state !== "compiling" || gl!.isContextLost()) return state
    if (!view.done() || !floor.done()) return state
    const failure = view.failure() ?? floor.failure()
    if (failure) {
      console.error("GlassCube: the shaders did not build on this GPU.", failure)
      state = "failed"
      return state
    }
    setup()
    state = "ready"
    waiting.forEach((apply) => apply())
    waiting.clear()
    resize()
    return state
  }

  gl.bindVertexArray(gl.createVertexArray())

  let quality = 1
  let viewHeight = 8.1

  function resize() {
    const width = Math.max(1, canvas.clientWidth)
    const height = Math.max(1, canvas.clientHeight)
    const scale = Math.min(window.devicePixelRatio || 1, maxDpr, Math.sqrt(PIXEL_BUDGET / (width * height))) * quality
    const w = Math.max(1, Math.floor(width * scale))
    const h = Math.max(1, Math.floor(height * scale))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      gl!.activeTexture(gl!.TEXTURE1)
      gl!.bindTexture(gl!.TEXTURE_2D, drawn)
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, w, h, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null)
      gl!.bindTexture(gl!.TEXTURE_2D, null)
      gl!.activeTexture(gl!.TEXTURE0)
    }
    const aspect = width / height
    viewHeight = Math.max(8.1, 8.4 / aspect)
    if (state !== "ready") return
    gl!.useProgram(view.p)
    gl!.uniform1f(view.at("uAspect"), aspect)
  }

  function setQuality(next: number) {
    if (Math.abs(next - quality) < 0.01) return
    quality = next
    resize()
  }

  function setRoom(room: Room) {
    whenReady("room", () => applyRoom(room))
  }
  function applyRoom(room: Room) {
    gl!.useProgram(view.p)
    gl!.uniform1f(view.at("uDark"), room.dark)
    gl!.uniform3fv(view.at("uBackLow"), room.back[0])
    gl!.uniform3fv(view.at("uBackHigh"), room.back[1])
    gl!.uniform3fv(view.at("uStudioLow"), room.studio[0])
    gl!.uniform3fv(view.at("uStudioHigh"), room.studio[1])
    gl!.uniform3fv(view.at("uBand"), room.band)
    gl!.uniform3fv(view.at("uFloorColor"), room.floor)
    gl!.uniform1f(view.at("uVignette"), room.vignette)
    gl!.uniform1f(view.at("uSpill"), room.spill)
    gl!.uniform3fv(view.at("uHalo"), room.halo)
    gl!.uniform3fv(view.at("uStageLow"), room.stage[0])
    gl!.uniform3fv(view.at("uStageHigh"), room.stage[1])
    gl!.uniform3fv(view.at("uStageLine"), room.stage[2])
    gl!.uniform3fv(view.at("uStageShade"), room.stage[3])
  }

  // the light colours themselves now come per block, every frame, through setBlocks
  const glassData = new Float32Array(24)
  function setLook(look: Look) {
    whenReady("look", () => applyLook(look))
  }
  function applyLook(look: Look) {
    const glass = hexToRgb(look.glass)
    for (let i = 0; i < 8; i++) glassData.set(glass, 3 * i)
    for (const target of [view, floor]) {
      gl!.useProgram(target.p)
      gl!.uniform1f(target.at("uGlowSize"), 0.25)
      gl!.uniform3fv(target.at("uColors"), glassData)
    }
    gl!.useProgram(view.p)
    gl!.uniform3fv(view.at("uGlass"), glass)
    gl!.uniform1f(view.at("uShadow"), look.shadow)
    gl!.uniform1f(view.at("uMilk"), 0.5 * 10 ** (1 - Math.min(1, Math.max(0, look.clarity))))
    gl!.useProgram(floor.p)
    gl!.uniform1f(floor.at("uShadowTint"), look.shadowTint)
  }

  function setCube(target: ReturnType<typeof program>, frame: Frame) {
    gl!.uniform3fv(target.at("uCube"), frame.centre)
    gl!.uniformMatrix3fv(target.at("uOrient"), false, frame.orient)
    gl!.uniform3fv(target.at("uMove"), frame.move)
  }

  function draw(frame: Frame) {
    if (state !== "ready" || gl!.isContextLost()) return
    // the sun's light on the pedestal
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, lightTarget)
    gl!.viewport(0, 0, LIGHT_SIZE, LIGHT_SIZE)
    gl!.useProgram(floor.p)
    setCube(floor, frame)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    // the picture, into a texture (not bound for reading while drawn into), then onto the screen with smooth edges
    gl!.viewport(0, 0, canvas.width, canvas.height)
    gl!.useProgram(view.p)
    setCube(view, frame)
    gl!.uniform1f(view.at("uYaw"), frame.yaw)
    gl!.uniform1f(view.at("uPitch"), frame.pitch)
    gl!.uniform1f(view.at("uCameraDistance"), frame.distance)
    gl!.uniform1f(view.at("uViewHeight"), (viewHeight * frame.distance) / 17.15)
    gl!.uniform3f(view.at("uLookAt"), 0, frame.look, 0)
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, light)
    gl!.activeTexture(gl!.TEXTURE1)
    gl!.bindTexture(gl!.TEXTURE_2D, null)
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, drawnTarget)
    gl!.uniform1i(view.at("uPass"), 0)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null)
    gl!.bindTexture(gl!.TEXTURE_2D, drawn)
    gl!.uniform1i(view.at("uPass"), 1)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    gl!.activeTexture(gl!.TEXTURE0)
  }

  // per place: its block's light, how far it is lifted, which atlas tile it shows and how strongly
  function setBlocks(glow: Float32Array, lift: Float32Array, plate: Float32Array, fade: Float32Array, up: Vec3) {
    if (state !== "ready" || gl!.isContextLost()) return
    for (const target of [view, floor]) {
      gl!.useProgram(target.p)
      gl!.uniform3fv(target.at("uGlowColors"), glow)
      gl!.uniform3fv(target.at("uLift"), lift)
    }
    gl!.useProgram(view.p)
    gl!.uniform1fv(view.at("uPlate"), plate)
    gl!.uniform1fv(view.at("uFade"), fade)
    gl!.uniform3fv(view.at("uUp"), up)
  }

  function setAtlas(source: HTMLCanvasElement) {
    if (gl!.isContextLost()) return
    gl!.activeTexture(gl!.TEXTURE2)
    gl!.bindTexture(gl!.TEXTURE_2D, atlas)
    gl!.pixelStorei(gl!.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, gl!.RGBA, gl!.UNSIGNED_BYTE, source)
    gl!.generateMipmap(gl!.TEXTURE_2D)
    gl!.activeTexture(gl!.TEXTURE0)
  }

  // Losing the context while the GPU is still compiling waits for the compile to end (seconds on a weak Windows GPU,
  // the page frozen meanwhile: measured with React's double mount in development). So a context still compiling is
  // let go only once it's done, asked every 200 ms without waiting.
  function dispose() {
    const lose = () => gl!.getExtension("WEBGL_lose_context")?.loseContext()
    if (state !== "compiling" || gl!.isContextLost()) return lose()
    state = "failed"
    const later = () => (view.done() && floor.done() ? lose() : window.setTimeout(later, 200))
    later()
  }

  return { draw, resize, setQuality, setRoom, setLook, setBlocks, setAtlas, dispose, poll, viewHeight: () => viewHeight }
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Motion: the cube's turns, its stance, the camera                                                                    */
/* ------------------------------------------------------------------------------------------------------------------ */

// standing on a corner: the cube's diagonal (1, 1, 1) turned to the vertical, then a slow turn around it
const ALIGN = (() => {
  const k = [-Math.SQRT1_2, 0, Math.SQRT1_2]
  const cos = 1 / Math.sqrt(3)
  const sin = Math.sqrt(2 / 3)
  const cross = [
    [0, -k[2], k[1]],
    [k[2], 0, -k[0]],
    [-k[1], k[0], 0],
  ]
  const m: number[] = []
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m.push((r === c ? cos : 0) + sin * cross[r][c] + (1 - cos) * k[r] * k[c])
  return m
})()

function orientation(spin: number, out: Float32Array) {
  const c = Math.cos(spin)
  const s = Math.sin(spin)
  const turn = [c, 0, s, 0, 1, 0, -s, 0, c]
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 3; col++) {
      let v = 0
      for (let k = 0; k < 3; k++) v += turn[r * 3 + k] * ALIGN[k * 3 + col]
      out[col * 3 + r] = v
    }
  }
  return out
}

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Move = { axis: number; side: number; dir: number } | { pause: number }

// two to four quarter turns in a row, a short breath; never the same half twice in a row
function turns() {
  const rand = seeded(11)
  const TURN = 0.55
  const GAP = 0.14
  const plan: Move[] = []
  let last: { axis: number; side: number } | null = null
  let current: Move | null = { pause: 2.4 }
  let clock = 0
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
  return (delta: number): Vec3 => {
    clock += delta
    if (!current) {
      if (!plan.length) {
        const count = 2 + Math.floor(rand() * 3)
        for (let i = 0; i < count; i++) {
          let move: { axis: number; side: number; dir: number }
          do move = { axis: Math.floor(rand() * 3), side: rand() < 0.5 ? -1 : 1, dir: rand() < 0.5 ? -1 : 1 }
          while (last && last.axis === move.axis && last.side === move.side)
          plan.push(move)
          last = move
        }
        plan.push({ pause: 0.8 + rand() * 0.7 })
      }
      current = plan.shift()!
      clock = 0
    }
    if ("pause" in current) {
      if (clock >= current.pause) current = null
      return [-1, 0, 0]
    }
    if (clock < TURN) return [current.axis, current.side, current.dir * (Math.PI / 2) * ease(clock / TURN)]
    if (clock >= TURN + GAP) current = null
    return [-1, 0, 0]
  }
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* The shader's geometry, again in JS: picking a block, a block on screen, where blocks go after a turn               */
/* ------------------------------------------------------------------------------------------------------------------ */

const PITCH = 0.96
const HALF = 0.45
const cellOf = (place: number): Vec3 => [(place >> 2) - 0.5, ((place >> 1) & 1) - 0.5, (place & 1) - 0.5]
const placeOf = (c: Vec3) => (c[0] > 0 ? 4 : 0) + (c[1] > 0 ? 2 : 0) + (c[2] > 0 ? 1 : 0)

function turnAround(p: Vec3, axis: number, angle: number): Vec3 {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  if (axis === 0) return [p[0], c * p[1] - s * p[2], s * p[1] + c * p[2]]
  if (axis === 1) return [c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]]
  return [c * p[0] - s * p[1], s * p[0] + c * p[1], p[2]]
}

// the shader's orbit(): pitch about x, then yaw about y
function orbitJs(p: Vec3, yaw: number, pitch: number): Vec3 {
  const [pc, ps, yc, ys] = [Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw)]
  const q: Vec3 = [p[0], pc * p[1] - ps * p[2], ps * p[1] + pc * p[2]]
  return [yc * q[0] + ys * q[2], q[1], yc * q[2] - ys * q[0]]
}

function unorbit(w: Vec3, yaw: number, pitch: number): Vec3 {
  const [pc, ps, yc, ys] = [Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw)]
  const q: Vec3 = [yc * w[0] - ys * w[2], w[1], ys * w[0] + yc * w[2]]
  return [q[0], pc * q[1] + ps * q[2], -ps * q[1] + pc * q[2]]
}

/** Everything the last picture was drawn with, so the pointer and the picture agree. */
interface Shot {
  yaw: number
  pitch: number
  distance: number
  look: number
  centre: Vec3
  orient: Float32Array
  move: Vec3
  lift: Float32Array
  aspect: number
  viewHeight: number
}

// uOrient is column-major: fromCube(p) = M p + centre, toCube(v) = Mᵀ (v − centre)
const fromCubeJs = (s: Shot, p: Vec3): Vec3 =>
  [0, 1, 2].map((r) => s.orient[r] * p[0] + s.orient[3 + r] * p[1] + s.orient[6 + r] * p[2] + s.centre[r]) as Vec3
const toCubeDirJs = (s: Shot, v: Vec3): Vec3 =>
  [0, 1, 2].map((c) => s.orient[c * 3] * v[0] + s.orient[c * 3 + 1] * v[1] + s.orient[c * 3 + 2] * v[2]) as Vec3

// the camera ray through a point of the canvas (uv from its bottom-left, as vUv), as render() builds it
function cameraRay(s: Shot, u: number, v: number): [Vec3, Vec3] {
  const vh = (s.viewHeight * s.distance) / WHOLE
  const screen: Vec3 = [(u - 0.5) * s.aspect * vh, (v - 0.45) * vh, 0]
  const look: Vec3 = [0, s.look, 0]
  const origin = orbitJs([0, 0, s.distance], s.yaw, s.pitch).map((x, i) => x + look[i]) as Vec3
  const onPlane = orbitJs(screen, s.yaw, s.pitch).map((x, i) => x + look[i]) as Vec3
  const d = onPlane.map((x, i) => x - origin[i]) as Vec3
  const l = Math.hypot(...d)
  return [origin, d.map((x) => x / l) as Vec3]
}

/** The place whose small cube a ray meets first (hitCube's boxes, without their rounded edges), or -1. */
function pickPlace(s: Shot, origin: Vec3, direction: Vec3): number {
  const o = toCubeDirJs(s, origin.map((x, i) => x - s.centre[i]) as Vec3)
  const d = toCubeDirJs(s, direction)
  const [axis, side, angle] = s.move
  const moving = axis > -0.5
  const tO = moving ? turnAround(o, axis, -angle) : o
  const tD = moving ? turnAround(d, axis, -angle) : d
  let best = Infinity
  let found = -1
  for (let i = 0; i < 8; i++) {
    const cell = cellOf(i)
    const turning = moving && cell[axis] * side > 0
    const ro = turning ? tO : o
    const rd = turning ? tD : d
    let enter = -Infinity
    let leave = Infinity
    for (let k = 0; k < 3; k++) {
      const local = ro[k] - cell[k] * PITCH - s.lift[3 * i + k]
      const slow = Math.abs(rd[k]) < 1e-6 ? 1e-6 : rd[k]
      const a = (-HALF - local) / slow
      const b = (HALF - local) / slow
      enter = Math.max(enter, Math.min(a, b))
      leave = Math.min(leave, Math.max(a, b))
    }
    if (enter <= leave && enter > 0 && enter < best) {
      best = enter
      found = i
    }
  }
  return found
}

/** A point of the world on the canvas, in client pixels. */
function projectPoint(s: Shot, p: Vec3, box: DOMRect): [number, number] | null {
  const c = unorbit([p[0], p[1] - s.look, p[2]], s.yaw, s.pitch)
  const ahead = s.distance - c[2]
  if (ahead <= 0.01) return null
  const vh = (s.viewHeight * s.distance) / WHOLE
  const u = (c[0] * s.distance) / ahead / (s.aspect * vh) + 0.5
  const v = (c[1] * s.distance) / ahead / vh + 0.45
  return [box.left + u * box.width, box.top + (1 - v) * box.height]
}

/** The screen rectangle around a place's small cube (its eight corners), in client pixels. */
function placeRect(s: Shot, place: number, box: DOMRect): DOMRect | null {
  const cell = cellOf(place)
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let k = 0; k < 8; k++) {
    const corner: Vec3 = [0, 1, 2].map(
      (a) => cell[a] * PITCH + s.lift[3 * place + a] + ((k >> a) & 1 ? HALF : -HALF)
    ) as Vec3
    const at = projectPoint(s, fromCubeJs(s, corner), box)
    if (!at) return null
    left = Math.min(left, at[0])
    right = Math.max(right, at[0])
    top = Math.min(top, at[1])
    bottom = Math.max(bottom, at[1])
  }
  return new DOMRect(left, top, right - left, bottom - top)
}

// A finished quarter turn: the half's small cubes now sit where the turn took them, so the blocks move with them.
// Geometry in the turning half is turned by +angle (hitCube turns the ray by −angle), so a cell c ends at R(angle)·c.
function afterTurn(blockAt: number[], axis: number, side: number, dir: number) {
  const next = [...blockAt]
  for (let place = 0; place < 8; place++) {
    const cell = cellOf(place)
    if (cell[axis] * side <= 0) continue
    next[placeOf(turnAround(cell, axis, (dir * Math.PI) / 2))] = blockAt[place]
  }
  for (let i = 0; i < 8; i++) blockAt[i] = next[i]
}

// The logos as one 4×2 atlas of 256 px tiles: each logo contained on a light Signal White plate with rounded corners,
// like CertificationGrid's tiles (logos come on mixed backgrounds). Clear around the plate.
const TILE = 256
async function buildAtlas(images: string[]): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas")
  canvas.width = TILE * 4
  canvas.height = TILE * 2
  const paint = canvas.getContext("2d")!
  const loaded = await Promise.all(
    images.slice(0, 8).map(
      (src) =>
        new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image()
          img.decoding = "async"
          img.onload = () => resolve(img)
          img.onerror = () => resolve(null)
          img.src = src
        })
    )
  )
  loaded.forEach((img, i) => {
    const x = (i % 4) * TILE
    const y = Math.floor(i / 4) * TILE
    const inset = 10
    const size = TILE - 2 * inset
    paint.fillStyle = "#d9ecff"
    paint.beginPath()
    paint.roundRect(x + inset, y + inset, size, size, 34)
    paint.fill()
    if (!img) return
    const room = size * 0.8
    const w = img.naturalWidth || room
    const h = img.naturalHeight || room
    const k = Math.min(room / w, room / h)
    paint.drawImage(img, x + TILE / 2 - (w * k) / 2, y + TILE / 2 - (h * k) / 2, w * k, h * k)
  })
  return canvas
}

// the page's theme: the shadcn .dark class, else the colour of its background, else the system setting
function pageIsDark(probe: HTMLElement) {
  if (document.documentElement.classList.contains("dark")) return true
  const color = getComputedStyle(probe).backgroundColor
  const paint = document.createElement("canvas").getContext("2d")
  if (paint && color && color !== "rgba(0, 0, 0, 0)" && color !== "transparent") {
    paint.fillStyle = color
    paint.fillRect(0, 0, 1, 1)
    const [r, g, b] = paint.getImageData(0, 0, 1, 1).data
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 110
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Component                                                                                                          */
/* ------------------------------------------------------------------------------------------------------------------ */

// look 1.1 in the reference, which leaves the pedestal under the frame (a card's cover); here the whole stand shows
const HERO = { distance: 9.2, look: 0.7 }
const WHOLE = 17.15
// 25 in the reference; further than this the logos are too small to read
const FAR = 16

// The place each block starts in (block i is the page's certificate i). Places are numbered as the shader's cells,
// x·4 + y·2 + z; standing on its corner, place 0 is the bottom and 7 the top. Certificates take the places seen best,
// the two spare blocks the bottom ones.
const HOME = [7, 6, 5, 3, 4, 2, 1, 0]
const levelOf = (place: number) => (place >> 2) + ((place >> 1) & 1) + (place & 1)

export function GlassCube({
  palette = "fire",
  lightColors,
  glassColor,
  clarity = 0.52,
  glow = 1.9,
  shadow = 1,
  shadowTint = 0.8,
  autoplay = true,
  interactive = true,
  wheelZoom = true,
  theme = "light",
  blocks = [],
  highlight = null,
  face = null,
  onPick,
  onHoverChange,
  onUnsupported,
  onSlow,
  maxDpr,
  floorLightSize,
  reducedMotion = false,
  labels,
  handleRef,
  className,
  style,
  "aria-label": ariaLabel = "Glass cube lit from inside, above a round pedestal",
  ...rest
}: GlassCubeProps) {
  const rootRef = React.useRef<HTMLDivElement>(null)
  const orbitRef = React.useRef<HTMLButtonElement>(null)
  const probeRef = React.useRef<HTMLSpanElement>(null)
  const labelRef = React.useRef<HTMLSpanElement>(null)
  const rendererRef = React.useRef<ReturnType<typeof createRenderer>>(null)
  const kickRef = React.useRef<() => void>(() => {})
  const faceKickRef = React.useRef<() => void>(() => {})
  const rectRef = React.useRef<(index: number) => DOMRect | null>(() => null)
  const [failed, setFailed] = React.useState(false)
  const hintId = React.useId()

  const base = GLASS_CUBE_PALETTES[palette] ?? GLASS_CUBE_PALETTES.fire
  const look: Look = {
    light: lightColors ?? base.light,
    glass: glassColor ?? base.glass,
    glow,
    clarity,
    shadow,
    shadowTint,
  }
  const lookKey = JSON.stringify(look)
  const lookRef = React.useRef(look)
  const options = React.useRef({ autoplay, interactive, wheelZoom, reducedMotion })
  // the blocks and what the page asks of them, read by the frame loop
  const blocksRef = React.useRef({ blocks, highlight, face })
  const callbacks = React.useRef({ onPick, onHoverChange, onUnsupported, onSlow })
  React.useLayoutEffect(() => {
    lookRef.current = look
    options.current = { autoplay, interactive, wheelZoom, reducedMotion }
    blocksRef.current = { blocks, highlight, face }
    callbacks.current = { onPick, onHoverChange, onUnsupported, onSlow }
  })
  const setup = React.useRef({ maxDpr, floorLightSize })

  React.useImperativeHandle(handleRef, () => ({ blockRect: (index: number) => rectRef.current(index) }), [])

  // the renderer and the motion live as long as the component; props reach them through refs
  React.useEffect(() => {
    const root = rootRef.current
    const orbit = orbitRef.current
    if (!root) return
    // a fresh canvas each time (a context once lost cannot be had again from the same canvas)
    const canvas = document.createElement("canvas")
    canvas.setAttribute("aria-hidden", "true")
    // hidden until the shaders are ready, then faded in
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .6s ease"
    root.prepend(canvas)
    const renderer = createRenderer(canvas, setup.current.floorLightSize, setup.current.maxDpr)
    if (!renderer) {
      canvas.remove()
      setFailed(true)
      callbacks.current.onUnsupported?.()
      return
    }
    rendererRef.current = renderer

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
    const still = () => reduced.matches || options.current.reducedMotion || !options.current.autoplay
    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
    const clampPitch = (v: number) => clamp(v, -0.6, 0.025)
    const clampDistance = (v: number) => clamp(v, HERO.distance, FAR)
    const front = { yaw: 0, pitch: -0.3, distance: HERO.distance }
    const pose = { ...front }
    const target = { ...front }
    const orient = new Float32Array(9)
    const nextTurn = turns()
    let move: Vec3 = [-1, 0, 0]
    let lastTurn: Vec3 | null = null
    let elapsed = 0
    // the first frame holds a moment (a card's cover is taken from the first seconds), then the camera flies
    const AUTO_AFTER = 3
    let idle = AUTO_AFTER - 1.6
    let flight = 0
    let flightClock = 0
    let frame = 0
    let previous: number | null = null
    let onScreen = true
    const framed = (() => {
      try {
        return window.self !== window.top
      } catch {
        return true
      }
    })()

    // The blocks. blockAt[place] is the block in that place; each block's light, logo and lift ease towards what the
    // page asks (highlighted, dimmed, hidden), and are written per place before every picture.
    const blockAt: number[] = []
    HOME.forEach((place, block) => (blockAt[place] = block))
    const level = new Float32Array(8)
    const fade = new Float32Array(8)
    const lift = new Float32Array(8)
    let first = true
    const glowU = new Float32Array(24)
    const liftU = new Float32Array(24)
    const plateU = new Float32Array(8)
    const fadeU = new Float32Array(8)
    let hovered: number | null = null
    const shown = () => hovered ?? blocksRef.current.highlight ?? null
    const holding = () => {
      const { blocks: list, highlight: lit, face: facing } = blocksRef.current
      return hovered !== null || lit != null || facing != null || list.some((b) => b.hidden) || pointers.size > 0
    }
    const blockTargets = (b: number) => {
      const block = blocksRef.current.blocks[b]
      if (!block || b >= 8) return [0, 0, 0]
      const lit = shown() === b
      return [block.dimmed ? 0.16 : lit ? 1.45 : 1, block.hidden ? 0 : block.dimmed ? 0.3 : 1, lit ? 0.055 : 0]
    }
    // eases the blocks' states; true while any is still on its way
    const easeBlocks = (delta: number) => {
      const k = first || still() ? 1 : 1 - Math.exp(-delta * 12)
      first = false
      let moving = false
      for (let b = 0; b < 8; b++) {
        const [l, f, h] = blockTargets(b)
        level[b] += (l - level[b]) * k
        fade[b] += (f - fade[b]) * k
        lift[b] += (h - lift[b]) * k
        if (Math.abs(l - level[b]) + Math.abs(f - fade[b]) + Math.abs(h - lift[b]) * 10 > 0.004) moving = true
      }
      return moving
    }
    const up: Vec3 = [0, 1, 0]
    const writeBlocks = () => {
      const ramp = lookRef.current.light.map(hexToRgb)
      const count = Math.min(8, blocksRef.current.blocks.length)
      for (let place = 0; place < 8; place++) {
        const b = blockAt[place]
        const colour = ramp[levelOf(HOME[b])]
        for (let c = 0; c < 3; c++) glowU[3 * place + c] = colour[c] * lookRef.current.glow * level[b]
        // outwards along the corner's diagonal
        const cell = cellOf(place)
        for (let c = 0; c < 3; c++) liftU[3 * place + c] = (cell[c] / 0.866) * lift[b]
        plateU[place] = b < count ? b : -1
        fadeU[place] = fade[b]
      }
      // the world's up in the cube's frame: Mᵀ·(0, 1, 0), the matrix's second row
      for (let c = 0; c < 3; c++) up[c] = orient[c * 3 + 1]
      renderer.setBlocks(glowU, liftU, plateU, fadeU, up)
    }

    const shot: Shot = {
      yaw: 0,
      pitch: 0,
      distance: HERO.distance,
      look: 0,
      centre: [0, 0, 0],
      orient,
      move,
      lift: liftU,
      aspect: 1,
      viewHeight: 8.1,
    }

    const render = () => {
      const close = clamp((WHOLE - pose.distance) / (WHOLE - HERO.distance), 0, 1)
      const moving = !still()
      shot.yaw = pose.yaw
      shot.pitch = pose.pitch
      shot.distance = pose.distance
      shot.look = HERO.look * close * (2 - close)
      shot.centre = [0, 1.39 + (moving ? 0.05 * Math.sin(elapsed * 0.6) : 0), 0]
      orientation(-0.72 + (moving ? 0.09 * elapsed : 0), orient)
      shot.move = move
      shot.aspect = Math.max(1, root.clientWidth) / Math.max(1, root.clientHeight)
      shot.viewHeight = renderer.viewHeight()
      writeBlocks()
      renderer.draw({
        yaw: shot.yaw,
        pitch: shot.pitch,
        distance: shot.distance,
        look: shot.look,
        centre: shot.centre,
        orient,
        move,
      })
      placeLabel()
    }

    // the block's title over it while it is pointed at or its button has focus (positioned in the root's own pixels,
    // so nothing is measured per frame)
    let labelFor: number | null = null
    const placeLabel = () => {
      const label = labelRef.current
      if (!label) return
      const index = shown()
      const block = index === null ? undefined : blocksRef.current.blocks[index]
      if (index === null || !block || block.hidden) {
        if (labelFor !== null) delete label.dataset.show
        labelFor = null
        return
      }
      if (labelFor !== index) {
        label.textContent = block.label
        label.dataset.show = ""
        labelFor = index
      }
      const rect = placeRect(shot, blockAt.indexOf(index), new DOMRect(0, 0, root.clientWidth, root.clientHeight))
      if (rect) label.style.transform = `translate3d(${rect.x + rect.width / 2}px, ${Math.max(8, rect.y - 10)}px, 0) translate(-50%, -100%)`
    }

    const blockRect = (index: number) => {
      const place = blockAt.indexOf(index)
      if (place < 0 || index >= blocksRef.current.blocks.length) return null
      return placeRect(shot, place, root.getBoundingClientRect())
    }
    rectRef.current = blockRect

    // aims the camera at a block: its side of the cube towards the camera, from a height that sees it
    let aimPending = false
    const aim = () => {
      aimPending = false
      const index = blocksRef.current.face
      if (index == null) return
      const place = blockAt.indexOf(index)
      if (place < 0) return
      const cell = cellOf(place)
      const at = fromCubeJs(shot, [cell[0] * PITCH, cell[1] * PITCH, cell[2] * PITCH])
      const x = at[0] - shot.centre[0]
      const y = at[1] - shot.centre[1]
      const z = at[2] - shot.centre[2]
      const azimuth = Math.atan2(x, z)
      target.yaw = pose.yaw + Math.atan2(Math.sin(azimuth - pose.yaw), Math.cos(azimuth - pose.yaw))
      target.pitch = clampPitch(-0.3 - 0.36 * (y / 0.83))
      target.distance = HERO.distance + 0.6
      touched()
      request()
    }
    faceKickRef.current = () => {
      aimPending = true
      request()
    }

    // Keeping the pace. When frames come slow for about a second, try fewer pixels; if frames do not get faster with
    // them (the page around is what is slow, as in some preview windows), go straight back and leave it for a while,
    // twice as long each time, so the picture never turns soft for nothing. Fast again for a few seconds: more pixels.
    // Never below 0.7.
    let quality = 1
    const recent: number[] = []
    let slowFor = 0
    let fastFor = 0
    let trial: { from: number; before: number; left: number; after: number[] } | null = null
    let calmUntil = 0
    let calmFor = 60
    let holdUntil = 0
    // This site: when the median frame stays over ~30 a second's budget for 3 s of drawing, the page is told
    // (onSlow) and swaps the cube for the plain grid. Phones only use it (Certifications.jsx).
    let tooSlowFor = 0
    let toldSlow = false
    const median = (values: number[]) => {
      const sorted = [...values].sort((a, b) => a - b)
      return sorted[Math.floor(sorted.length / 2)] ?? 0
    }
    const keepPace = (seconds: number, now: number) => {
      if (seconds > 0.25) return
      recent.push(seconds)
      if (recent.length > 30) recent.shift()
      if (callbacks.current.onSlow && !toldSlow && recent.length >= 20) {
        if (median(recent) > 1 / 26) tooSlowFor += seconds
        else tooSlowFor = Math.max(0, tooSlowFor - seconds)
        if (tooSlowFor > 3) {
          toldSlow = true
          callbacks.current.onSlow()
        }
      }
      if (trial) {
        trial.after.push(seconds)
        trial.left -= seconds
        if (trial.left > 0) return
        if (median(trial.after) > trial.before * 0.85) {
          quality = trial.from
          renderer.setQuality(quality)
          calmUntil = now + calmFor
          calmFor = Math.min(600, calmFor * 2)
        } else holdUntil = now + 30
        trial = null
        slowFor = 0
        fastFor = 0
        return
      }
      if (seconds > 1 / 45) {
        slowFor += seconds
        fastFor = 0
      } else {
        fastFor += seconds
        slowFor = Math.max(0, slowFor - seconds * 0.5)
      }
      if (slowFor > 1 && quality > 0.7 && now > calmUntil && recent.length >= 20) {
        trial = { from: quality, before: median(recent), left: 1.5, after: [] }
        quality = Math.max(0.7, quality * 0.8)
        renderer.setQuality(quality)
        slowFor = 0
      } else if (fastFor > 4 && quality < 1 && now > holdUntil) {
        quality = Math.min(1, quality * 1.1)
        renderer.setQuality(quality)
        fastFor = 0
      }
    }

    const pointers = new Map<number, { x: number; y: number }>()
    let drag: { id: number; x: number; y: number; width: number } | null = null
    let pinch: { span: number; distance: number } | null = null
    // where a press started, to tell a click on a block from a drag
    let press: { id: number; x: number; y: number; at: number; moved: number } | null = null
    // the mouse over the cube (no button down), re-picked as the picture moves under it
    let pointerAt: { x: number; y: number } | null = null
    // the wheel zooms only after a press on the cube, until the pointer leaves it (as ParchUIS's map)
    let engaged = false

    const pickAt = (clientX: number, clientY: number) => {
      const box = root.getBoundingClientRect()
      const [o, d] = cameraRay(shot, (clientX - box.left) / box.width, 1 - (clientY - box.top) / box.height)
      const place = pickPlace(shot, o, d)
      if (place < 0) return null
      const block = blockAt[place]
      return block < Math.min(8, blocksRef.current.blocks.length) ? block : null
    }
    const setHovered = (next: number | null) => {
      if (next === hovered) return
      hovered = next
      if (next === null) delete root.dataset.pointing
      else root.dataset.pointing = ""
      callbacks.current.onHoverChange?.(next)
      request()
    }

    const tick = (now: number) => {
      frame = 0
      if (document.hidden || !onScreen) return
      // still compiling: ask again next frame (the question doesn't wait), without counting the time
      const status = renderer.poll()
      if (status === "failed") {
        setFailed(true)
        callbacks.current.onUnsupported?.()
        return
      }
      if (status === "compiling") {
        previous = null
        frame = requestAnimationFrame(tick)
        return
      }
      if (canvas.style.opacity !== "1") {
        canvas.style.opacity = "1"
        renderer.resize()
      }
      // Inside a frame (a preview window such as 21st's, often under blurred bars) the page around has to put
      // together every picture drawn, and at 120 Hz that stutters: there, two pictures are never drawn less than
      // 10 ms apart (60 a second at 120 Hz, 72 at 144 Hz, every one at 60 or 90 Hz).
      if (framed && previous !== null && now - previous < 10) {
        frame = requestAnimationFrame(tick)
        return
      }
      const raw = previous === null ? null : (now - previous) / 1000
      const delta = raw === null ? 1 / 60 : Math.min(0.1, raw)
      previous = now
      if (raw !== null) keepPace(raw, now / 1000)
      const quiet = still()
      // a block pointed at, focused or open holds the cube still (a half already turning finishes its turn)
      const held = holding()
      if (aimPending) aim()
      if (!drag && !pinch) idle += delta
      flight = !quiet && !held && idle >= AUTO_AFTER ? Math.min(1, flight + delta / 1.5) : 0
      if (flight > 0) {
        flightClock += delta
        const w = flight * flight * (3 - 2 * flight)
        const k = 1 - Math.exp(-delta * 1.8 * w)
        target.yaw += 0.35 * w * delta
        target.pitch += (-0.27 + 0.14 * Math.sin(flightClock * 0.62 - 0.216) - target.pitch) * k
        // 15 ± 5 in the reference: this one stays close enough to read the logos
        target.distance += (10.8 + 1.4 * Math.sin(flightClock * 0.48 - Math.PI / 2) - target.distance) * k
      }
      const ease = quiet || drag ? 1 : 1 - Math.exp(-delta * 22)
      pose.yaw += (target.yaw - pose.yaw) * ease
      pose.pitch += (target.pitch - pose.pitch) * ease
      pose.distance += (target.distance - pose.distance) * (quiet || pinch ? 1 : 1 - Math.exp(-delta * 14))
      if (!quiet && (!held || move[0] > -0.5)) {
        if (!held) elapsed += delta
        move = nextTurn(delta)
      } else {
        move = [-1, 0, 0]
      }
      // a turn just ended: its blocks are in their new places now
      if (move[0] > -0.5) lastTurn = move
      else if (lastTurn) {
        afterTurn(blockAt, lastTurn[0], lastTurn[1], Math.sign(lastTurn[2]))
        lastTurn = null
        if (blocksRef.current.face != null) aimPending = true
      }
      const blocksMoving = easeBlocks(delta)
      render()
      if (pointerAt && !drag && !pinch) setHovered(pickAt(pointerAt.x, pointerAt.y))
      const settling = Math.abs(target.yaw - pose.yaw) + Math.abs(target.pitch - pose.pitch) > 0.0005 || Math.abs(target.distance - pose.distance) > 0.002
      if ((!quiet && (!held || move[0] > -0.5 || flight > 0)) || settling || blocksMoving || aimPending) request()
      else previous = null
    }
    const request = () => {
      if (!frame && !document.hidden && onScreen) frame = requestAnimationFrame(tick)
    }
    kickRef.current = request
    const touched = () => {
      idle = 0
      flight = 0
    }

    // theme: follows the page unless set
    const applyRoom = () => {
      const mode = root.dataset.theme
      const dark = mode === "dark" || (mode !== "light" && probeRef.current !== null && pageIsDark(probeRef.current))
      renderer.setRoom(dark ? ROOMS.dark : ROOMS.light)
      request()
    }
    const themeWatch = new MutationObserver(applyRoom)
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] })
    const scheme = window.matchMedia("(prefers-color-scheme: dark)")
    scheme.addEventListener("change", applyRoom)
    root.addEventListener("glasscube:theme", applyRoom)

    const sizeWatch = new ResizeObserver(() => {
      renderer.resize()
      render()
    })
    sizeWatch.observe(root)
    const sight = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      previous = null
      if (onScreen) request()
      else {
        engaged = false
        if (frame) {
          cancelAnimationFrame(frame)
          frame = 0
        }
      }
    })
    sight.observe(root)
    const onVisibility = () => {
      previous = null
      if (!document.hidden) request()
    }
    document.addEventListener("visibilitychange", onVisibility)
    reduced.addEventListener("change", request)

    // camera by hand: one pointer turns it, two pinch to zoom; wheel, keys
    const span = () => {
      const [a, b] = [...pointers.values()]
      return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
    }
    const startDrag = (id: number, x: number, y: number) => {
      drag = { id, x, y, width: clamp(root.clientWidth * 0.76, 320, 760) }
      root.dataset.dragging = ""
    }
    const finish = (event?: PointerEvent) => {
      if (event && !pointers.has(event.pointerId)) return
      for (const id of event ? [event.pointerId] : [...pointers.keys()]) {
        pointers.delete(id)
        if (orbit?.hasPointerCapture(id)) orbit.releasePointerCapture(id)
      }
      pose.yaw = target.yaw
      pose.pitch = target.pitch
      drag = null
      pinch = null
      if (pointers.size === 1) {
        const [[id, point]] = pointers
        startDrag(id, point.x, point.y)
      } else delete root.dataset.dragging
      request()
    }
    const onDown = (event: PointerEvent) => {
      if (!options.current.interactive || event.button !== 0 || pointers.size >= 2 || !orbit) return
      engaged = true
      press = pointers.size === 0 ? { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, moved: 0 } : null
      touched()
      orbit.setPointerCapture(event.pointerId)
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pointers.size === 1) {
        target.yaw = pose.yaw
        target.pitch = pose.pitch
        startDrag(event.pointerId, event.clientX, event.clientY)
      } else {
        drag = null
        pinch = { span: span(), distance: target.distance }
      }
      request()
    }
    const onMove = (event: PointerEvent) => {
      const point = pointers.get(event.pointerId)
      if (!point) {
        // a mouse moving over the cube with no button down: which block is under it
        if (event.pointerType === "mouse") {
          pointerAt = { x: event.clientX, y: event.clientY }
          setHovered(pickAt(event.clientX, event.clientY))
        }
        return
      }
      if (press && press.id === event.pointerId) press.moved = Math.max(press.moved, Math.hypot(event.clientX - press.x, event.clientY - press.y))
      point.x = event.clientX
      point.y = event.clientY
      idle = 0
      if (pinch) {
        target.distance = clampDistance((pinch.distance * pinch.span) / span())
        request()
        return
      }
      if (!drag || event.pointerId !== drag.id) return
      target.yaw += ((event.clientX - drag.x) * 2 * Math.PI) / drag.width
      // on a touch screen a vertical drag scrolls the page (touch-action: pan-y), so only the mouse tilts
      if (event.pointerType === "mouse") target.pitch = clampPitch(target.pitch + (event.clientY - drag.y) * 0.008)
      drag.x = event.clientX
      drag.y = event.clientY
      request()
    }
    // A press that hardly moved is a click on whatever block is under it. The block is picked on release, but told on
    // the click that follows: after a tap, the browser's click lands on whatever is under the finger by then, and a
    // sheet opened on pointerup would be under it and close at once.
    let picked: number | null = null
    const onUp = (event: PointerEvent) => {
      const p = press
      picked = null
      if (!p || p.id !== event.pointerId) return
      press = null
      if (p.moved > 8 || event.timeStamp - p.at > 700) return
      picked = pickAt(event.clientX, event.clientY)
    }
    const onClick = () => {
      const block = picked
      picked = null
      if (block === null) return
      const rect = blockRect(block)
      if (rect) callbacks.current.onPick?.(block, rect)
    }
    const onCancel = () => {
      press = null
    }
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return
      pointerAt = null
      engaged = false
      setHovered(null)
    }
    const onKey = (event: KeyboardEvent) => {
      if (!options.current.interactive || drag || event.altKey || event.ctrlKey || event.metaKey) return
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-0.3, 0], ArrowRight: [0.3, 0], ArrowUp: [0, -0.17], ArrowDown: [0, 0.17] }
      if (event.key === "Home") {
        pose.yaw = Math.atan2(Math.sin(pose.yaw), Math.cos(pose.yaw))
        Object.assign(target, front)
      } else if (["+", "=", "-", "_"].includes(event.key)) {
        const closer = event.key === "+" || event.key === "="
        target.distance = clampDistance(target.distance * (closer ? 1 / 1.15 : 1.15))
      } else if (arrows[event.key]) {
        target.yaw += arrows[event.key][0]
        target.pitch = clampPitch(target.pitch + arrows[event.key][1])
      } else return
      event.preventDefault()
      touched()
      request()
    }
    const onWheel = (event: WheelEvent) => {
      // never take the page's scrolling from someone just passing by: only after a press on the cube
      if (!engaged) return
      if (!options.current.interactive || (!options.current.wheelZoom && !event.ctrlKey)) return
      const unit = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? root.clientHeight : 1
      const next = clampDistance(target.distance * Math.exp(event.deltaY * unit * (event.ctrlKey ? 0.012 : 0.0016)))
      // at the closest or farthest the wheel goes back to scrolling the page
      if (Math.abs(next - target.distance) < 1e-4 && !event.ctrlKey) return
      event.preventDefault()
      touched()
      target.distance = next
      request()
    }
    const onBlur = () => finish()
    orbit?.addEventListener("pointerdown", onDown)
    orbit?.addEventListener("pointermove", onMove)
    orbit?.addEventListener("pointerup", onUp)
    orbit?.addEventListener("pointerup", finish)
    orbit?.addEventListener("click", onClick)
    orbit?.addEventListener("pointercancel", onCancel)
    orbit?.addEventListener("pointercancel", finish)
    orbit?.addEventListener("lostpointercapture", finish)
    orbit?.addEventListener("pointerleave", onLeave)
    orbit?.addEventListener("keydown", onKey)
    root.addEventListener("wheel", onWheel, { passive: false })
    window.addEventListener("blur", onBlur)

    renderer.setLook(lookRef.current)
    applyRoom()
    renderer.resize()
    render()
    request()

    return () => {
      cancelAnimationFrame(frame)
      themeWatch.disconnect()
      sizeWatch.disconnect()
      sight.disconnect()
      scheme.removeEventListener("change", applyRoom)
      reduced.removeEventListener("change", request)
      root.removeEventListener("glasscube:theme", applyRoom)
      document.removeEventListener("visibilitychange", onVisibility)
      orbit?.removeEventListener("pointerdown", onDown)
      orbit?.removeEventListener("pointermove", onMove)
      orbit?.removeEventListener("pointerup", onUp)
      orbit?.removeEventListener("pointerup", finish)
      orbit?.removeEventListener("click", onClick)
      orbit?.removeEventListener("pointercancel", onCancel)
      orbit?.removeEventListener("pointercancel", finish)
      orbit?.removeEventListener("lostpointercapture", finish)
      orbit?.removeEventListener("pointerleave", onLeave)
      orbit?.removeEventListener("keydown", onKey)
      root.removeEventListener("wheel", onWheel)
      window.removeEventListener("blur", onBlur)
      renderer.dispose()
      rendererRef.current = null
      kickRef.current = () => {}
      faceKickRef.current = () => {}
      rectRef.current = () => null
      canvas.remove()
    }
  }, [])

  // colours and glass follow the props
  React.useEffect(() => {
    rendererRef.current?.setLook(lookRef.current)
    kickRef.current()
  }, [lookKey])

  // a theme set by prop, or a change of autoplay, takes effect at once
  React.useEffect(() => {
    rootRef.current?.dispatchEvent(new Event("glasscube:theme"))
  }, [theme])
  React.useEffect(() => {
    kickRef.current()
  }, [autoplay, reducedMotion])

  // the blocks' states (filter, highlight, an open one) ease in over the next frames
  const blocksKey = blocks.map((b) => `${b.dimmed ? 1 : 0}${b.hidden ? 1 : 0}`).join() + `|${highlight}`
  React.useEffect(() => {
    kickRef.current()
  }, [blocksKey])
  React.useEffect(() => {
    if (face != null) faceKickRef.current()
    else kickRef.current()
  }, [face])

  // the logos' atlas, built again only when the set of logos changes
  const imagesKey = blocks
    .slice(0, 8)
    .map((b) => b.image)
    .join("|")
  React.useEffect(() => {
    let cancelled = false
    buildAtlas(imagesKey ? imagesKey.split("|") : []).then((atlas) => {
      if (cancelled || !rendererRef.current) return
      rendererRef.current.setAtlas(atlas)
      kickRef.current()
    })
    return () => {
      cancelled = true
    }
  }, [imagesKey])

  return (
    <div
      ref={rootRef}
      data-theme={theme === "auto" ? undefined : theme}
      role="group"
      aria-label={ariaLabel}
      className={["group relative isolate h-full min-h-80 w-full overflow-hidden select-none", className].filter(Boolean).join(" ")}
      style={{ background: "#c9c9cc", ...style }}
      {...rest}
    >
      <span ref={probeRef} aria-hidden="true" className="bg-black pointer-events-none absolute size-0 opacity-0" />
      {interactive && !failed ? (
        <button
          ref={orbitRef}
          type="button"
          aria-label={labels?.orbit ?? "Move the camera around the cube"}
          aria-describedby={hintId}
          className="absolute inset-0 z-10 cursor-grab touch-pan-y bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-white-50/50 focus-visible:ring-inset group-data-[pointing]:cursor-pointer group-data-[dragging]:cursor-grabbing"
        />
      ) : null}
      <span ref={labelRef} aria-hidden="true" className="glass-cube-label" />
      <p id={hintId} className="sr-only">
        {labels?.hint ??
          "Drag to turn the camera, or use the arrow keys. Scroll, pinch, or press plus and minus to zoom. Home brings the camera back."}
      </p>
      {failed ? (
        <p className="absolute inset-x-6 bottom-8 z-10 text-center text-sm text-blue-50">
          {labels?.failed ?? "This browser cannot draw the 3D cube (WebGL 2 is off)."}
        </p>
      ) : null}
    </div>
  )
}

export default GlassCube
