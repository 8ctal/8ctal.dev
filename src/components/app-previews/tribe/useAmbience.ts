import { useEffect } from "react";

/** A quiet two-note synth pad for the clip, in place of an audio file. Only
 * exists while `on`; the context is closed as soon as it isn't. */
export function useAmbience(on: boolean) {
    useEffect(() => {
        if (!on || typeof AudioContext === "undefined") return undefined;
        const context = new AudioContext();
        const volume = context.createGain();
        volume.gain.setValueAtTime(0, context.currentTime);
        volume.gain.linearRampToValueAtTime(0.05, context.currentTime + 0.6);
        volume.connect(context.destination);

        // One pulse per second, like the last scene's beat.
        const pulse = context.createOscillator();
        const pulseDepth = context.createGain();
        pulse.frequency.value = 1;
        pulseDepth.gain.value = 0.02;
        pulse.connect(pulseDepth).connect(volume.gain);
        pulse.start();

        for (const frequency of [146.83, 220, 293.66]) {
            const oscillator = context.createOscillator();
            oscillator.type = "triangle";
            oscillator.frequency.value = frequency;
            oscillator.connect(volume);
            oscillator.start();
        }
        return () => void context.close();
    }, [on]);
}
