/** Format a lap time in seconds as `m:ss.mmm`. */
export function formatLapTime(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) {
    return "—";
  }
  const sign = seconds < 0 ? "-" : "";
  const value = Math.abs(seconds);
  const minutes = Math.floor(value / 60);
  const rest = value - minutes * 60;
  const secs = Math.floor(rest);
  const millis = Math.round((rest - secs) * 1000);
  const safeMillis = millis === 1000 ? 0 : millis;
  const carriedSecs = millis === 1000 ? secs + 1 : secs;
  if (minutes === 0) {
    return `${sign}${carriedSecs}.${String(safeMillis).padStart(3, "0")}`;
  }
  return `${sign}${minutes}:${String(carriedSecs).padStart(2, "0")}.${String(
    safeMillis,
  ).padStart(3, "0")}`;
}

export function formatDelta(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) {
    return "—";
  }
  const sign = seconds >= 0 ? "+" : "−";
  return `${sign}${Math.abs(seconds).toFixed(3)}`;
}

export function formatSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) {
    return "—";
  }
  return `${seconds.toFixed(2)}s`;
}

const COMPOUND_COLOURS: Record<string, string> = {
  SOFT: "#ef4444",
  MEDIUM: "#eab308",
  HARD: "#e4e4e7",
  INTERMEDIATE: "#22c55e",
  WET: "#3b82f6",
  UNKNOWN: "#71717a",
};

export function compoundColour(compound: string | null | undefined): string {
  if (!compound) return COMPOUND_COLOURS.UNKNOWN;
  return COMPOUND_COLOURS[compound.toUpperCase()] ?? COMPOUND_COLOURS.UNKNOWN;
}

export function compoundLabel(compound: string | null | undefined): string {
  if (!compound) return "—";
  const upper = compound.toUpperCase();
  if (upper === "INTERMEDIATE") return "INT";
  if (upper === "UNKNOWN") return "—";
  return upper;
}
