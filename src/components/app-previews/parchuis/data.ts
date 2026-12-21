import {
    BookOpen, Dumbbell, Drama, FlaskConical, Goal, GraduationCap, Landmark, Trees, Turtle, Utensils, Volleyball, type LucideIcon,
} from "lucide-react";

export type Lang = "es" | "en";
export type Text = Record<Lang, string>;

export const ASSETS = "/images/app-previews/parchuis/";

export type PlaceKind = "arts" | "green" | "food" | "campus" | "sport" | "study" | "museum" | "animals" | "science";

/** Pin colour and glyph per category, matching the recording's palette. */
export const KINDS: Record<PlaceKind, { icon: LucideIcon; dark: string; light: string; label: Text }> = {
    arts: { icon: Drama, dark: "#ee7fd0", light: "#c0309b", label: { es: "Arte y cultura", en: "Arts & culture" } },
    museum: { icon: Landmark, dark: "#ee7fd0", light: "#c0309b", label: { es: "Museo", en: "Museum" } },
    animals: { icon: Turtle, dark: "#ee7fd0", light: "#c0309b", label: { es: "Fauna del campus", en: "Campus wildlife" } },
    green: { icon: Trees, dark: "#7fdc78", light: "#23862f", label: { es: "Zona verde", en: "Green area" } },
    food: { icon: Utensils, dark: "#f0c155", light: "#b56a07", label: { es: "Comida", en: "Food" } },
    campus: { icon: GraduationCap, dark: "#e3bd85", light: "#80592a", label: { es: "Universidad", en: "University" } },
    sport: { icon: Goal, dark: "#86d9ea", light: "#0f7d95", label: { es: "Deporte", en: "Sports" } },
    study: { icon: BookOpen, dark: "#cdd3dd", light: "#56616f", label: { es: "Estudio", en: "Study" } },
    science: { icon: FlaskConical, dark: "#cdd3dd", light: "#56616f", label: { es: "Ciencias", en: "Science" } },
};

export interface Place {
    id: string;
    name: string;
    kind: PlaceKind;
    icon?: LucideIcon;
    x: number;
    z: number;
    /** Height (m) the pin floats at: roughly the roof under it. */
    y: number;
    /** Only shown when the camera is closer than this (m). */
    maxD: number;
    /** Higher wins when two labels collide. */
    prio: number;
    hours: Text;
    note: Text;
}

const always: Text = { es: "Siempre abierto", en: "Always open" };
const until = (h: number): Text => ({ es: `Abierto hasta las ${h - 12}:00 p. m.`, en: `Open until ${h - 12}:00 PM` });

// Real, public campus landmarks named in the app's own map. Notes and opening
// hours are made up for the demo.
export const PLACES: Place[] = [
    { id: "uis", name: "Universidad Industrial de Santander", kind: "campus", x: 20, z: -20, y: 26, maxD: 1400, prio: 100, hours: until(21), note: { es: "El campus principal, de punta a punta.", en: "The main campus, end to end." } },
    { id: "auditorio", name: "Auditorio Luis A. Calvo", kind: "arts", x: 99, z: 62, y: 25, maxD: 900, prio: 90, hours: until(20), note: { es: "Conciertos, cine foro y grados. Llega temprano, que se llena.", en: "Concerts, film nights and graduations. Get there early, it fills up." } },
    { id: "biblioteca", name: "Biblioteca", kind: "study", x: -112, z: -34, y: 24, maxD: 800, prio: 85, hours: until(20), note: { es: "Tres pisos de silencio y un tinto afuera.", en: "Three quiet floors, and coffee right outside." } },
    { id: "comedores", name: "Comedores UIS", kind: "food", x: 6, z: -122, y: 11, maxD: 850, prio: 80, hours: until(14), note: { es: "El almuerzo del parche. La fila avanza rápido.", en: "Where the crew has lunch. The line moves fast." } },
    { id: "bosque", name: "El Bosque UIS", kind: "green", x: -86, z: -160, y: 10, maxD: 850, prio: 78, hours: always, note: { es: "Sombra, brisa y hamacas entre clases.", en: "Shade, breeze and hammocks between classes." } },
    { id: "tortugas", name: "Tortugas y Morrocoyos", kind: "animals", x: -26, z: -12, y: 3, maxD: 620, prio: 76, hours: always, note: { es: "Las vecinas más tranquilas del campus.", en: "The calmest neighbours on campus." } },
    { id: "estadio", name: "Estadio 1º de Mayo", kind: "sport", x: 230, z: -64, y: 2, maxD: 900, prio: 74, hours: until(18), note: { es: "Pista, cancha y graderías con vista a los cerros.", en: "Track, pitch and stands facing the hills." } },
    { id: "aula", name: "Aula Máxima de Ciencias", kind: "arts", x: -206, z: -84, y: 17, maxD: 650, prio: 70, hours: until(18), note: { es: "Charlas y sustentaciones casi todos los días.", en: "Talks and thesis defenses almost every day." } },
    { id: "teatrino", name: "Teatrino – UIS", kind: "arts", x: 286, z: 58, y: 14, maxD: 650, prio: 68, hours: until(19), note: { es: "Teatro chiquito, funciones grandes.", en: "Tiny theatre, big shows." } },
    { id: "museo", name: "Museo de Historia Natural", kind: "museum", x: -236, z: 74, y: 13, maxD: 600, prio: 62, hours: until(17), note: { es: "Fósiles, aves y uno que otro susto.", en: "Fossils, birds and the odd scare." } },
    { id: "che", name: "Plazoleta Ché", kind: "green", x: 18, z: 72, y: 1, maxD: 520, prio: 72, hours: always, note: { es: "El punto de encuentro de siempre.", en: "The usual meeting point." } },
    { id: "cancha", name: "Cancha de Fútbol Sur", kind: "sport", x: 192, z: 58, y: 1, maxD: 520, prio: 60, hours: until(18), note: { es: "Picaditos a las seis, traiga peto.", en: "Pick-up games at six, bring a bib." } },
    { id: "pingpong", name: "Mesas de Ping Pong", kind: "sport", icon: Volleyball, x: 146, z: 94, y: 1, maxD: 330, prio: 50, hours: always, note: { es: "El que pierde, paga el salpicón.", en: "Loser buys the fruit cups." } },
    { id: "perla", name: "Zona Verde La Perla", kind: "green", x: 64, z: -128, y: 6, maxD: 420, prio: 48, hours: always, note: { es: "Pasto, sol suave y buena siesta.", en: "Grass, soft sun and good naps." } },
    { id: "casona", name: "Casona La Perla", kind: "museum", x: 100, z: -121, y: 9, maxD: 330, prio: 46, hours: until(17), note: { es: "La casa más antigua del campus.", en: "The oldest house on campus." } },
    { id: "ingenieria", name: "Ingeniería Industrial", kind: "campus", x: -108, z: 78, y: 27, maxD: 420, prio: 52, hours: until(21), note: { es: "Salas de cómputo y mucho Excel.", en: "Computer labs and a lot of Excel." } },
    { id: "gimnasio", name: "Estadio Américo Montanini", kind: "sport", icon: Dumbbell, x: 222, z: 420, y: 2, maxD: 1100, prio: 58, hours: until(18), note: { es: "El templo del fútbol, a una cuadra de la U.", en: "The football temple, a block from campus." } },
    { id: "colores", name: "Silla de Colores", kind: "food", x: -10, z: 366, y: 1, maxD: 700, prio: 40, hours: until(22), note: { es: "Cafecito para trabajos en grupo.", en: "Little café for group projects." } },
];

export const placeById = (id: string) => PLACES.find((p) => p.id === id) as Place;

/** Names with no pin: areas around the campus. */
export const AREA_LABELS = [
    { text: "VEREDA PEDREGAL", x: 250, z: -480, minD: 380 },
    { text: "MIRADORES DE LA UIS", x: 40, z: -270, minD: 420 },
    { text: "UNIVERSIDAD", x: -95, z: 442, minD: 420 },
];

export interface Friend {
    id: string;
    name: string;
    img: string;
    doing: Text;
    near: string;
    /** Loop they stroll around, in metres. */
    path: [number, number][];
}

// Invented people; the portraits come from the project's own concept art.
export const FRIENDS: Friend[] = [
    { id: "santi", name: "Santi", img: "santi.webp", near: "biblioteca", doing: { es: "Estudiando con audífonos", en: "Studying with headphones on" }, path: [[-150, 20], [-72, 20], [-72, -8], [-150, -8]] },
    { id: "vale", name: "Vale", img: "vale.webp", near: "che", doing: { es: "En la plazoleta, ¡cáele!", en: "At the plaza, come over!" }, path: [[8, 24], [36, 32], [36, 104], [10, 104]] },
    { id: "nico", name: "Nico", img: "nico.webp", near: "estadio", doing: { es: "Trotando en la pista", en: "Jogging on the track" }, path: [[180, -72], [230, -98], [282, -58], [232, -30]] },
    { id: "dani", name: "Dani", img: "dani.webp", near: "comedores", doing: { es: "Haciendo fila pa' almorzar", en: "In line for lunch" }, path: [[2, -100], [-10, -146], [-34, -146], [-30, -96]] },
];

export interface CampusEvent {
    id: string;
    title: Text;
    time: Text;
    place: string;
    going: number;
    icon: PlaceKind;
}

export const EVENTS: CampusEvent[] = [
    { id: "cine", title: { es: "Cine foro: cortos santandereanos", en: "Film night: local shorts" }, time: { es: "3:00 p. m.", en: "3:00 PM" }, place: "auditorio", going: 48, icon: "arts" },
    { id: "ajedrez", title: { es: "Ajedrez y tinto", en: "Chess and coffee" }, time: { es: "4:30 p. m.", en: "4:30 PM" }, place: "biblioteca", going: 12, icon: "study" },
    { id: "toque", title: { es: "Toque acústico en la plazoleta", en: "Acoustic set at the plaza" }, time: { es: "5:00 p. m.", en: "5:00 PM" }, place: "che", going: 73, icon: "arts" },
    { id: "picadito", title: { es: "Picadito mixto", en: "Mixed pick-up football" }, time: { es: "6:00 p. m.", en: "6:00 PM" }, place: "cancha", going: 16, icon: "sport" },
];

/** Invented account shown in Perfil and in the search bar avatar. */
export const ME = { initial: "C", name: "Cata Rincón", handle: "@cata.parcha", email: "cata.rincon@example.com" };

/** The puck: next to Calle 11, two blocks south of the campus gate. */
export const PUCK = { x: 12, z: 424 };

/** Campus gate, where every walking route goes in. */
const ROUTE_IN: [number, number][] = [[PUCK.x, PUCK.z], [PUCK.x, 402], [63, 402], [63, 366], [94, 340], [94, 304], [63, 280], [63, 116]];

export const routeTo = (p: Place): [number, number][] => {
    // Places in the city are reached from Carrera 27, not through the gate.
    if (p.z > 240) return [[PUCK.x, PUCK.z], [PUCK.x, 402], [63, 402], [63, p.z], [p.x, p.z]];
    if (p.x > 58) return [...ROUTE_IN, [150, 104], ...(p.z < 0 ? ([[150, 20], [153, -64]] as [number, number][]) : []), [p.x, p.z]];
    const inner: [number, number][] = [[10, 104], [8, 24]];
    if (p.z > 28) return [...ROUTE_IN, inner[0], [p.x, 104], [p.x, p.z]];
    if (p.z > -60) return [...ROUTE_IN, ...inner, [p.x, 20], [p.x, p.z]];
    return [...ROUTE_IN, ...inner, [2, -84], [p.x, -84], [p.x, p.z]];
};
