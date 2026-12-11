import type { ColumnDef } from "@tanstack/react-table";
import type { EChartsOption } from "echarts";
import { useEffect, useMemo, useState } from "react";

import { EChart } from "@/components/charts/echart";
import {
  AXIS_LABEL,
  AXIS_LINE,
  AXIS_NAME,
  SPLIT_LINE,
  TOOLTIP,
} from "@/components/charts/theme";
import { CompoundBadge } from "@/components/compound-badge";
import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDelta, formatLapTime } from "@/lib/format";
import { useLaps } from "@/lib/queries";
import { cn } from "@/lib/utils";

interface DriverRef {
  number: number;
  acronym: string;
  colour: string;
}

export function LapAnalysisView({ sessionKey }: { sessionKey: number }) {
  const query = useLaps(sessionKey);
  const [selected, setSelected] = useState<number[]>([]);
  const [hideOutliers, setHideOutliers] = useState(true);

  const allDrivers = useMemo<DriverRef[]>(() => {
    const map = new Map<number, DriverRef>();
    for (const lap of query.data?.laps ?? []) {
      if (!map.has(lap.driver_number)) {
        map.set(lap.driver_number, {
          number: lap.driver_number,
          acronym: lap.acronym,
          colour: lap.team_colour,
        });
      }
    }
    return [...map.values()].sort((a, b) => a.acronym.localeCompare(b.acronym));
  }, [query.data]);

  useEffect(() => {
    if (selected.length > 0 || !query.data) return;
    const fastest = query.data.fastest_laps
      .slice(0, 3)
      .map((lap) => lap.driver_number);
    if (fastest.length > 0) {
      setSelected(fastest);
    } else {
      setSelected(allDrivers.slice(0, 3).map((driver) => driver.number));
    }
  }, [query.data, selected.length, allDrivers]);

  const toggleDriver = (number: number) => {
    setSelected((current) =>
      current.includes(number)
        ? current.filter((value) => value !== number)
        : [...current, number],
    );
  };

  const option = useMemo<EChartsOption>(() => {
    const data = query.data;
    if (!data) return {};
    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        ...TOOLTIP,
        valueFormatter: (value) => formatLapTime(Number(value)),
      },
      grid: { left: 56, right: 24, top: 24, bottom: 40 },
      xAxis: {
        type: "value",
        name: "Lap",
        nameTextStyle: AXIS_NAME,
        axisLabel: AXIS_LABEL,
        axisLine: AXIS_LINE,
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        scale: true,
        name: "Lap time (s)",
        nameTextStyle: AXIS_NAME,
        axisLabel: AXIS_LABEL,
        axisLine: AXIS_LINE,
        splitLine: SPLIT_LINE,
      },
      series: selected.map((number) => {
        const driver = allDrivers.find((item) => item.number === number);
        const points = data.laps
          .filter(
            (lap) =>
              lap.driver_number === number &&
              lap.lap_time !== null &&
              (!hideOutliers || !lap.is_outlier),
          )
          .map((lap) => [lap.lap_number, lap.lap_time as number]);
        return {
          name: driver?.acronym ?? String(number),
          type: "line" as const,
          showSymbol: false,
          smooth: false,
          data: points,
          lineStyle: { width: 2, color: driver?.colour },
          itemStyle: { color: driver?.colour },
        };
      }),
    };
  }, [query.data, selected, allDrivers, hideOutliers]);

  const columns = useMemo<ColumnDef<FastestLapColumns>[]>(
    () => [
      {
        id: "position",
        header: "#",
        cell: ({ row }) => (
          <span className="tabular text-zinc-500">{row.index + 1}</span>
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
        accessorKey: "lap_time",
        header: "Time",
        cell: ({ getValue }) => (
          <span className="tabular">{formatLapTime(getValue() as number)}</span>
        ),
      },
      {
        accessorKey: "compound",
        header: "Tyre",
        enableSorting: false,
        cell: ({ getValue }) => (
          <CompoundBadge compound={getValue() as string | null} />
        ),
      },
      {
        accessorKey: "gap_to_leader",
        header: "Gap",
        cell: ({ getValue }) => (
          <span className="tabular text-zinc-400">
            {formatDelta(getValue() as number)}
          </span>
        ),
      },
    ],
    [],
  );

  if (query.isLoading) {
    return <Skeleton className="h-[560px] w-full" />;
  }

  if (query.isError) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-zinc-400">
          Could not load lap data: {query.error.message}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>Lap Time Progression</CardTitle>
            <p className="text-xs text-zinc-500">
              Toggle drivers below · outlier filter hides in/out + safety-car laps
            </p>
          </div>
          <Button
            variant={hideOutliers ? "default" : "outline"}
            size="sm"
            onClick={() => setHideOutliers((value) => !value)}
          >
            {hideOutliers ? "Outliers hidden" : "Outliers shown"}
          </Button>
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {allDrivers.map((driver) => {
              const active = selected.includes(driver.number);
              return (
                <button
                  key={driver.number}
                  type="button"
                  onClick={() => toggleDriver(driver.number)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium transition-colors",
                    active
                      ? "border-transparent text-zinc-950"
                      : "border-line bg-surface-2 text-zinc-400 hover:text-zinc-200",
                  )}
                  style={
                    active
                      ? { backgroundColor: driver.colour }
                      : undefined
                  }
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: active ? "rgba(0,0,0,.45)" : driver.colour,
                    }}
                  />
                  {driver.acronym}
                </button>
              );
            })}
          </div>
          <EChart option={option} height={420} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Fastest Laps</CardTitle>
          <p className="text-xs text-zinc-500">Gap to session leader</p>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <DataTable
            data={query.data?.fastest_laps ?? []}
            columns={columns}
            initialSort={[{ id: "lap_time", desc: false }]}
            empty="No clean laps"
          />
        </CardContent>
      </Card>
    </div>
  );
}

interface FastestLapColumns {
  acronym: string;
  team_colour: string;
  lap_time: number;
  compound: string | null;
  gap_to_leader: number;
}
