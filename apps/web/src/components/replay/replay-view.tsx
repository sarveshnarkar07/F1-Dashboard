import type { EChartsOption } from "echarts";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { EChart } from "@/components/charts/echart";
import {
  AXIS_LABEL,
  AXIS_LINE,
  AXIS_NAME,
  SPLIT_LINE,
  TOOLTIP,
} from "@/components/charts/theme";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ReplayData } from "@/lib/contracts";
import { compoundColour, compoundLabel } from "@/lib/format";

export interface ReplayViewProps {
  data: ReplayData;
  lap: number;
  onLapChange: (lap: number) => void;
}

type Stint = ReplayData["stints"][number];
type RaceControlEvent = ReplayData["race_control"][number];

interface DriverStintRow {
  driverNumber: number;
  acronym: string;
  teamColour: string;
  segments: Stint[];
}

function flagLabel(event: RaceControlEvent): string {
  const flag = event.flag?.toUpperCase();
  return flag || event.category.toUpperCase();
}

function flagTone(event: RaceControlEvent): string {
  const category = event.category.toUpperCase();
  const flag = event.flag?.toUpperCase() ?? "";
  const message = event.message.toUpperCase();
  if (flag === "RED" || category === "RED" || message.includes("RED FLAG")) {
    return "border-red-500/40 bg-red-500/15 text-red-400";
  }
  if (category.includes("SAFETY") || message.includes("SAFETY CAR")) {
    return "border-amber-400/40 bg-amber-400/15 text-amber-300";
  }
  return "border-line bg-surface-2 text-zinc-300";
}

export function ReplayView({ data, lap, onLapChange }: ReplayViewProps) {
  const [playing, setPlaying] = useState(false);

  const totalLaps = data.total_laps;
  const maxLap = Math.max(totalLaps, 1);
  const safeLap = Math.min(Math.max(lap, 0), maxLap);

  useEffect(() => {
    if (!playing) return;
    if (lap >= totalLaps) {
      setPlaying(false);
      return;
    }
    const id = window.setInterval(() => {
      onLapChange(lap + 1);
    }, 700);
    return () => window.clearInterval(id);
  }, [playing, lap, totalLaps, onLapChange]);

  const togglePlay = () => {
    if (!playing && lap >= totalLaps) {
      onLapChange(0);
    }
    setPlaying((value) => !value);
  };

  const option = useMemo<EChartsOption>(() => {
    const total = Math.max(data.total_laps, 1);
    const cursorLap = Math.min(Math.max(lap, 0), total);

    let maxPosition = 1;
    for (const driver of data.positions) {
      for (const point of driver.points) {
        if (point.position > maxPosition) maxPosition = point.position;
      }
    }

    const positionSeries = data.positions.map((driver) => ({
      name: driver.acronym,
      type: "line" as const,
      xAxisIndex: 0,
      yAxisIndex: 0,
      step: "end" as const,
      showSymbol: false,
      connectNulls: true,
      data: driver.points
        .filter((point) => Number.isFinite(point.position))
        .map((point) => [point.lap, point.position] as [number, number]),
      lineStyle: { width: 1.5, color: driver.team_colour },
      itemStyle: { color: driver.team_colour },
      emphasis: { focus: "series" as const },
    }));

    const gapSeries = data.gaps.map((driver) => ({
      name: driver.acronym,
      type: "line" as const,
      xAxisIndex: 1,
      yAxisIndex: 1,
      showSymbol: false,
      connectNulls: true,
      data: driver.points
        .filter((point) => Number.isFinite(point.gap))
        .map((point) => [point.lap, point.gap] as [number, number]),
      lineStyle: { width: 1.4, color: driver.team_colour },
      itemStyle: { color: driver.team_colour },
      emphasis: { focus: "series" as const },
    }));

    const cursorSeries = (xAxisIndex: number, yAxisIndex: number) => ({
      name: `cursor-${yAxisIndex}`,
      type: "line" as const,
      xAxisIndex,
      yAxisIndex,
      data: [] as [number, number][],
      silent: true,
      tooltip: { show: false },
      markLine: {
        silent: true,
        symbol: "none" as const,
        animation: false,
        label: { show: false },
        lineStyle: {
          color: "#f4f4f5",
          width: 1,
          type: "dashed" as const,
          opacity: 0.6,
        },
        data: [{ xAxis: cursorLap }],
      },
    });

    const legendNames = [
      ...new Set([
        ...data.positions.map((driver) => driver.acronym),
        ...data.gaps.map((driver) => driver.acronym),
      ]),
    ];

    return {
      backgroundColor: "transparent",
      animation: false,
      axisPointer: { link: [{ xAxisIndex: "all" }] },
      tooltip: {
        trigger: "axis",
        ...TOOLTIP,
        axisPointer: { type: "line", lineStyle: { color: "#3f3f46" } },
      },
      legend: {
        type: "scroll",
        bottom: 0,
        data: legendNames,
        itemWidth: 12,
        itemHeight: 8,
        textStyle: { color: "#a1a1aa", fontSize: 11 },
        pageIconColor: "#a1a1aa",
        pageTextStyle: { color: "#71717a" },
      },
      grid: [
        { left: 48, right: 24, top: 28, height: 176 },
        { left: 48, right: 24, top: 252, height: 132 },
      ],
      xAxis: [
        {
          type: "value",
          gridIndex: 0,
          min: 0,
          max: total,
          axisLabel: { ...AXIS_LABEL, show: false },
          axisLine: AXIS_LINE,
          axisTick: { show: false },
          splitLine: { show: false },
        },
        {
          type: "value",
          gridIndex: 1,
          min: 0,
          max: total,
          name: "Lap",
          nameLocation: "middle",
          nameGap: 24,
          nameTextStyle: AXIS_NAME,
          axisLabel: AXIS_LABEL,
          axisLine: AXIS_LINE,
          axisTick: { show: false },
          splitLine: { show: false },
        },
      ],
      yAxis: [
        {
          type: "value",
          gridIndex: 0,
          inverse: true,
          min: 1,
          max: maxPosition,
          interval: 1,
          name: "Position",
          nameTextStyle: AXIS_NAME,
          axisLabel: AXIS_LABEL,
          axisLine: AXIS_LINE,
          axisTick: { show: false },
          splitLine: SPLIT_LINE,
        },
        {
          type: "value",
          gridIndex: 1,
          min: 0,
          name: "Gap (s)",
          nameTextStyle: AXIS_NAME,
          axisLabel: AXIS_LABEL,
          axisLine: AXIS_LINE,
          axisTick: { show: false },
          splitLine: SPLIT_LINE,
        },
      ],
      series: [
        ...positionSeries,
        ...gapSeries,
        cursorSeries(0, 0),
        cursorSeries(1, 1),
      ],
    };
  }, [data, lap]);

  const stintRows = useMemo<DriverStintRow[]>(() => {
    const map = new Map<number, DriverStintRow>();
    for (const stint of data.stints) {
      const existing = map.get(stint.driver_number);
      if (existing) {
        existing.segments.push(stint);
      } else {
        map.set(stint.driver_number, {
          driverNumber: stint.driver_number,
          acronym: stint.acronym,
          teamColour: stint.team_colour,
          segments: [stint],
        });
      }
    }
    return [...map.values()]
      .map((row) => ({
        ...row,
        segments: [...row.segments].sort((a, b) => a.lap_start - b.lap_start),
      }))
      .sort(
        (a, b) =>
          (a.segments[0]?.lap_start ?? 0) -
            (b.segments[0]?.lap_start ?? 0) ||
          a.acronym.localeCompare(b.acronym),
      );
  }, [data.stints]);

  const flags = useMemo(
    () => data.race_control.filter((event) => event.lap_number === lap),
    [data.race_control, lap],
  );

  const highlightPercent = Math.min(
    Math.max(((safeLap - 0.5) / maxLap) * 100, 0),
    100,
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Race Replay</CardTitle>
        <p className="text-xs text-zinc-500">
          Lap-by-lap order, gaps to leader and tire strategy
        </p>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onLapChange(Math.max(0, lap - 1))}
            disabled={lap <= 0}
            aria-label="Previous lap"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant={playing ? "outline" : "default"}
            size="sm"
            onClick={togglePlay}
            className="w-20"
          >
            {playing ? (
              <>
                <Pause className="h-3.5 w-3.5" /> Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" /> Play
              </>
            )}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onLapChange(Math.min(totalLaps, lap + 1))}
            disabled={lap >= totalLaps}
            aria-label="Next lap"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>

          <input
            type="range"
            min={0}
            max={maxLap}
            step={1}
            value={safeLap}
            onChange={(event) => onLapChange(Number(event.target.value))}
            className="min-w-[160px] flex-1 cursor-pointer accent-[#ff1801]"
            aria-label="Selected lap"
          />

          <span className="tabular text-xs text-zinc-300">
            Lap {lap} / {totalLaps}
          </span>
        </div>

        <EChart option={option} height={480} />

        {flags.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
              Race control
            </span>
            {flags.map((event, index) => (
              <div
                key={`${event.date}-${index}`}
                className="flex min-w-0 items-center gap-2 rounded-md border border-line bg-surface-2/60 px-2 py-1"
              >
                <Badge className={flagTone(event)}>{flagLabel(event)}</Badge>
                <span
                  className="max-w-[420px] truncate text-[11px] text-zinc-400"
                  title={event.message}
                >
                  {event.message}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Tire stints
          </div>
          {stintRows.length === 0 ? (
            <div className="text-xs text-zinc-500">No stint data</div>
          ) : (
            stintRows.map((row) => (
              <div key={row.driverNumber} className="flex items-center gap-3">
                <div className="flex w-12 shrink-0 items-center gap-1.5 text-[11px] font-medium text-zinc-400">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: row.teamColour }}
                  />
                  {row.acronym}
                </div>
                <div className="relative h-5 flex-1 overflow-hidden rounded bg-surface-2">
                  {row.segments.map((segment) => {
                    const laps = Math.max(
                      segment.lap_end - segment.lap_start + 1,
                      1,
                    );
                    const left = ((segment.lap_start - 1) / maxLap) * 100;
                    const width = (laps / maxLap) * 100;
                    return (
                      <div
                        key={`${row.driverNumber}-${segment.stint}`}
                        className="absolute inset-y-0 flex items-center justify-center overflow-hidden border-r border-black/40 text-[9px] font-bold text-black/70"
                        style={{
                          left: `${left}%`,
                          width: `${width}%`,
                          backgroundColor: compoundColour(segment.compound),
                        }}
                        title={`${segment.acronym} · ${compoundLabel(
                          segment.compound,
                        )} · L${segment.lap_start}–${segment.lap_end}`}
                      >
                        {width > 6 ? compoundLabel(segment.compound) : null}
                      </div>
                    );
                  })}
                  <div
                    className="pointer-events-none absolute inset-y-0 w-px bg-white/80"
                    style={{
                      left: `${highlightPercent}%`,
                      boxShadow: "0 0 6px rgba(255,255,255,0.65)",
                    }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
