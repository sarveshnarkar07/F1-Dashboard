import type { EChartsOption } from "echarts";
import { useMemo } from "react";

import { EChart } from "@/components/charts/echart";
import { TOOLTIP } from "@/components/charts/theme";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { TrackData, TrackPoint } from "@/lib/contracts";

const SECTOR_COLOURS = ["#71717a", "#fbbf24", "#f87171", "#60a5fa", "#a78bfa"];

interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function pathBounds(points: TrackPoint[]): Bounds {
  if (points.length === 0) {
    return { minX: -1, maxX: 1, minY: -1, maxY: 1 };
  }

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const point of points) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }

  // 10% padding keeps the layout stable across laps while leaving breathing room.
  const padX = Math.max((maxX - minX) * 0.1, 1);
  const padY = Math.max((maxY - minY) * 0.1, 1);

  return {
    minX: minX - padX,
    maxX: maxX + padX,
    minY: minY - padY,
    maxY: maxY + padY,
  };
}

function linePoints(points: TrackPoint[]): [number, number][] {
  return points.map((point) => [point.x, point.y]);
}

/**
 * Tooltip formatter kept outside the option object so the callback does not
 * rely on ECharts' wide `TopLevelFormatterParams` union.
 */
function formatCarTooltip(params: unknown): string {
  if (typeof params !== "object" || params === null || Array.isArray(params)) {
    return "";
  }

  const { name, value } = params as { name?: unknown; value?: unknown };
  const acronym = typeof name === "string" ? name : "";
  if (acronym.length === 0) return "";

  const values: unknown[] = Array.isArray(value) ? (value as unknown[]) : [];
  const rawPosition = values[2];
  const position =
    typeof rawPosition === "number" && rawPosition > 0 ? rawPosition : null;

  const place = position === null ? "—" : `P${position}`;
  return [
    `<div style="font-weight:600;color:#f4f4f5">${acronym}</div>`,
    `<div style="font-size:11px;color:#a1a1aa">${place}</div>`,
  ].join("");
}

export interface TrackViewProps {
  data: TrackData;
  lap: number;
  onLapChange: (lap: number) => void;
}

export function TrackView({ data, lap, onLapChange }: TrackViewProps) {
  const total = Math.max(data.total_laps, 0);
  const current = Math.min(Math.max(lap, 0), Math.max(total, 0));

  const option = useMemo<EChartsOption>(() => {
    const bounds = pathBounds(data.path);

    const trackSeries =
      data.sectors.length > 0
        ? data.sectors.map((sector, index) => ({
            name: `Sector ${index + 1}`,
            type: "line" as const,
            showSymbol: false,
            silent: true,
            tooltip: { show: false },
            data: linePoints(sector),
            lineStyle: {
              width: 4,
              color: SECTOR_COLOURS[index % SECTOR_COLOURS.length],
              cap: "round" as const,
              join: "round" as const,
            },
            z: 2,
          }))
        : [
            {
              name: "Track",
              type: "line" as const,
              showSymbol: false,
              silent: true,
              tooltip: { show: false },
              data: linePoints(data.path),
              lineStyle: {
                width: 4,
                color: SECTOR_COLOURS[0],
                cap: "round" as const,
                join: "round" as const,
              },
              z: 2,
            },
          ];

    const drsSeries = data.drs_segments.flatMap((segment, index) => {
      const start = Math.max(0, Math.floor(segment[0] ?? 0));
      const end = Math.min(data.path.length, Math.ceil(segment[1] ?? start));
      const slice = data.path.slice(start, end);
      if (slice.length < 2) return [];

      return [
        {
          name: `DRS ${index + 1}`,
          type: "line" as const,
          showSymbol: false,
          silent: true,
          tooltip: { show: false },
          data: linePoints(slice),
          lineStyle: {
            width: 8,
            color: "#22c55e",
            opacity: 0.9,
            cap: "round" as const,
            join: "round" as const,
          },
          z: 3,
        },
      ];
    });

    return {
      backgroundColor: "transparent",
      animation: false,
      tooltip: {
        trigger: "item",
        ...TOOLTIP,
        formatter: formatCarTooltip,
      },
      grid: { left: 8, right: 8, top: 8, bottom: 8, containLabel: false },
      xAxis: {
        type: "value",
        show: false,
        scale: true,
        min: bounds.minX,
        max: bounds.maxX,
      },
      yAxis: {
        type: "value",
        show: false,
        scale: true,
        min: bounds.minY,
        max: bounds.maxY,
      },
      series: [
        ...trackSeries,
        ...drsSeries,
        {
          name: "Cars",
          type: "scatter" as const,
          symbolSize: 12,
          z: 10,
          data: data.cars.map((car) => ({
            name: car.acronym,
            value: [car.x, car.y, car.position ?? -1],
            itemStyle: {
              color: car.team_colour,
              borderColor: "#0c0c0f",
              borderWidth: 1,
            },
          })),
          label: {
            show: true,
            position: "top" as const,
            color: "#fff",
            fontSize: 9,
            fontWeight: 600,
            formatter: "{b}",
          },
          emphasis: { scale: 1.2 },
        },
      ],
    };
  }, [data]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Track Map</CardTitle>
        <CardDescription>
          Live car positions · sectors and DRS zones highlighted
        </CardDescription>
      </CardHeader>
      <CardContent>
        <EChart option={option} height={520} />
        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              aria-label="Previous lap"
              disabled={current <= 0}
              onClick={() => onLapChange(Math.max(0, current - 1))}
            >
              Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-label="Next lap"
              disabled={current >= total}
              onClick={() => onLapChange(Math.min(total, current + 1))}
            >
              Next
            </Button>
          </div>
          <input
            type="range"
            min={0}
            max={total}
            step={1}
            value={current}
            aria-label="Lap"
            onChange={(event) => onLapChange(Number(event.target.value))}
            className="min-w-[160px] flex-1 cursor-pointer accent-zinc-300"
          />
          <span className="tabular-nums text-xs text-zinc-400">
            Lap {current} / {total}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
