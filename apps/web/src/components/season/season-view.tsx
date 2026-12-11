import type { ColumnDef } from "@tanstack/react-table";
import type { EChartsOption } from "echarts";
import { Trophy } from "lucide-react";
import { useMemo } from "react";

import { EChart } from "@/components/charts/echart";
import {
  AXIS_LABEL,
  AXIS_LINE,
  AXIS_NAME,
  SPLIT_LINE,
  TOOLTIP,
} from "@/components/charts/theme";
import { DataTable } from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  SeasonData,
  SeasonStanding,
  TeammateH2H,
} from "@/lib/contracts";
import { formatLapTime } from "@/lib/format";

export interface SeasonViewProps {
  data: SeasonData;
}

const LEGEND = {
  type: "scroll" as const,
  bottom: 0,
  textStyle: { color: "#a1a1aa", fontSize: 11 },
  pageIconColor: "#a1a1aa",
  pageTextStyle: { color: "#71717a" },
};

const AXIS_POINTER = {
  type: "line" as const,
  lineStyle: { color: "#3f3f46" },
};

const lapTimeValueFormatter = (value: unknown): string =>
  formatLapTime(Number(value));

const lapTimeAxisFormatter = (value: number | string): string =>
  formatLapTime(Number(value));

const pointsValueFormatter = (value: unknown): string =>
  `${Number(value)} pts`;

function rankStandings(standings: SeasonStanding[]): SeasonStanding[] {
  return [...standings].sort(
    (a, b) => b.points - a.points || a.position - b.position,
  );
}

export function SeasonView({ data }: SeasonViewProps) {
  const ranked = useMemo(
    () => rankStandings(data.standings),
    [data.standings],
  );
  const projectionDrivers = useMemo(() => ranked.slice(0, 6), [ranked]);
  const paceDrivers = useMemo(() => ranked.slice(0, 8), [ranked]);
  const leader = ranked[0];

  const rounds = useMemo(() => {
    const seen = new Set<number>();
    for (const point of data.projections) seen.add(point.round);
    for (const point of data.pace) seen.add(point.round);
    return seen.size;
  }, [data.projections, data.pace]);

  const teamColours = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of data.standings) {
      if (!map.has(row.team_name)) {
        map.set(row.team_name, row.team_colour);
      }
    }
    return map;
  }, [data.standings]);

  const columns = useMemo<ColumnDef<SeasonStanding>[]>(
    () => [
      {
        accessorKey: "position",
        header: "Pos",
        cell: ({ getValue }) => (
          <span className="tabular text-zinc-500">
            {getValue() as number}
          </span>
        ),
      },
      {
        id: "driver",
        header: "Driver",
        accessorFn: (row) => row.acronym,
        cell: ({ row }) => (
          <span className="flex items-center gap-2">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: row.original.team_colour }}
            />
            {row.original.acronym}
          </span>
        ),
      },
      {
        accessorKey: "team_name",
        header: "Team",
        cell: ({ getValue }) => (
          <span className="text-zinc-400">{getValue() as string}</span>
        ),
      },
      {
        accessorKey: "points",
        header: "Points",
        cell: ({ getValue }) => (
          <span className="tabular font-semibold text-zinc-100">
            {getValue() as number}
          </span>
        ),
      },
      {
        accessorKey: "wins",
        header: "Wins",
        cell: ({ getValue }) => (
          <span className="tabular text-zinc-400">
            {getValue() as number}
          </span>
        ),
      },
      {
        accessorKey: "podiums",
        header: "Podiums",
        cell: ({ getValue }) => (
          <span className="tabular text-zinc-400">
            {getValue() as number}
          </span>
        ),
      },
    ],
    [],
  );

  const projectionOption = useMemo<EChartsOption>(() => {
    const series = projectionDrivers.flatMap((driver) => {
      const points = data.projections
        .filter((point) => point.driver_number === driver.driver_number)
        .sort((a, b) => a.round - b.round)
        .map((point) => [point.round, point.cumulative_points]);

      if (points.length === 0) return [];

      return [
        {
          name: driver.acronym,
          type: "line" as const,
          showSymbol: false,
          connectNulls: true,
          data: points,
          lineStyle: { width: 2, color: driver.team_colour },
          itemStyle: { color: driver.team_colour },
          emphasis: { focus: "series" as const },
        },
      ];
    });

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        ...TOOLTIP,
        axisPointer: AXIS_POINTER,
        valueFormatter: pointsValueFormatter,
      },
      legend: { ...LEGEND },
      grid: { left: 48, right: 20, top: 20, bottom: 60 },
      xAxis: {
        type: "value",
        name: "Round",
        nameTextStyle: AXIS_NAME,
        min: 1,
        minInterval: 1,
        axisLabel: AXIS_LABEL,
        axisLine: AXIS_LINE,
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        name: "Points",
        nameTextStyle: AXIS_NAME,
        axisLabel: AXIS_LABEL,
        axisLine: AXIS_LINE,
        splitLine: SPLIT_LINE,
      },
      series,
    };
  }, [data.projections, projectionDrivers]);

  const paceOption = useMemo<EChartsOption>(() => {
    const series = paceDrivers.flatMap((driver) => {
      const points = data.pace
        .filter((point) => point.driver_number === driver.driver_number)
        .sort((a, b) => a.round - b.round)
        .map((point) => [point.round, point.avg_lap]);

      if (points.length === 0) return [];

      return [
        {
          name: driver.acronym,
          type: "line" as const,
          showSymbol: false,
          connectNulls: true,
          data: points,
          lineStyle: { width: 2, color: driver.team_colour },
          itemStyle: { color: driver.team_colour },
          emphasis: { focus: "series" as const },
        },
      ];
    });

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        ...TOOLTIP,
        axisPointer: AXIS_POINTER,
        valueFormatter: lapTimeValueFormatter,
      },
      legend: { ...LEGEND },
      grid: { left: 64, right: 20, top: 20, bottom: 60 },
      xAxis: {
        type: "value",
        name: "Round",
        nameTextStyle: AXIS_NAME,
        min: 1,
        minInterval: 1,
        axisLabel: AXIS_LABEL,
        axisLine: AXIS_LINE,
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        scale: true,
        name: "Avg lap",
        nameTextStyle: AXIS_NAME,
        axisLabel: { ...AXIS_LABEL, formatter: lapTimeAxisFormatter },
        axisLine: AXIS_LINE,
        splitLine: SPLIT_LINE,
      },
      series,
    };
  }, [data.pace, paceDrivers]);

  const hasProjections =
    projectionDrivers.length > 0 && data.projections.length > 0;
  const hasPace = paceDrivers.length > 0 && data.pace.length > 0;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
            Season Review
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
            {data.year} Championship
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
            Final standings, title trajectory, teammate battles and race-pace
            evolution across the season.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {leader ? (
            <Badge className="border-accent/40 bg-accent/10 text-accent">
              <Trophy className="h-3 w-3" />
              {leader.acronym} · {leader.points} pts
            </Badge>
          ) : null}
          {rounds > 0 ? <Badge>{rounds} rounds</Badge> : null}
          <Badge>{data.standings.length} drivers</Badge>
        </div>
      </header>

      <Card>
        <CardHeader className="flex-row items-end justify-between gap-3">
          <div>
            <CardTitle>Drivers&apos; Standings</CardTitle>
            <p className="text-xs text-zinc-500">
              Final classification · sort by any column
            </p>
          </div>
          <span className="hidden text-[11px] text-zinc-500 sm:block">
            {data.standings.length} classified
          </span>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <DataTable
            data={data.standings}
            columns={columns}
            initialSort={[{ id: "points", desc: true }]}
            empty="No standings available"
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Championship Projection</CardTitle>
            <p className="text-xs text-zinc-500">
              Cumulative points by round · top six drivers
            </p>
          </CardHeader>
          <CardContent>
            {hasProjections ? (
              <EChart option={projectionOption} height={360} />
            ) : (
              <ChartEmpty message="No projection data available" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pace Evolution</CardTitle>
            <p className="text-xs text-zinc-500">
              Average race lap time by round · top eight drivers
            </p>
          </CardHeader>
          <CardContent>
            {hasPace ? (
              <EChart option={paceOption} height={360} />
            ) : (
              <ChartEmpty message="No pace data available" />
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Teammate Head-to-Head</CardTitle>
          <p className="text-xs text-zinc-500">
            Race-day wins inside each garage · {data.teammates.length} pairings
          </p>
        </CardHeader>
        <CardContent>
          {data.teammates.length === 0 ? (
            <div className="flex h-24 items-center justify-center text-sm text-zinc-500">
              No teammate data available
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {data.teammates.map((h2h) => (
                <TeammateRow
                  key={`${h2h.team_name}-${h2h.driver_a}-${h2h.driver_b}`}
                  h2h={h2h}
                  colour={teamColours.get(h2h.team_name) ?? "#71717a"}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ChartEmpty({ message }: { message: string }) {
  return (
    <div className="flex h-[360px] items-center justify-center text-sm text-zinc-500">
      {message}
    </div>
  );
}

function TeammateRow({
  h2h,
  colour,
}: {
  h2h: TeammateH2H;
  colour: string;
}) {
  const total = h2h.race_wins_a + h2h.race_wins_b;
  const pctA = total > 0 ? (h2h.race_wins_a / total) * 100 : 0;
  const pctB = total > 0 ? 100 - pctA : 100;

  return (
    <div className="rounded-md border border-line/70 bg-surface-2/40 p-3">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="flex min-w-0 items-center gap-1.5 font-medium text-zinc-200">
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: colour }}
          />
          <span className="truncate">{h2h.driver_a}</span>
        </span>
        <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
          {h2h.team_name}
        </span>
        <span className="flex min-w-0 items-center justify-end gap-1.5 font-medium text-zinc-200">
          <span className="truncate">{h2h.driver_b}</span>
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: colour }}
          />
        </span>
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        <span className="tabular w-5 shrink-0 text-right text-xs text-zinc-300">
          {h2h.race_wins_a}
        </span>
        <div
          className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2"
          title={
            total > 0
              ? `${h2h.driver_a} ${h2h.race_wins_a} – ${h2h.race_wins_b} ${h2h.driver_b}`
              : "No head-to-head races"
          }
        >
          {total > 0 ? (
            <>
              <div
                className="h-full"
                style={{ width: `${pctA}%`, backgroundColor: colour }}
              />
              <div
                className="h-full"
                style={{
                  width: `${pctB}%`,
                  backgroundColor: colour,
                  opacity: 0.3,
                }}
              />
            </>
          ) : null}
        </div>
        <span className="tabular w-5 shrink-0 text-left text-xs text-zinc-300">
          {h2h.race_wins_b}
        </span>
      </div>

      <p className="mt-1.5 text-[10px] uppercase tracking-wider text-zinc-500">
        {total > 0 ? "Race wins" : "No races"}
      </p>
    </div>
  );
}
