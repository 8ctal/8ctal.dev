/** Minutes trained per day, Monday first: this week, last week. */
export const WEEKS = [
    [28, 36, 52, 74, 40, 50, 22],
    [45, 0, 38, 60, 55, 72, 30],
];
/** Index of "today" in a week (Sunday, the dimmed bar in the design). */
export const TODAY = 6;

/** macros: [percent, grams] for carbs, protein and fats. Today, yesterday. */
export const NUTRITION = [
    { eaten: 1800, goal: 2300, macros: [[45, 203], [30, 135], [25, 63]] },
    { eaten: 2140, goal: 2300, macros: [[50, 268], [27, 144], [23, 55]] },
];

/** `name` indexes strings.workoutNames, `kind` strings.filters, `level`
 * strings.level. */
export const WORKOUTS = [
    { name: 0, kind: 1, mins: 60, kcal: 500, level: 2 },
    { name: 1, kind: 1, mins: 45, kcal: 360, level: 1 },
    { name: 2, kind: 2, mins: 25, kcal: 340, level: 2 },
    { name: 3, kind: 1, mins: 50, kcal: 430, level: 2 },
    { name: 4, kind: 3, mins: 20, kcal: 90, level: 0 },
    { name: 5, kind: 2, mins: 35, kcal: 310, level: 1 },
];

/** Workout per weekday; 6 is the rest day, which isn't in WORKOUTS. */
export const PLAN = [1, 5, 3, 2, 6, 4, 0];

/** Last seven weeks of minutes, calories and weight. */
export const TREND = [
    [168, 182, 175, 204, 196, 221, 210],
    [1480, 1620, 1550, 1830, 1760, 2040, 1980],
    [78.4, 78.1, 77.9, 77.2, 76.8, 76.5, 76.1],
];

export const clock = (seconds: number) =>
    `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** What the dashboard shows, derived from the minutes trained. */
export interface GymModel {
    minutes: number;
    sessionMins: number;
    kcal: number;
    points: number;
    move: number;
    exercise: number;
    stand: number;
    workouts: number;
    /** Minutes the visitor added on top of the opening state. */
    extra: number;
}
