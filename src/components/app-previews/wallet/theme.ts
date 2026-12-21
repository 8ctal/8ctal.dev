export const INK = "#0b1040";
export const MUTED = "#6b7396";
export const INDIGO = "#4f55f0";
export const GREEN = "#1fae84";
export const RED = "#ef4452";

export const money = (value: number) => `$${Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const signed = (value: number) => `${value < 0 ? "-" : "+"}${money(value)}`;
