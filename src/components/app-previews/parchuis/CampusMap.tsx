import { useEffect, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type Ref, type RefObject } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Clock } from "lucide-react";

import { AREA_LABELS, ASSETS, EVENTS, FRIENDS, KINDS, PLACES, placeById, PUCK, type Lang } from "./data";
import { basis, CameraRig, project, START, unproject, VIEW_H, VIEW_W, type Cam } from "./mapCamera";
import { createWorld, STREET_LABELS } from "./world.js";

export type MapTheme = "dark" | "light";
export type MapPick = { type: "place" | "friend" | "event"; id: string };

export interface MapHandle {
    flyTo: (target: Partial<Cam>, ms?: number) => void;
    orbitBy: (bearing: number, pitch: number) => void;
    goal: () => Cam;
    /** Where a friend is right now, in world metres. */
    friendAt: (id: string) => [number, number];
}

interface CampusMapProps {
    ref: Ref<MapHandle>;
    /** The GL canvas only exists while this is true. */
    live: boolean;
    theme: MapTheme;
    lang: Lang;
    reducedMotion: boolean;
    ghost: boolean;
    showEvents: boolean;
    selected: MapPick | null;
    route: [number, number][] | null;
    label: string;
    puckLabel: string;
    /** True once the user has pressed somewhere in the phone; the wheel is
     * left to the page until then. */
    engaged: RefObject<boolean>;
    onPick: (pick: MapPick | null) => void;
    /** Called with the camera whenever it moved (compass, tilt button). */
    onCam: (cam: Cam) => void;
}

interface Engine {
    draw: (cam: Cam) => void;
    capture: (cam: Cam) => string | null;
}

/**
 * Lives inside the Canvas and hands its draw function to the loop outside.
 * R3F's own loop is off (`frameloop="never"`): labels are DOM nodes, and
 * drawing both from the same tick is what keeps them glued to the ground.
 */
const Scene = ({ theme, route, engine, rig }: { theme: MapTheme; route: [number, number][] | null; engine: RefObject<Engine | null>; rig: CameraRig }) => {
    const gl = useThree((s) => s.gl);
    const scene = useThree((s) => s.scene);
    const camera = useThree((s) => s.camera);
    const size = useThree((s) => s.size);
    const world = useMemo(() => createWorld(theme), [theme]);

    useEffect(() => {
        scene.fog = world.fog;
        const draw = (cam: Cam) => {
            world.applyCamera(camera, cam);
            gl.render(scene, camera);
        };
        engine.current = {
            draw,
            // Read back in the same task as the draw, so the browser has not
            // cleared the buffer yet and `preserveDrawingBuffer` can stay off.
            capture: (cam) => {
                draw(cam);
                try {
                    return gl.domElement.toDataURL("image/jpeg", 0.85);
                } catch {
                    return null;
                }
            },
        };
        rig.dirty = true;
        return () => {
            engine.current = null;
            world.dispose();
        };
    }, [world, gl, scene, camera, engine, rig]);

    useEffect(() => {
        rig.dirty = true;
    }, [size, rig]);

    useEffect(() => {
        world.setRoute(route);
        rig.dirty = true;
    }, [world, route, rig]);

    return <primitive object={world.root} />;
};

const walk = (path: [number, number][], metres: number): [number, number] => {
    const legs = path.map((p, i) => Math.hypot(path[(i + 1) % path.length][0] - p[0], path[(i + 1) % path.length][1] - p[1]));
    let left = metres % legs.reduce((a, b) => a + b, 0);
    let i = 0;
    while (left > legs[i]) left -= legs[i++];
    const a = path[i];
    const b = path[(i + 1) % path.length];
    const k = left / legs[i];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
};

interface Tag {
    key: string;
    x: number;
    y: number;
    z: number;
    prio: number;
    minD: number;
    maxD: number;
    /** Screen offset (px) from the anchor. */
    lift: number;
    /** Street direction, for labels that lie along a road. */
    dir?: [number, number];
}

const TAGS: Tag[] = [
    ...PLACES.map((p) => ({ key: `place:${p.id}`, x: p.x, y: p.y, z: p.z, prio: p.prio, minD: 0, maxD: p.maxD, lift: 0 })),
    ...EVENTS.map((e) => {
        const p = placeById(e.place);
        return { key: `event:${e.id}`, x: p.x, y: p.y, z: p.z, prio: 95, minD: 0, maxD: 560, lift: -31 };
    }),
    ...AREA_LABELS.map((a) => ({ key: `area:${a.text}`, x: a.x, y: 0, z: a.z, prio: 30, minD: a.minD, maxD: 9999, lift: 0 })),
    ...STREET_LABELS.map((s, i) => ({
        key: `street:${i}`, x: s.x, y: 0, z: s.z, prio: 20 - i * 0.1, minD: 0, maxD: 1100, lift: 0, dir: [s.dx, s.dz] as [number, number],
    })),
].sort((a, b) => b.prio - a.prio);

const CampusMap = ({ ref, live, theme, lang, reducedMotion, ghost, showEvents, selected, route, label, puckLabel, engaged, onPick, onCam }: CampusMapProps) => {
    const surface = useRef<HTMLDivElement>(null);
    const engine = useRef<Engine | null>(null);
    const nodes = useRef(new Map<string, HTMLElement>());
    const widths = useRef(new Map<string, number>());
    const strolled = useRef(0);
    const [rig] = useState(() => new CameraRig(START));
    const [mounted, setMounted] = useState(live);
    const [still, setStill] = useState<string | null>(null);

    // Handlers below are attached once; they read the latest props from here.
    const latest = useRef({ onPick, onCam, showEvents, selected });
    useEffect(() => {
        latest.current = { onPick, onCam, showEvents, selected };
        rig.instant = reducedMotion;
        rig.dirty = true;
    });

    useImperativeHandle(ref, () => ({
        flyTo: (target, ms) => rig.flyTo(target, ms),
        orbitBy: (b, p) => rig.orbitBy(b, p),
        goal: () => rig.goal,
        friendAt: (id) => {
            const i = FRIENDS.findIndex((f) => f.id === id);
            return walk(FRIENDS[i].path, strolled.current + i * 37);
        },
    }));

    // Going inactive: keep the last frame as a picture, then drop the canvas
    // (R3F releases the WebGL context when it unmounts).
    useEffect(() => {
        if (live) {
            setMounted(true);
            return;
        }
        const shot = engine.current?.capture(rig.cam);
        if (shot) setStill(shot);
        setMounted(false);
    }, [live, rig]);

    const placeTags = useRef((cam: Cam, settle: boolean) => {
        const k = basis(cam);
        const taken: [number, number, number, number][] = [];
        const { showEvents: events, selected: sel } = latest.current;
        const flat = Math.cos((cam.p * Math.PI) / 180);
        for (const t of TAGS) {
            const el = nodes.current.get(t.key);
            if (!el) continue;
            const p = project(cam, k, t.x, t.y, t.z);
            let turn = "";
            if (t.dir) {
                const q = project(cam, k, t.x + t.dir[0], 0, t.z + t.dir[1]);
                let a = (Math.atan2(q.sy - p.sy, q.sx - p.sx) * 180) / Math.PI;
                if (a > 90) a -= 180;
                if (a < -90) a += 180;
                turn = ` rotate(${a.toFixed(1)}deg) scaleY(${Math.max(0.55, flat + 0.25).toFixed(2)})`;
            }
            const y = p.sy + t.lift;
            const isSel = sel !== null && t.key === `${sel.type}:${sel.id}`;
            if (settle || isSel) {
                let on =
                    p.depth > cam.d * 0.12 && p.sx > -30 && p.sx < VIEW_W + 30 && y > 50 && y < VIEW_H - 20 &&
                    (isSel || (cam.d < t.maxD && cam.d >= t.minD && p.depth < cam.d * 2.1 + 260 && (events || !t.key.startsWith("event:"))));
                if (on) {
                    let w = widths.current.get(t.key);
                    if (!w) {
                        // The tag itself is a zero-width point; measure what hangs from it.
                        w = Math.max(...[...el.children].map((c) => (c as HTMLElement).offsetWidth));
                        widths.current.set(t.key, w);
                    }
                    // Street names are turned, so give them a squarer box.
                    const hw = t.dir ? w * 0.4 : w / 2;
                    const box: (typeof taken)[number] = t.dir || t.key.startsWith("area:")
                        ? [p.sx - hw, y - 16, p.sx + hw, y + 16]
                        : [p.sx - hw, y - 13, p.sx + hw, y + (t.key.startsWith("event:") ? 13 : 36)];
                    on = isSel || !taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
                    if (on) taken.push(box);
                }
                el.dataset.on = String(on);
            }
            if (el.dataset.on === "true") el.style.transform = `translate(${p.sx.toFixed(1)}px,${y.toFixed(1)}px)${turn}`;
        }
        const me = nodes.current.get("puck");
        if (me) {
            const p = project(cam, k, PUCK.x, 0, PUCK.z);
            const on = p.depth > 20 && p.sy > 20 && p.sy < VIEW_H + 20;
            me.dataset.on = String(on);
            if (on) me.style.transform = `translate(${p.sx.toFixed(1)}px,${p.sy.toFixed(1)}px) scaleY(${Math.max(0.3, flat).toFixed(3)})`;
        }
    });

    const placeFriends = useRef((cam: Cam) => {
        const k = basis(cam);
        FRIENDS.forEach((f, i) => {
            const el = nodes.current.get(`friend:${f.id}`);
            if (!el) return;
            const [x, z] = walk(f.path, strolled.current + i * 37);
            const p = project(cam, k, x, 0, z);
            const on = cam.d < 950 && p.depth > cam.d * 0.12 && p.depth < cam.d * 2.4 + 200 && p.sx > -20 && p.sx < VIEW_W + 20 && p.sy > 60 && p.sy < VIEW_H;
            el.dataset.on = String(on);
            if (on) {
                const s = Math.min(1.15, Math.max(0.62, (cam.d / p.depth) * (cam.d > 600 ? 0.75 : 1)));
                el.style.transform = `translate(${p.sx.toFixed(1)}px,${p.sy.toFixed(1)}px) scale(${s.toFixed(2)})`;
            }
        });
    });

    // The one loop of the map: camera, GL frame, labels and friends.
    useEffect(() => {
        if (!mounted) return;
        let raf = 0;
        let last = performance.now();
        let frame = 0;
        let wasMoving = true;
        let friendsAt = 0;
        const tick = (now: number) => {
            raf = requestAnimationFrame(tick);
            const dt = Math.min(100, now - last);
            last = now;
            frame++;
            if (!engine.current) return;
            const moved = rig.step(dt);
            if (moved) {
                engine.current.draw(rig.cam);
                latest.current.onCam(rig.cam);
            }
            // Deciding which labels fit is the expensive part, so it only runs
            // every few frames, plus once when the camera comes to rest.
            if (moved || wasMoving) placeTags.current(rig.cam, frame % 6 === 0 || !moved);
            wasMoving = moved;
            if (!reducedMotion) strolled.current += dt * 0.0035;
            if (moved || now - friendsAt > 50) {
                friendsAt = now;
                placeFriends.current(rig.cam);
            }
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [mounted, rig, reducedMotion]);

    // Gestures. Native listeners because the wheel one must be non-passive,
    // and so that a drag here never reaches whatever carousel holds the phone.
    useEffect(() => {
        const el = surface.current;
        if (!el) return;
        const pts = new Map<number, [number, number]>();
        let mode: "none" | "tap" | "pan" | "orbit" | "pinch" = "none";
        let start: [number, number] = [0, 0];
        let grab: [number, number] = [0, 0];
        let trail: { t: number; x: number; z: number }[] = [];
        let lastDrag = 0;

        // The shell scales the whole screen, so client px are not our px.
        const local = (e: { clientX: number; clientY: number }): [number, number] => {
            const r = el.getBoundingClientRect();
            return [((e.clientX - r.left) / r.width) * VIEW_W, ((e.clientY - r.top) / r.height) * VIEW_H];
        };
        const regrab = () => {
            const [p] = pts.values();
            if (p) grab = unproject(rig.cam, p[0], p[1]);
            trail = [];
        };
        const down = (e: PointerEvent) => {
            e.stopPropagation();
            if (e.button === 1) return;
            pts.set(e.pointerId, local(e));
            rig.stop();
            if (pts.size === 2) {
                mode = "pinch";
                for (const id of pts.keys()) el.setPointerCapture(id);
            } else if (pts.size === 1) {
                start = local(e);
                mode = e.button === 2 || e.ctrlKey || e.shiftKey ? "orbit" : "tap";
                regrab();
            }
        };
        const move = (e: PointerEvent) => {
            const prev = pts.get(e.pointerId);
            if (!prev) return;
            const p = local(e);
            if (mode === "pinch" && pts.size === 2) {
                const [other] = [...pts.entries()].filter(([id]) => id !== e.pointerId).map(([, v]) => v);
                const span = (a: [number, number]) => Math.hypot(a[0] - other[0], a[1] - other[1]) || 1;
                const angle = (a: [number, number]) => (Math.atan2(a[1] - other[1], a[0] - other[0]) * 180) / Math.PI;
                rig.zoomAt(span(prev) / span(p), (p[0] + other[0]) / 2, (p[1] + other[1]) / 2, false);
                const da = ((angle(p) - angle(prev) + 540) % 360) - 180;
                rig.orbitBy(-da, -(p[1] - prev[1]) * 0.14);
            } else if (mode === "tap" && Math.hypot(p[0] - start[0], p[1] - start[1]) > 6) {
                mode = "pan";
                el.setPointerCapture(e.pointerId);
                pts.set(e.pointerId, p);
                regrab();
            } else if (mode === "orbit") {
                if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
                rig.orbitBy((p[0] - prev[0]) * 0.45, -(p[1] - prev[1]) * 0.3);
            }
            if (mode === "pan") {
                const now = unproject(rig.cam, p[0], p[1]);
                const dx = grab[0] - now[0];
                const dz = grab[1] - now[1];
                rig.panBy(dx, dz);
                const t = performance.now();
                trail = [...trail.filter((s) => t - s.t < 90), { t, x: dx, z: dz }];
            }
            pts.set(e.pointerId, p);
        };
        const up = (e: PointerEvent) => {
            if (!pts.delete(e.pointerId)) return;
            if (mode === "pan" && trail.length > 2 && performance.now() - trail[trail.length - 1].t < 60) {
                const ms = Math.max(16, trail[trail.length - 1].t - trail[0].t);
                const sum = trail.reduce((a, s) => [a[0] + s.x, a[1] + s.z], [0, 0]);
                rig.fling(sum[0] / ms, sum[1] / ms);
            }
            if (mode !== "tap") lastDrag = performance.now();
            mode = pts.size === 1 ? "pan" : "none";
            if (pts.size === 1) regrab();
        };
        const wheel = (e: WheelEvent) => {
            if (!engaged.current) return;
            e.preventDefault();
            e.stopPropagation();
            const step = e.deltaY * (e.deltaMode === 1 ? 18 : 1) * (e.ctrlKey ? 0.01 : 0.0018);
            const [x, y] = local(e);
            rig.zoomAt(Math.exp(Math.max(-0.5, Math.min(0.5, step))), x, y, true);
        };
        const click = (e: MouseEvent) => {
            // The end of a drag is not a tap.
            if (performance.now() - lastDrag < 60) return;
            const hit = (e.target as HTMLElement).closest<HTMLElement>("[data-pick]");
            const [type, id] = hit?.dataset.pick?.split(":") ?? [];
            latest.current.onPick(id ? { type: type as MapPick["type"], id } : null);
        };
        const dbl = (e: MouseEvent) => {
            if ((e.target as HTMLElement).closest("[data-pick]")) return;
            const [x, y] = local(e);
            rig.zoomAt(0.5, x, y, true);
        };
        const menu = (e: Event) => e.preventDefault();
        el.addEventListener("pointerdown", down);
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
        el.addEventListener("wheel", wheel, { passive: false });
        el.addEventListener("click", click);
        el.addEventListener("dblclick", dbl);
        el.addEventListener("contextmenu", menu);
        return () => {
            el.removeEventListener("pointerdown", down);
            el.removeEventListener("pointermove", move);
            el.removeEventListener("pointerup", up);
            el.removeEventListener("pointercancel", up);
            el.removeEventListener("wheel", wheel);
            el.removeEventListener("click", click);
            el.removeEventListener("dblclick", dbl);
            el.removeEventListener("contextmenu", menu);
        };
    }, [rig, engaged]);

    const onKeyDown = (e: KeyboardEvent) => {
        if (e.target !== surface.current) return;
        const dir = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
        if (dir && e.shiftKey) {
            rig.orbitBy(dir[0] * 12, dir[1] * 6);
        } else if (dir) {
            const g = rig.goal;
            const a = (g.b * Math.PI) / 180;
            const s = g.d * 0.16;
            rig.flyTo({
                x: g.x + (dir[0] * Math.cos(a) + dir[1] * Math.sin(a)) * s,
                z: g.z + (dir[0] * Math.sin(a) - dir[1] * Math.cos(a)) * s,
            }, 260);
        } else if (e.key === "+" || e.key === "=" || e.key === "-") {
            rig.zoomAt(e.key === "-" ? 1.35 : 0.74, VIEW_W / 2, VIEW_H / 2, true);
        } else {
            return;
        }
        e.preventDefault();
    };

    const node = (key: string) => (el: HTMLElement | null) => {
        if (el) nodes.current.set(key, el);
        else nodes.current.delete(key);
    };
    const isSelected = (type: MapPick["type"], id: string) => selected?.type === type && selected.id === id;

    return (
        <div ref={surface} className="pch-map" role="application" aria-label={label} tabIndex={0} onKeyDown={onKeyDown}>
            {still && <img src={still} alt="" className="pch-map-still" draggable={false} />}
            {mounted && (
                <Canvas
                    flat
                    frameloop="never"
                    dpr={[1, 1.5]}
                    gl={{ antialias: true, alpha: true, stencil: false }}
                    // The phone is scaled with a transform; offsetSize keeps
                    // the canvas at its 390x844 layout size.
                    resize={{ offsetSize: true, scroll: false }}
                    style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
                >
                    <Scene theme={theme} route={route} engine={engine} rig={rig} />
                </Canvas>
            )}
            <div className="pch-tags">
                {STREET_LABELS.map((s, i) => (
                    <span key={i} ref={node(`street:${i}`)} className="pch-tag pch-street" aria-hidden="true"><i>{s.text}</i></span>
                ))}
                {AREA_LABELS.map((a) => (
                    <span key={a.text} ref={node(`area:${a.text}`)} className="pch-tag pch-area" aria-hidden="true"><i>{a.text}</i></span>
                ))}
                {!ghost && (
                    <span ref={node("puck")} className="pch-tag pch-puck" role="img" aria-label={puckLabel}><i /><b /></span>
                )}
                {PLACES.map((p) => {
                    const kind = KINDS[p.kind];
                    const Icon = p.icon ?? kind.icon;
                    return (
                        <button key={p.id} type="button" ref={node(`place:${p.id}`)} data-pick={`place:${p.id}`} data-selected={isSelected("place", p.id)}
                            className={`pch-tag pch-poi${p.id === "uis" ? " pch-poi-big" : ""}`} style={{ color: kind[theme] }}>
                            <span className="pch-pin"><Icon size={13} strokeWidth={2.4} /></span>
                            <span className="pch-poi-name">{p.name}</span>
                        </button>
                    );
                })}
                {EVENTS.map((e) => (
                    <button key={e.id} type="button" ref={node(`event:${e.id}`)} data-pick={`event:${e.id}`} data-selected={isSelected("event", e.id)}
                        className="pch-tag pch-chip-event" aria-label={`${e.title[lang]}, ${e.time[lang]}`}>
                        <span><Clock size={11} strokeWidth={2.6} />{e.time[lang]}</span>
                    </button>
                ))}
                {FRIENDS.map((f) => (
                    <button key={f.id} type="button" ref={node(`friend:${f.id}`)} data-pick={`friend:${f.id}`} data-selected={isSelected("friend", f.id)}
                        className="pch-tag pch-friend" aria-label={f.name}>
                        <span><img src={ASSETS + f.img} alt="" draggable={false} /></span>
                    </button>
                ))}
            </div>
        </div>
    );
};

export default CampusMap;
