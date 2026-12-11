import { X } from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import type { DriverLike, LapLike, StintRow } from "@/lib/contracts";
import { formatDelta, formatLapTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const WATCHLIST_STORAGE_KEY = "f1.watchlist.v1";

/** Minimum pace gain (seconds per lap) that counts as a possible undercut. */
const UNDERCUT_GAIN_SECONDS = 0.3;

export type WatchlistRuleKind = "lap_under" | "undercut";

export interface WatchlistRule {
  id: string;
  kind: WatchlistRuleKind;
  driver_number: number;
  threshold?: number;
}

export interface WatchlistHit {
  key: string;
  rule_id: string;
  kind: WatchlistRuleKind;
  driver_number: number;
  acronym: string;
  team_colour: string;
  lap: number;
  summary: string;
  detail: string;
}

export interface WatchlistPanelProps {
  laps: LapLike[];
  stints: StintRow[];
  drivers: DriverLike[];
  lap?: number;
}

interface DriverInfo {
  acronym: string;
  team_colour: string;
}

function isRule(value: unknown): value is WatchlistRule {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.id !== "string") return false;
  if (candidate.kind !== "lap_under" && candidate.kind !== "undercut") {
    return false;
  }
  if (typeof candidate.driver_number !== "number") return false;
  if (
    candidate.threshold !== undefined &&
    typeof candidate.threshold !== "number"
  ) {
    return false;
  }
  return true;
}

function loadRules(): WatchlistRule[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isRule);
  } catch {
    return [];
  }
}

function createRuleId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function averageLapTime(laps: LapLike[], from: number, to: number): number | null {
  let sum = 0;
  let count = 0;
  for (const lap of laps) {
    if (lap.lap_number < from || lap.lap_number > to) continue;
    if (lap.lap_time === null || !Number.isFinite(lap.lap_time)) continue;
    sum += lap.lap_time;
    count += 1;
  }
  return count > 0 ? sum / count : null;
}

function kindLabel(kind: WatchlistRuleKind): string {
  return kind === "lap_under" ? "Lap under" : "Undercut watch";
}

export function WatchlistPanel({
  laps,
  stints,
  drivers,
  lap,
}: WatchlistPanelProps) {
  const [rules, setRules] = useState<WatchlistRule[]>(loadRules);
  const [driverNumber, setDriverNumber] = useState("");
  const [kind, setKind] = useState<WatchlistRuleKind>("lap_under");
  const [thresholdInput, setThresholdInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const idPrefix = useId();

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(rules));
    } catch {
      // Storage can be unavailable (private mode / quota); the panel still works.
    }
  }, [rules]);

  const sortedDrivers = useMemo(
    () => [...drivers].sort((a, b) => a.acronym.localeCompare(b.acronym)),
    [drivers],
  );

  const driverInfo = useMemo(() => {
    const map = new Map<number, DriverInfo>();
    for (const driver of drivers) {
      map.set(driver.driver_number, {
        acronym: driver.acronym,
        team_colour: driver.team_colour,
      });
    }
    for (const stint of stints) {
      if (!map.has(stint.driver_number)) {
        map.set(stint.driver_number, {
          acronym: stint.acronym,
          team_colour: stint.team_colour,
        });
      }
    }
    for (const item of laps) {
      if (!map.has(item.driver_number)) {
        map.set(item.driver_number, {
          acronym: item.acronym,
          team_colour: "#71717a",
        });
      }
    }
    return map;
  }, [drivers, stints, laps]);

  const lapsByDriver = useMemo(() => {
    const map = new Map<number, LapLike[]>();
    for (const item of laps) {
      const list = map.get(item.driver_number);
      if (list) {
        list.push(item);
      } else {
        map.set(item.driver_number, [item]);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.lap_number - b.lap_number);
    }
    return map;
  }, [laps]);

  const stintsByDriver = useMemo(() => {
    const map = new Map<number, StintRow[]>();
    for (const stint of stints) {
      const list = map.get(stint.driver_number);
      if (list) {
        list.push(stint);
      } else {
        map.set(stint.driver_number, [stint]);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.lap_start - b.lap_start);
    }
    return map;
  }, [stints]);

  const hits = useMemo<WatchlistHit[]>(() => {
    const result: WatchlistHit[] = [];

    for (const rule of rules) {
      const info = driverInfo.get(rule.driver_number);
      const acronym = info?.acronym ?? `#${rule.driver_number}`;
      const teamColour = info?.team_colour ?? "#71717a";
      const driverLaps = lapsByDriver.get(rule.driver_number) ?? [];

      if (rule.kind === "lap_under") {
        const threshold = rule.threshold;
        if (threshold === undefined || !Number.isFinite(threshold)) continue;

        for (const item of driverLaps) {
          if (item.lap_time === null || !Number.isFinite(item.lap_time)) {
            continue;
          }
          if (item.lap_time >= threshold) continue;
          result.push({
            key: `${rule.id}:${item.lap_number}`,
            rule_id: rule.id,
            kind: rule.kind,
            driver_number: rule.driver_number,
            acronym,
            team_colour: teamColour,
            lap: item.lap_number,
            summary: `Lap ${item.lap_number} under ${formatLapTime(threshold)}`,
            detail: `${formatLapTime(item.lap_time)} < ${formatLapTime(threshold)}`,
          });
        }
        continue;
      }

      const driverStints = stintsByDriver.get(rule.driver_number) ?? [];
      for (let index = 1; index < driverStints.length; index += 1) {
        const stint = driverStints[index];
        const previous = driverStints[index - 1];
        if (!stint || !previous || stint.lap_start <= 1) continue;

        const currentAverage = averageLapTime(
          driverLaps,
          stint.lap_start,
          stint.lap_start + 2,
        );
        const previousAverage =
          averageLapTime(driverLaps, previous.lap_start, previous.lap_end) ??
          previous.avg_lap_time;
        if (
          currentAverage === null ||
          previousAverage === null ||
          !Number.isFinite(currentAverage) ||
          !Number.isFinite(previousAverage)
        ) {
          continue;
        }

        const gain = previousAverage - currentAverage;
        if (gain < UNDERCUT_GAIN_SECONDS) continue;

        result.push({
          key: `${rule.id}:${stint.lap_start}`,
          rule_id: rule.id,
          kind: rule.kind,
          driver_number: rule.driver_number,
          acronym,
          team_colour: teamColour,
          lap: stint.lap_start,
          summary: `possible undercut at L${stint.lap_start}`,
          detail: `${formatDelta(gain)} faster than previous stint`,
        });
      }
    }

    return result.sort(
      (a, b) => b.lap - a.lap || a.acronym.localeCompare(b.acronym),
    );
  }, [rules, driverInfo, lapsByDriver, stintsByDriver]);

  const effectiveDriver =
    driverNumber === ""
      ? sortedDrivers[0]
        ? String(sortedDrivers[0].driver_number)
        : ""
      : driverNumber;

  const hasData = sortedDrivers.length > 0 && (laps.length > 0 || stints.length > 0);

  const handleAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedDriver = Number(effectiveDriver);
    if (!Number.isFinite(parsedDriver) || effectiveDriver === "") {
      setError("Pick a driver first.");
      return;
    }

    let threshold: number | undefined;
    if (kind === "lap_under") {
      const parsedThreshold = Number.parseFloat(thresholdInput);
      if (!Number.isFinite(parsedThreshold) || parsedThreshold <= 0) {
        setError("Enter a lap time in seconds, for example 92.000.");
        return;
      }
      threshold = parsedThreshold;
    }

    setRules((current) => [
      ...current,
      {
        id: createRuleId(),
        kind,
        driver_number: parsedDriver,
        ...(threshold === undefined ? {} : { threshold }),
      },
    ]);
    setThresholdInput("");
    setError(null);
  };

  const removeRule = (id: string) => {
    setRules((current) => current.filter((rule) => rule.id !== id));
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Watchlist</CardTitle>
        <CardDescription>
          Automatic alerts for lap-time targets and strategy swings
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!hasData ? (
          <p className="py-6 text-center text-sm text-zinc-500">
            No drivers or lap data available to watch.
          </p>
        ) : (
          <>
            <form onSubmit={handleAdd} className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_96px_auto]">
                <div className="space-y-1">
                  <label
                    htmlFor={`${idPrefix}-driver`}
                    className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500"
                  >
                    Driver
                  </label>
                  <Select
                    id={`${idPrefix}-driver`}
                    value={effectiveDriver}
                    onChange={(event) => setDriverNumber(event.target.value)}
                  >
                    {sortedDrivers.map((driver) => (
                      <option
                        key={driver.driver_number}
                        value={String(driver.driver_number)}
                      >
                        {driver.acronym}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`${idPrefix}-kind`}
                    className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500"
                  >
                    Rule
                  </label>
                  <Select
                    id={`${idPrefix}-kind`}
                    value={kind}
                    onChange={(event) => {
                      setKind(event.target.value as WatchlistRuleKind);
                      setError(null);
                    }}
                  >
                    <option value="lap_under">Lap under</option>
                    <option value="undercut">Undercut watch</option>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`${idPrefix}-threshold`}
                    className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500"
                  >
                    Threshold
                  </label>
                  <input
                    id={`${idPrefix}-threshold`}
                    type="number"
                    inputMode="decimal"
                    step="0.001"
                    min="0"
                    placeholder="92.000"
                    value={thresholdInput}
                    required={kind === "lap_under"}
                    disabled={kind !== "lap_under"}
                    onChange={(event) => setThresholdInput(event.target.value)}
                    className="tabular h-9 w-full rounded-md border border-line bg-surface-2 px-3 text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 hover:border-white/20 focus:border-white/30 focus:ring-1 focus:ring-white/15 disabled:opacity-50"
                  />
                </div>

                <div className="flex items-end">
                  <Button type="submit" size="sm" className="h-9">
                    Add rule
                  </Button>
                </div>
              </div>
              {error ? (
                <p className="text-[11px] text-accent">{error}</p>
              ) : (
                <p className="text-[11px] text-zinc-500">
                  {kind === "lap_under"
                    ? "Alerts when a lap is faster than the threshold."
                    : "Flags a stint whose opening pace gains 0.3s or more."}
                </p>
              )}
            </form>

            {rules.length > 0 ? (
              <ul className="space-y-1.5">
                {rules.map((rule) => {
                  const info = driverInfo.get(rule.driver_number);
                  return (
                    <li
                      key={rule.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor: info?.team_colour ?? "#71717a",
                          }}
                        />
                        <span className="font-medium text-zinc-200">
                          {info?.acronym ?? `#${rule.driver_number}`}
                        </span>
                        <span className="text-zinc-400">
                          {kindLabel(rule.kind)}
                        </span>
                        {rule.kind === "lap_under" &&
                        rule.threshold !== undefined ? (
                          <span className="tabular truncate text-zinc-500">
                            &lt; {formatLapTime(rule.threshold)}
                          </span>
                        ) : null}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 shrink-0"
                        aria-label={`Remove ${kindLabel(rule.kind)} rule for ${
                          info?.acronym ?? `driver ${rule.driver_number}`
                        }`}
                        onClick={() => removeRule(rule.id)}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-md border border-dashed border-line px-3 py-2 text-[11px] text-zinc-500">
                No rules yet. Add one above to start watching.
              </p>
            )}

            <div className="space-y-1.5" aria-live="polite">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Live results
                </span>
                <span className="tabular text-[11px] text-zinc-500">
                  {hits.length} {hits.length === 1 ? "hit" : "hits"}
                </span>
              </div>

              {hits.length === 0 ? (
                <p className="rounded-md border border-line bg-surface-2/40 px-3 py-3 text-center text-[11px] text-zinc-500">
                  No alerts triggered yet.
                </p>
              ) : (
                <ul className="max-h-72 space-y-1 overflow-y-auto pr-1">
                  {hits.map((hit) => {
                    const active = lap !== undefined && hit.lap === lap;
                    return (
                      <li
                        key={hit.key}
                        data-active={active ? "true" : undefined}
                        className={cn(
                          "flex items-center gap-2.5 rounded-md border px-2.5 py-1.5 transition-colors",
                          active
                            ? "border-accent/60 bg-accent-soft/30"
                            : "border-line bg-surface-2/40",
                        )}
                      >
                        <Badge
                          className={cn(
                            "tabular shrink-0",
                            active
                              ? "border-accent/50 bg-accent-soft text-accent"
                              : "text-zinc-300",
                          )}
                        >
                          L{hit.lap}
                        </Badge>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs text-zinc-200">
                            {hit.summary}
                          </p>
                          <p className="tabular truncate text-[11px] text-zinc-500">
                            {hit.detail}
                          </p>
                        </div>
                        <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-zinc-400">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: hit.team_colour }}
                          />
                          {hit.acronym}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
