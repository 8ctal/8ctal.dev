import { useEffect, useState } from "react";

import type { ParticleAgentState } from "./ParticleAgent";

/**
 * The agent's side of each chapter's scene (AgentScene.tsx draws the props).
 * A scene loops every `dur` ms; at each beat the agent changes state and
 * looks somewhere (`gaze`, -1..1 across and down; null follows the pointer),
 * so its body acts in step with the props around it: asleep while the gate
 * waits for a person, glitching when the shield is hit, turning to each tool
 * as it lights up. The props' CSS keyframes use the same `dur`, and both
 * start together when the scene mounts.
 */
export interface Beat {
    /** Fraction of the loop, 0..1. */
    at: number;
    state: ParticleAgentState;
    gaze: readonly [number, number] | null;
}

export interface SceneScript {
    dur: number;
    beats: Beat[];
    /** The state shown in the still version (reduced motion). */
    still: ParticleAgentState;
}

const b = (at: number, state: ParticleAgentState, gaze: readonly [number, number] | null = null): Beat => ({ at, state, gaze });

/** Where the four tiles of the automation loop sit, as angles (deg, 0 = right, clockwise). */
export const LOOP_ANGLES = [-90, 0, 90, 180];
const loopGaze = (deg: number) => [Math.cos((deg * Math.PI) / 180) * 0.75, Math.sin((deg * Math.PI) / 180) * 0.45] as const;

export const SCENES: Record<string, SceneScript> = {
    // A goal arrives; he turns to it, then back to you.
    agentic: {
        dur: 7000,
        still: "idle",
        beats: [b(0, "idle"), b(0.12, "idle", [0.75, -0.3]), b(0.56, "idle", [0, 0.05]), b(0.82, "idle")],
    },
    // Picks a model: one tried and sent back, one kept at his side.
    literacy: {
        dur: 10000,
        still: "research",
        beats: [
            b(0, "research"),
            b(0.12, "research", [0, 0.5]),
            b(0.34, "research", [0.55, -0.35]),
            b(0.5, "research", [0, 0.5]),
            b(0.74, "research", [0.6, 0.4]),
            b(0.9, "research"),
        ],
    },
    // Reads the scraps; noise falls away, three cards stack up.
    context: {
        dur: 10000,
        still: "reading",
        beats: [b(0, "reading", [0, 0.2]), b(0.62, "reading", [0, 0.55]), b(0.92, "reading", [0, 0.2])],
    },
    // The harness around him lights up one part at a time.
    harness: {
        dur: 10000,
        still: "analyse",
        beats: [
            b(0, "analyse", [-0.75, -0.1]),
            b(0.2, "analyse", [0.75, -0.1]),
            b(0.4, "analyse", [-0.75, 0.45]),
            b(0.6, "analyse", [0.75, 0.45]),
            b(0.8, "analyse", [0, -0.55]),
        ],
    },
    // Splits into helpers that work in parallel; their results merge back.
    delegation: {
        dur: 10000,
        still: "streaming",
        beats: [
            b(0, "idle", [0, 0.45]),
            b(0.05, "streaming"),
            b(0.26, "idle", [-0.75, 0.15]),
            b(0.42, "idle", [0.75, 0.15]),
            b(0.56, "idle", [-0.75, 0.15]),
            b(0.68, "idle", [0.75, 0.15]),
            b(0.78, "idle", [0, 0.45]),
            b(0.94, "idle"),
        ],
    },
    // Stops at the gate and sleeps until a person approves.
    checkpoints: {
        dur: 10000,
        still: "asleep",
        beats: [
            b(0, "idle", [0.45, 0.35]),
            b(0.22, "asleep"),
            b(0.5, "idle", [0.6, 0.1]),
            b(0.66, "idle", [0.75, -0.5]),
            b(0.86, "idle"),
        ],
    },
    // Audits the output: checks, and one line struck out.
    verification: {
        dur: 10000,
        still: "review",
        beats: [b(0, "review", [0.6, 0.25]), b(0.42, "review", [0.6, 0.15]), b(0.8, "review", [0.6, 0.25])],
    },
    // A dangerous action hits the shield and bounces; he glitches, recovers.
    guardrails: {
        dur: 4800,
        still: "error",
        beats: [
            b(0, "idle", [0.2, 0.45]),
            b(0.1, "idle", [0.7, -0.25]),
            b(0.3, "error"),
            b(0.48, "idle", [0.5, 0.2]),
            b(0.74, "idle"),
        ],
    },
    // The loop runs by itself; his eyes follow the packet round.
    automation: {
        dur: 8000,
        still: "thinking",
        beats: LOOP_ANGLES.map((deg, i) => b(i / LOOP_ANGLES.length, "thinking", loopGaze(deg))),
    },
};

/**
 * The agent's state and gaze for the scene that is playing. `run` changes
 * whenever the scene (re)starts, which is also the key its props remount on,
 * so the two clocks start together.
 */
export function useSceneBeats(id: string, fallback: ParticleAgentState, playing: boolean, run: number) {
    const script = SCENES[id];
    const [beat, setBeat] = useState<{ state: ParticleAgentState; gaze: readonly [number, number] | null; index: number }>({
        state: script?.still ?? fallback,
        gaze: null,
        index: 0,
    });

    useEffect(() => {
        if (!script) {
            setBeat({ state: fallback, gaze: null, index: 0 });
            return undefined;
        }
        if (!playing) {
            setBeat({ state: script.still, gaze: null, index: 0 });
            return undefined;
        }
        const start = performance.now();
        let timer = 0;
        let index = -1;
        const tick = () => {
            const t = ((performance.now() - start) % script.dur) / script.dur;
            let next = 0;
            for (let i = 0; i < script.beats.length; i++) if (script.beats[i].at <= t) next = i;
            if (next !== index) {
                index = next;
                const { state, gaze } = script.beats[next];
                setBeat({ state, gaze, index: next });
            }
            // Wake at the next beat (or the loop's end), not every frame.
            const following = script.beats[next + 1]?.at ?? 1;
            timer = window.setTimeout(tick, Math.max(16, (following - t) * script.dur + 4));
        };
        tick();
        return () => window.clearTimeout(timer);
    }, [script, fallback, playing, run]);

    return beat;
}

/** Every picture the scenes use (AgentScene.tsx), decoded ahead of time. */
const SCENE_TILES = [
    "anthropic", "claude", "github", "googlegemini", "huggingface", "langchain", "modelcontextprotocol", "odoo", "ollama", "telegram",
    "concept-check", "concept-database", "concept-file-text", "concept-git-merge", "concept-list-checks", "concept-lock",
    "concept-repeat", "concept-rocket", "concept-search", "concept-settings", "concept-shield", "concept-target",
    "concept-terminal", "concept-x",
];
const SCENE_IMAGES = [
    ...SCENE_TILES.map((name) => `/images/tech3d/${name}.webp`),
    "/images/ai/mini-agent.webp",
    "/images/ai/harness-cube.webp",
    "/images/billiards/hand-point-down.webp",
];

let decoded = false;
// Held, so the decoded pictures are not thrown away again.
const kept: HTMLImageElement[] = [];
/**
 * Fetch and decode every scene picture once, while the section is still on
 * its way in. Decoding them when a chapter opened held up the first frames
 * of its scene on a slow phone.
 */
export function predecodeSceneImages() {
    if (decoded) return;
    decoded = true;
    for (const src of SCENE_IMAGES) {
        const img = new Image();
        img.decoding = "async";
        img.src = src;
        img.decode().catch(() => {});
        kept.push(img);
    }
}
