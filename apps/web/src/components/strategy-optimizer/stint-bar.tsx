import type {
  StrategyActual,
  StrategyNeutralWindow,
  StrategyOptimal,
} from "@/lib/contracts";
import { compoundColour, compoundLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface StintSegment {
  compound: string;
  lapStart: number;
  lapEnd: number;
}

const NEUTRAL_COLOURS: Record<
  StrategyNeutralWindow["kind"],
  { band: string; swatch: string }
> = {
  SC: { band: "rgba(245, 158, 11, 0.12)", swatch: "#f59e0b" },
  VSC: { band: "rgba(56, 189, 248, 0.12)", swatch: "#38bdf8" },
  RED: { band: "rgba(239, 68, 68, 0.12)", swatch: "#ef4444" },
};

const NEUTRAL_KINDS: StrategyNeutralWindow["kind"][] = ["SC", "VSC", "RED"];

/** Chronological stint segments for an actual driver run. */
export function actualSegments(actual: StrategyActual): StintSegment[] {
  return [...actual.stints]
    .sort((a, b) => a.lap_start - b.lap_start)
    .map((stint) => ({
      compound: stint.compound,
      lapStart: stint.lap_start,
      lapEnd: stint.lap_end,
    }));
}

/** Rebuild stint segments for a modelled optimal plan. */
export function optimalSegments(
  plan: StrategyOptimal,
  totalLaps: number,
): StintSegment[] {
  const compounds = plan.compounds;
  if (compounds.length === 0) return [];

  const lengths = plan.stint_lengths;
  const hasLengths =
    lengths.length === compounds.length && lengths.every((length) => length > 0);

  if (hasLengths) {
    let lap = 1;
    return compounds
      .map((compound, index) => {
        const length = lengths[index] ?? 0;
        const lapStart = lap;
        const lapEnd = Math.min(lapStart + length - 1, totalLaps);
        lap = lapEnd + 1;
        return { compound, lapStart, lapEnd };
      })
      .filter((segment) => segment.lapEnd >= segment.lapStart);
  }

  // Fall back to pit laps when stint lengths are missing or inconsistent.
  const pitLaps = [...plan.pit_laps].sort((a, b) => a - b);
  const segments: StintSegment[] = [];
  let start = 1;
  compounds.forEach((compound, index) => {
    const isLast = index === compounds.length - 1;
    const end = isLast
      ? totalLaps
      : Math.min(pitLaps[index] ?? totalLaps, totalLaps);
    if (end >= start) {
      segments.push({ compound, lapStart: start, lapEnd: end });
    }
    start = end + 1;
  });
  return segments;
}

export function signedSeconds(value: number): string {
  const sign = value >= 0 ? "+" : "−";
  return `${sign}${Math.abs(value).toFixed(3)}s`;
}

export function deltaToneClass(value: number | null | undefined): string {
  if (value === null || value === undefined || Math.abs(value) < 0.0005) {
    return "text-zinc-500";
  }
  return value < 0 ? "text-emerald-400" : "text-zinc-300";
}

function compoundInitial(compound: string): string {
  const label = compoundLabel(compound);
  return label === "—" ? "?" : label.charAt(0);
}

function segmentTextColour(compound: string): string {
  const upper = compound.toUpperCase();
  return upper === "WET" || upper === "INTERMEDIATE"
    ? "rgba(255,255,255,0.82)"
    : "rgba(9,9,11,0.72)";
}

export function NeutralWindowLegend({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-zinc-500",
        className,
      )}
    >
      {NEUTRAL_KINDS.map((kind) => (
        <span key={kind} className="flex items-center gap-1.5">
          <span
            className="h-2 w-2 rounded-sm"
            style={{ backgroundColor: NEUTRAL_COLOURS[kind].swatch }}
          />
          {kind}
        </span>
      ))}
    </div>
  );
}

export interface StintBarProps {
  title: string;
  subtitle?: string;
  teamColour?: string;
  segments: StintSegment[];
  pitLaps: number[];
  totalLaps: number;
  windows: StrategyNeutralWindow[];
  stops: number;
  delta: number | null;
  baseline?: boolean;
  muted?: boolean;
  hint?: string;
  emphasized?: boolean;
  className?: string;
}

export function StintBar({
  title,
  subtitle,
  teamColour,
  segments,
  pitLaps,
  totalLaps,
  windows,
  stops,
  delta,
  baseline = false,
  muted = false,
  hint,
  emphasized = false,
  className,
}: StintBarProps) {
  const safeTotal = Math.max(totalLaps, 1);
  const sequence = segments
    .map(
      (segment) =>
        `${compoundInitial(segment.compound)}(${segment.lapStart}-${segment.lapEnd})`,
    )
    .join(" → ");

  const deltaLabel = baseline
    ? "baseline"
    : delta === null
      ? "—"
      : signedSeconds(delta);

  return (
    <div
      className={cn(
        "relative flex flex-col gap-2 rounded-lg border bg-surface-2/40 p-3",
        emphasized
          ? "border-accent/50 bg-accent/[0.045]"
          : "border-line/80",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {teamColour ? (
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: teamColour }}
              />
            ) : null}
            <h4 className="truncate text-[11px] font-semibold uppercase tracking-wide text-zinc-300">
              {title}
            </h4>
            {baseline ? (
              <span className="shrink-0 rounded border border-accent/40 bg-accent/10 px-1 text-[9px] font-semibold uppercase tracking-wide text-accent">
                best
              </span>
            ) : null}
          </div>
          {subtitle ? (
            <p className="truncate text-[10px] text-zinc-500">{subtitle}</p>
          ) : null}
        </div>
        <div
          title={baseline ? undefined : "Delta to theoretical optimal"}
          className={cn(
            "tabular shrink-0 text-right text-xs font-semibold",
            baseline ? "text-accent" : deltaToneClass(delta),
          )}
        >
          {deltaLabel}
        </div>
      </div>

      <div
        className={cn(
          "relative h-8 w-full overflow-hidden rounded bg-zinc-950/70 ring-1 ring-inset ring-white/5",
          muted && "border border-dashed border-line bg-transparent",
        )}
      >
        {muted ? (
          <span className="absolute inset-0 flex items-center justify-center text-[10px] text-zinc-600">
            {hint ?? "—"}
          </span>
        ) : (
          <>
            {segments.map((segment, index) => {
              const left = ((segment.lapStart - 1) / safeTotal) * 100;
              const width =
                ((segment.lapEnd - segment.lapStart + 1) / safeTotal) * 100;
              return (
                <div
                  key={`${segment.compound}-${segment.lapStart}-${index}`}
                  className="absolute inset-y-0 flex items-center justify-center border-r border-black/25 last:border-r-0"
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    backgroundColor: compoundColour(segment.compound),
                  }}
                  title={`${compoundLabel(segment.compound)} · L${segment.lapStart}–${segment.lapEnd}`}
                >
                  {width > 8 ? (
                    <span
                      className="pointer-events-none text-[9px] font-bold"
                      style={{ color: segmentTextColour(segment.compound) }}
                    >
                      {compoundLabel(segment.compound)}
                    </span>
                  ) : null}
                </div>
              );
            })}

            {windows.map((window, index) => {
              const colour = NEUTRAL_COLOURS[window.kind];
              const left = ((window.lap_start - 1) / safeTotal) * 100;
              const width =
                ((window.lap_end - window.lap_start + 1) / safeTotal) * 100;
              return (
                <div
                  key={`${window.kind}-${window.lap_start}-${index}`}
                  className="pointer-events-none absolute inset-y-0 z-10"
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    backgroundColor: colour.band,
                  }}
                  title={`${window.kind} · L${window.lap_start}–${window.lap_end}`}
                />
              );
            })}

            {pitLaps.map((lap, index) => {
              if (lap <= 0 || lap > safeTotal) return null;
              return (
                <span
                  key={`pit-${lap}-${index}`}
                  className="pointer-events-none absolute inset-y-0 z-20 w-[2px] -translate-x-1/2 bg-zinc-950/90"
                  style={{ left: `${(lap / safeTotal) * 100}%` }}
                >
                  <span className="absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-zinc-100 ring-1 ring-zinc-950" />
                </span>
              );
            })}
          </>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "min-w-0 break-words font-mono text-[10px] leading-snug",
            muted ? "text-zinc-600" : "text-zinc-500",
          )}
          title={muted ? undefined : sequence}
        >
          {muted ? (hint ?? "No driver selected") : sequence || "—"}
        </span>
        {muted ? null : (
          <span className="tabular shrink-0 text-[10px] text-zinc-500">
            {stops} {stops === 1 ? "stop" : "stops"}
          </span>
        )}
      </div>
    </div>
  );
}
