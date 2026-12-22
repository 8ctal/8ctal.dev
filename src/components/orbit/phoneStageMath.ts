// Geometry for the phone version of the hero → projects stage (PhoneStage.tsx).
//
// Phones get no WebGL: the black hole is a handful of stills of the real
// shader (public/images/hero/), each rendered through BlackHoleHeroSection's
// driveRef at one of the poses below, and the stage moves between them with
// transforms. Rolling the camera only turns the picture, and moving it closer
// mostly scales it about the hole, so a still shown at the right rotation and
// scale stands in for the frames between two poses; a crossfade covers what a
// scale cannot (the disc's perspective). The stills were rendered with these
// exact numbers: change one and the stills must be rendered again.

import { projectOnDisc, shadowRadius, type OrbitCamera } from "./orbitMath";

/** Size every still was framed at, in CSS px (rendered at 2x). */
export const STILL_W = 430;
export const STILL_H = 932;

export type StillPose = OrbitCamera & {
    /** Where the hole sits in the still, as fractions of its width and height. */
    focus: [number, number];
};

/** The hero: the whole hole, low in the frame, under the headline. */
export const WIDE: StillPose = { distance: 24, elevation: -5.5, roll: -20, azimuth: 0, fov: 56, focus: [0.5, 0.7] };
/** Fallen in: the hole fills most of the width. */
export const CLOSE: StillPose = { distance: 11.5, elevation: -7, roll: -17, azimuth: 0, fov: 66, focus: [0.5, 0.46] };
/** Eased back out until the giant word behind the hole reads. On a phone's
 *  width a word only bends around the hole, rather than vanish into its ring,
 *  when it is about twice as wide as the shadow. */
export const WORDPOSE: StillPose = { distance: 24, elevation: -7.5, roll: -15, azimuth: 0, fov: 66, focus: [0.5, 0.46] };
/** Width of the giant word, as a fraction of the still's width. */
export const WORD_WIDTH = 0.86;
/** Backed out to see the ring. Wide-angle, so a ring that fits a phone's
 *  width still projects through the same camera as the picture. */
export const ORBIT_CAM: OrbitCamera = { distance: 22, elevation: -9, roll: -13, azimuth: 0, fov: 76 };
export const RING_RADIUS = 11;

/** Height kept clear at the bottom for the caption and controls, in px. */
export const HUD_HEIGHT = 232;
/** The phone-shaped card, as fractions of the card unit; matches
 *  .hero-stage--phone .orbit-card--phone. Bigger than on desktop, where the
 *  web cards are large enough on their own. */
export const PHONE_CARD = { w: 0.48, h: 1 };

/** Card unit: the width of a web card in front. Matches --orbit-w for .hero-stage--phone. */
export const cardUnit = (W: number, H: number) => Math.min(0.72 * W, 0.3 * H, 432);

/** Scale that makes a still cover a W×H screen. */
export const stillScale = (W: number, H: number) => Math.max(W / STILL_W, H / STILL_H);

/**
 * Where the hole goes once the ring is up, on a W×H screen whose stills are
 * drawn `frameH` tall: the caption and controls along the bottom, the tallest
 * card right above them, and the hole above the front of the ring.
 */
export function orbitFrame(W: number, H: number, frameH: number) {
    const front = projectOnDisc(ORBIT_CAM, frameH, RING_RADIUS, 0);
    return {
        // On a rolled ring the front is not straight below the hole; the hole
        // gives way so the front project lines up with its caption.
        x: W / 2 - front.x,
        y: H - HUD_HEIGHT - (cardUnit(W, H) * PHONE_CARD.h) / 2 - front.y,
    };
}

/** The orbit still's pose, framed on the largest phone it is drawn for. */
export function orbitPose(): StillPose {
    const at = orbitFrame(STILL_W, STILL_H, STILL_H);
    return { ...ORBIT_CAM, focus: [at.x / STILL_W, at.y / STILL_H] };
}

/** Radius of the shadow for a camera, in px, on a frame `frameH` tall. */
export const holeRadius = (cam: OrbitCamera, frameH: number) => shadowRadius(cam, frameH);

/**
 * The giant words. Each slider word has three stills of the shader rolling it
 * over to the giant word (wordRoll 0, 1/3, 2/3) and each language one of the
 * giant word alone, all at WORDPOSE. Every word in a language is set at one
 * size: WORD_WIDTH of the still's width for the widest of them. A word only
 * adds light to the plain still (it is emissive, behind the gas), so each file
 * stores just that difference, over the band of the frame where it is not
 * zero, and is drawn over the plain still with `plus-lighter`, which rebuilds
 * the full still exactly. Mostly black, so they are small.
 */
export const WORD_BAND = { y: 270, h: 320 };
/**
 * Einstein radius of the word stills, in px of the 932px still: the lens moves
 * a point r from the hole out to (r + √(r² + 4E²)) / 2. Fitted to the edges of
 * every rendered word (each within a few px); the flat word lands at that
 * spread, so it reads as the same word bending.
 */
export const WORD_EINSTEIN = 96;
/** How much wider the lens draws a word whose half-width is `half` px. */
export const lensSpread = (half: number) =>
    (half + Math.sqrt(half * half + 4 * WORD_EINSTEIN * WORD_EINSTEIN)) / (2 * half);
/** Roll stills per slider word. */
export const WORD_ROLLS = 3;

/** File name of a word's stills: lower case, accents dropped ("Diseños" → "disenos"). */
export const wordSlug = (word: string) =>
    word.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
