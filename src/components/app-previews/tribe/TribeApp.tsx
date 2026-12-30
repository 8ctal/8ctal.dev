import { ChevronsLeft, ChevronsRight, EllipsisVertical, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import type { AppPreviewProps } from "../types";
import { createBrainScene } from "./brainScene";
import { captionAt, drawClip, driveAt, DURATION } from "./clip";
import { strings } from "./strings";
import { useAmbience } from "./useAmbience";

type BrainScene = ReturnType<typeof createBrainScene>;

/** Shown until (or instead of) the live brain: a render of this same scene. */
const BRAIN_STILL = "/images/app-previews/tribe/brain.webp";
const SPEEDS = [1, 1.5, 2, 0.5];
/** Building the geometry blocks the main thread for a moment, so it waits
 * until the carousel's 700ms slide is over. */
const MOUNT_DELAY_MS = 750;
const FRAME_MS = 1000 / 30;
const OPENING_TIME = 1.2;

const TribeApp = ({ active, lang, reducedMotion }: AppPreviewProps) => {
    const t = strings[lang];
    const [playing, setPlaying] = useState(!reducedMotion);
    const [speed, setSpeed] = useState(0);
    const [soundOn, setSoundOn] = useState(false);
    const [inflated, setInflated] = useState(false);
    const [closed, setClosed] = useState(true);
    const [sulci, setSulci] = useState(true);
    const [caption, setCaption] = useState(captionAt(OPENING_TIME, t.captions.length));
    const [ready, setReady] = useState(false);
    const [panelOpen, setPanelOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);

    const stageRef = useRef<HTMLDivElement>(null);
    const clipRef = useRef<HTMLCanvasElement>(null);
    const seekRef = useRef<HTMLInputElement>(null);
    const sceneRef = useRef<BrainScene | null>(null);
    const timeRef = useRef(OPENING_TIME);
    const frameRef = useRef(0);
    const dragRef = useRef<{ x: number; y: number } | null>(null);
    const settings = useRef({ active, playing, speed: 1, reducedMotion });

    useAmbience(active && playing && soundOn);

    /** Draws everything that depends on the playback time. */
    const paint = useCallback((dt: number) => {
        const time = timeRef.current;
        if (clipRef.current) drawClip(clipRef.current, time);
        if (seekRef.current) seekRef.current.value = String(time);
        setCaption(captionAt(time, strings.es.captions.length));
        const scene = sceneRef.current;
        if (!scene) return false;
        const still = settings.current.reducedMotion;
        scene.setActivity(time, driveAt(time), still ? 0 : Math.sin((time / DURATION) * Math.PI * 4) * 0.13);
        return scene.render(dt, still);
    }, []);

    /** Runs frames only while something is actually moving. */
    const kick = useCallback(() => {
        if (frameRef.current || !settings.current.active) return;
        let last = performance.now();
        const tick = (now: number) => {
            const { active: isActive, playing: isPlaying, speed: rate } = settings.current;
            frameRef.current = 0;
            if (!isActive) return;
            const elapsed = now - last;
            // 30fps is plenty for a slow activation map; dragging gets every
            // frame so the brain sticks to the finger.
            if (elapsed < FRAME_MS - 2 && !dragRef.current) {
                frameRef.current = requestAnimationFrame(tick);
                return;
            }
            last = now;
            const dt = Math.min(0.1, Math.max(0, elapsed) / 1000);
            if (isPlaying) timeRef.current = (timeRef.current + dt * rate) % DURATION;
            const moving = paint(dt);
            if (isPlaying || moving || dragRef.current) frameRef.current = requestAnimationFrame(tick);
        };
        frameRef.current = requestAnimationFrame(tick);
    }, [paint]);

    useEffect(() => {
        settings.current = { active, playing, speed: SPEEDS[speed], reducedMotion };
        if (active) kick();
        return () => {
            cancelAnimationFrame(frameRef.current);
            frameRef.current = 0;
        };
    }, [active, playing, speed, reducedMotion, kick]);

    // The WebGL context exists only while this phone is the active one.
    useEffect(() => {
        const stage = stageRef.current;
        if (!active || !stage) return undefined;
        let observer: ResizeObserver | undefined;
        const timeout = window.setTimeout(() => {
            try {
                const scene = createBrainScene(stage);
                sceneRef.current = scene;
                paint(0);
                setReady(true);
                observer = new ResizeObserver(() => {
                    scene.resize();
                    kick();
                });
                observer.observe(stage);
                kick();
            } catch {
                // No WebGL: the still image stays, everything else works.
            }
        }, MOUNT_DELAY_MS);
        return () => {
            window.clearTimeout(timeout);
            observer?.disconnect();
            sceneRef.current?.dispose();
            sceneRef.current = null;
            setReady(false);
        };
    }, [active, paint, kick]);

    useEffect(() => {
        sceneRef.current?.setTarget({ inflate: inflated ? 1 : 0, open: closed ? 0 : 1, sulci: sulci ? 1 : 0 });
        kick();
    }, [inflated, closed, sulci, ready, kick]);

    // First frame of the clip, before anything plays.
    useEffect(() => {
        if (clipRef.current) drawClip(clipRef.current, timeRef.current);
    }, []);

    const seek = (time: number) => {
        timeRef.current = Math.min(DURATION - 0.01, Math.max(0, time));
        kick();
        paint(0);
    };
    const rotate = (yaw: number, pitch: number) => {
        sceneRef.current?.rotateBy(yaw, pitch);
        kick();
    };

    return (
        <div className="relative h-full w-full overflow-hidden bg-[#0e1117] text-[#f2f2f2]">
            <button type="button" aria-label={t.openPanel} onClick={() => setPanelOpen(true)} className="absolute left-[12px] top-[56px] flex size-[42px] items-center justify-center text-[#a3a8b4]">
                <ChevronsRight className="size-[22px]" />
            </button>
            <button type="button" aria-label={t.menu} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)} className="absolute right-[12px] top-[56px] flex size-[42px] items-center justify-center">
                <EllipsisVertical className="size-[20px]" />
            </button>

            <div className="absolute left-[16px] top-[100px] h-[672px] w-[358px] bg-[#070708]">
                <div className="absolute left-[10px] top-0 h-[430px] w-[338px] overflow-hidden rounded-b-[24px] border border-t-0 border-white/12">
                    <div
                        ref={stageRef}
                        role="application"
                        tabIndex={0}
                        aria-label={t.brainLabel}
                        // pan-y: a vertical swipe still scrolls the page.
                        className="absolute inset-x-0 top-[6px] h-[372px] cursor-grab touch-pan-y active:cursor-grabbing"
                        onPointerDown={(event) => {
                            event.currentTarget.setPointerCapture(event.pointerId);
                            dragRef.current = { x: event.clientX, y: event.clientY };
                        }}
                        onPointerMove={(event) => {
                            if (!dragRef.current) return;
                            const { width } = event.currentTarget.getBoundingClientRect();
                            rotate(((event.clientX - dragRef.current.x) / width) * 4.5, ((event.clientY - dragRef.current.y) / width) * 4.5);
                            dragRef.current = { x: event.clientX, y: event.clientY };
                        }}
                        onPointerUp={() => (dragRef.current = null)}
                        onPointerCancel={() => (dragRef.current = null)}
                        onDoubleClick={() => {
                            sceneRef.current?.resetView();
                            kick();
                        }}
                        onKeyDown={(event) => {
                            const step = { ArrowLeft: [-0.3, 0], ArrowRight: [0.3, 0], ArrowUp: [0, -0.3], ArrowDown: [0, 0.3] }[event.key];
                            if (!step) return;
                            event.preventDefault();
                            rotate(step[0], step[1]);
                        }}
                    >
                        <img
                            src={BRAIN_STILL}
                            alt=""
                            draggable={false}
                            className="pointer-events-none absolute inset-0 h-full w-full object-contain transition-opacity duration-300"
                            style={{ opacity: ready ? 0 : 1 }}
                            onError={(event) => {
                                event.currentTarget.style.visibility = "hidden";
                            }}
                        />
                    </div>
                    <p className="pointer-events-none absolute inset-x-4 bottom-[18px] text-center text-[14px]">{t.captions[caption]}</p>
                </div>

                <Segment
                    className="left-[10px] w-[120px]"
                    label={t.surface}
                    options={t.surfaces}
                    value={inflated ? 1 : 0}
                    onChange={(value) => setInflated(value === 1)}
                />
                <Segment className="left-[140px] w-[120px]" label={t.brain} options={t.states} value={closed ? 1 : 0} onChange={(value) => setClosed(value === 1)} />
                <label className="absolute left-[274px] top-[468px] flex h-[44px] items-center gap-[9px] text-[13px] text-[#b4b4ba]">
                    <input type="checkbox" checked={sulci} onChange={(event) => setSulci(event.target.checked)} className="size-[17px] accent-[#0a7bff]" />
                    {t.sulci}
                </label>

                <canvas ref={clipRef} width={376} height={268} role="img" aria-label={t.clip} className="absolute left-[10px] top-[522px] h-[134px] w-[188px] rounded-[15px]" />

                <div className="absolute left-[214px] top-[548px] flex w-[134px] justify-between">
                    <RoundButton label={playing ? t.pause : t.play} onClick={() => setPlaying(!playing)}>
                        {playing ? <Pause className="size-[17px] fill-current" strokeWidth={0} /> : <Play className="ml-[2px] size-[16px] fill-current" strokeWidth={0} />}
                    </RoundButton>
                    <RoundButton label={soundOn ? t.mute : t.sound} onClick={() => setSoundOn(!soundOn)}>
                        {soundOn ? <Volume2 className="size-[16px]" /> : <VolumeX className="size-[16px] opacity-70" />}
                    </RoundButton>
                    <RoundButton label={`${t.speed}: ${SPEEDS[speed]}×`} onClick={() => setSpeed((speed + 1) % SPEEDS.length)}>
                        <span className="text-[13px] font-medium">{SPEEDS[speed]}×</span>
                    </RoundButton>
                </div>
                <input
                    ref={seekRef}
                    type="range"
                    min={0}
                    max={DURATION}
                    step={0.1}
                    defaultValue={OPENING_TIME}
                    aria-label={t.seek}
                    onChange={(event) => seek(Number(event.target.value))}
                    className="absolute left-[212px] top-[600px] h-[34px] w-[138px] cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:size-[16px] [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-moz-range-track]:h-[8px] [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-[#26262a] [&::-webkit-slider-runnable-track]:h-[8px] [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-[#26262a] [&::-webkit-slider-thumb]:-mt-[4px] [&::-webkit-slider-thumb]:size-[16px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
                />
            </div>
            <div aria-hidden="true" className="absolute left-[16px] top-[790px] h-[80px] w-[358px] rounded-[14px] border border-white/15" />

            {menuOpen && (
                <>
                    <button type="button" tabIndex={-1} aria-label={t.closePanel} onClick={() => setMenuOpen(false)} className="absolute inset-0 h-full w-full" />
                    <div className="absolute right-[16px] top-[98px] z-10 w-[190px] rounded-[12px] border border-white/12 bg-[#1b1e27] p-[6px] text-[14px] shadow-[0_16px_40px_rgba(0,0,0,.6)]">
                        {[
                            { name: t.resetView, run: () => { sceneRef.current?.resetView(); setInflated(false); setClosed(true); kick(); } },
                            { name: t.restart, run: () => { seek(0); setPlaying(true); } },
                        ].map(({ name, run }) => (
                            <button key={name} type="button" onClick={() => { run(); setMenuOpen(false); }} className="block h-[42px] w-full rounded-[8px] px-3 text-left hover:bg-white/8">
                                {name}
                            </button>
                        ))}
                    </div>
                </>
            )}

            {panelOpen && (
                <div className="absolute inset-0 z-20">
                    <button type="button" tabIndex={-1} aria-label={t.closePanel} onClick={() => setPanelOpen(false)} className="absolute inset-0 h-full w-full bg-black/55" />
                    <aside className="absolute inset-y-0 left-0 w-[290px] bg-[#1b1e27] px-5 pt-[60px] transition-[translate] duration-300 ease-out starting:-translate-x-full">
                        <button type="button" aria-label={t.closePanel} onClick={() => setPanelOpen(false)} className="ml-auto flex size-[42px] items-center justify-center text-[#a3a8b4]">
                            <ChevronsLeft className="size-[22px]" />
                        </button>
                        <p className="mt-2 text-[20px] font-semibold">{t.legendTitle}</p>
                        <p className="mt-2 text-[14px] leading-[21px] text-[#b4b8c4]">{t.legend}</p>
                        <div className="mt-5 h-[12px] rounded-full bg-[linear-gradient(90deg,#053061,#2166ac,#92c5de,#f0eeea,#f4a582,#b2182b,#67001f)]" />
                        <div className="mt-1.5 flex justify-between text-[12px] text-[#a3a8b4]"><span>{t.low}</span><span>{t.high}</span></div>
                        <dl className="mt-6 divide-y divide-white/10 border-y border-white/10 text-[14px]">
                            {t.regions.map(([region, role]) => (
                                <div key={region} className="flex h-[46px] items-center justify-between"><dt>{region}</dt><dd className="text-[#a3a8b4]">{role}</dd></div>
                            ))}
                        </dl>
                    </aside>
                </div>
            )}
        </div>
    );
};

interface SegmentProps {
    label: string;
    options: string[];
    value: number;
    onChange: (value: number) => void;
    className: string;
}

const Segment = ({ label, options, value, onChange, className }: SegmentProps) => (
    <div className={`absolute top-[440px] ${className}`}>
        <p className="text-[10.5px] tracking-[.12em] text-[#77777f]">{label}</p>
        <div role="group" aria-label={label} className="mt-[5px] flex h-[50px] rounded-[15px] border border-white/12 p-[4px]">
            {options.map((option, index) => (
                <button
                    key={option}
                    type="button"
                    data-tour-tap
                    aria-pressed={value === index}
                    onClick={() => onChange(index)}
                    className={`flex-1 rounded-[11px] text-[13px] transition-colors duration-200 ${value === index ? "bg-[#2b2b2f] text-white" : "text-[#a5a5ab]"}`}
                >
                    {option}
                </button>
            ))}
        </div>
    </div>
);

const RoundButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) => (
    <button type="button" aria-label={label} onClick={onClick} className="flex size-[39px] items-center justify-center rounded-full border border-white/15 transition-colors hover:bg-white/8">
        {children}
    </button>
);

export default TribeApp;
