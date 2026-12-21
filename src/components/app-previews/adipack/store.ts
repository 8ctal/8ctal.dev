import { useReducer } from "react";

import type { AdipackStrings } from "./strings";

// Every code, name, quantity and date here is invented. The real app is a
// client's internal tool and none of its data may be shown.

export type Kind = "in" | "out" | "adjust";

export interface Item {
    code: string;
    /** Key into strings.items, so descriptions follow the site language;
     * null while the item has no description. */
    description: string | null;
    /** Text typed by the visitor, which wins over `description`. */
    customDescription?: string;
    quantity: number;
}

export interface Movement {
    id: number;
    code: string;
    kind: Kind;
    delta: number;
    before: number;
    /** Minutes before "now"; 0 for the visitor's own. */
    age: number;
    user: string;
    employee?: string;
    machine?: string;
    cancelled?: boolean;
}

export interface Store {
    items: Item[];
    movements: Movement[];
    nextId: number;
}

export const EMPLOYEES = ["Valeria", "Tomás", "Renata", "Iván"];
export const USERS = ["demo_bodega", "demo_turno2", "demo_compras"];
const MACHINES = ["LN-1", "LN-2", "LN-3"];

const ITEMS: [string, string | null, number][] = [
    ["HRR-1013", "d1", 14],
    ["ROD-2206", "d2", 38],
    ["BND-3140", "d3", 6],
    ["EPI-4002", "d4", 120],
    ["SNS-5120", "d5", 9],
    ["HRR-1180", "d6", 3],
    ["LUB-6005", "d7", 21],
    ["ELE-7010", "d8", 64],
    ["MED-8150", null, 5],
    ["VLV-9012", null, 17],
];

/** What "fill in descriptions" finds for the two items that lack one. */
const MISSING_DESCRIPTIONS: Record<string, string> = { "MED-8150": "d9", "VLV-9012": "d10" };

const MOVEMENTS: Omit<Movement, "id">[] = [
    { code: "HRR-1013", kind: "in", delta: 4, before: 10, age: 12, user: USERS[0] },
    { code: "ROD-2206", kind: "out", delta: -2, before: 40, age: 25, user: USERS[0], employee: "Valeria", machine: MACHINES[0] },
    { code: "BND-3140", kind: "adjust", delta: 1, before: 5, age: 48, user: USERS[1] },
    { code: "EPI-4002", kind: "out", delta: -10, before: 130, age: 75, user: USERS[0], employee: "Tomás", machine: MACHINES[1] },
    { code: "SNS-5120", kind: "in", delta: 5, before: 4, age: 130, user: USERS[2] },
    { code: "HRR-1180", kind: "out", delta: -1, before: 4, age: 190, user: USERS[1], employee: "Renata", machine: MACHINES[2] },
    { code: "LUB-6005", kind: "in", delta: 12, before: 9, age: 260, user: USERS[2] },
    { code: "ELE-7010", kind: "out", delta: -6, before: 70, age: 1500, user: USERS[0], employee: "Valeria", machine: MACHINES[0] },
    { code: "MED-8150", kind: "in", delta: 5, before: 0, age: 1620, user: USERS[1] },
    { code: "VLV-9012", kind: "out", delta: -3, before: 20, age: 3100, user: USERS[0], employee: "Iván", machine: MACHINES[1] },
];

/** Rows of the pretend spreadsheet in the bulk upload. */
export const IMPORT_ROWS: [string, number][] = [["EPI-4002", 40], ["ELE-7010", 25], ["BND-3140", 8]];

const initialStore = (): Store => ({
    items: ITEMS.map(([code, description, quantity]) => ({ code, description, quantity })),
    movements: MOVEMENTS.map((movement, id) => ({ ...movement, id })),
    nextId: MOVEMENTS.length,
});

export interface Registration {
    code: string;
    kind: Kind;
    delta: number;
    employee?: string;
}

type Action =
    | { type: "register"; entries: Registration[] }
    | { type: "cancel" | "restore"; id: number }
    | { type: "create"; code: string }
    | { type: "describe"; code: string; text: string }
    | { type: "fill" }
    | { type: "reset" };

const reducer = (state: Store, action: Action): Store => {
    const patchItem = (code: string, patch: (item: Item) => Partial<Item>) =>
        state.items.map((item) => (item.code === code ? { ...item, ...patch(item) } : item));

    switch (action.type) {
        case "register":
            return action.entries.reduce<Store>((store, entry) => {
                const item = store.items.find(({ code }) => code === entry.code);
                if (!item) return store;
                const movement: Movement = {
                    ...entry,
                    id: store.nextId,
                    before: item.quantity,
                    age: 0,
                    user: USERS[0],
                    machine: entry.employee ? MACHINES[store.nextId % MACHINES.length] : undefined,
                };
                return {
                    items: store.items.map((other) => (other === item ? { ...item, quantity: item.quantity + entry.delta } : other)),
                    movements: [movement, ...store.movements],
                    nextId: store.nextId + 1,
                };
            }, state);
        case "cancel":
        case "restore": {
            const cancelled = action.type === "cancel";
            const movement = state.movements.find(({ id }) => id === action.id);
            if (!movement || Boolean(movement.cancelled) === cancelled) return state;
            return {
                ...state,
                items: patchItem(movement.code, (item) => ({ quantity: item.quantity + (cancelled ? -movement.delta : movement.delta) })),
                movements: state.movements.map((other) => (other === movement ? { ...movement, cancelled } : other)),
            };
        }
        case "create":
            return { ...state, items: [{ code: action.code, description: null, quantity: 0 }, ...state.items] };
        case "describe":
            return { ...state, items: patchItem(action.code, () => ({ customDescription: action.text })) };
        case "fill":
            return {
                ...state,
                items: state.items.map((item) =>
                    item.description || item.customDescription ? item : { ...item, description: MISSING_DESCRIPTIONS[item.code] ?? "d1" }
                ),
            };
        case "reset":
            return initialStore();
    }
};

export const useStore = () => useReducer(reducer, undefined, initialStore);
export type Dispatch = ReturnType<typeof useStore>[1];

export const describe = (item: Item, t: AdipackStrings) => item.customDescription || (item.description ? t.items[item.description] : "");

export const ago = (minutes: number, t: AdipackStrings) => {
    if (minutes < 1) return t.now;
    if (minutes < 60) return t.minutesAgo(minutes);
    if (minutes < 1440) return t.hoursAgo(Math.floor(minutes / 60));
    return t.daysAgo(Math.floor(minutes / 1440));
};
