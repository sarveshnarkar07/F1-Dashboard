import type { EChartsOption } from "echarts";
import { useMemo } from "react";

import { EChart } from "@/components/charts/echart";
import {
  AXIS_LABEL,
  AXIS_LINE,
  AXIS_NAME,
  SPLIT_LINE,
  TOOLTIP,
} from "@/components/charts/theme";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { usePositions } from "@/lib/queries";

export function PositionsView({ sessionKey }: { sessionKey: number }) {
  const query = usePositions(sessionKey);

  const option = useMemo<EChartsOption>(() => {
    const data = query.data;
    if (!data) return {};

    const maxPosition = data.drivers.reduce((max, track) => {
      const worst = track.points.reduce(
        (value, point) => Math.max(value, point.position),
        max,
      );
      return worst;
    }, 0);

    const pitData = data.pit_stops.flatMap((pit) => {
      const track = data.drivers.find(
        (item) => item.driver_number === pit.driver_number,
      );
      if (!track) return [];
      const point = [...track.points]
        .reverse()
        .find((item) => item.lap <= pit.lap_number);
      if (!point) return [];
      return [
        {
          value: [pit.lap_number, point.position],
          itemStyle: { color: "#f4f4f5" },
          name: track.acronym,
        },
      ];
    });

    return {
      backgroundColor: "transparent",
      animation: false,
      tooltip: {
        trigger: "axis",
        ...TOOLTIP,
        axisPointer: { type: "line", lineStyle: { color: "#3f3f46" } },
      },
      legend: {
        type: "scroll",
        bottom: 0,
        textStyle: { color: "#a1a1aa", fontSize: 11 },
        pageIconColor: "#a1a1aa",
        pageTextStyle: { color: "#71717a" },
      },
      grid: { left: 44, right: 24, top: 24, bottom: 56 },
      xAxis: {
        type: "value",
        name: "Lap",
        nameTextStyle: AXIS_NAME,
        min: 1,
        axisLabel: AXIS_LABEL,
        axisLine: AXIS_LINE,
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        inverse: true,
        min: 1,
        max: Math.max(maxPosition, 1),
        interval: 1,
        axisLabel: AXIS_LABEL,
        axisLine: AXIS_LINE,
        splitLine: SPLIT_LINE,
      },
      series: [
        ...data.drivers.map((track) => ({
          name: track.acronym,
          type: "line" as const,
          step: "end" as const,
          showSymbol: false,
          data: track.points.map((point) => [point.lap, point.position]),
          lineStyle: { width: 2, color: track.color },
          itemStyle: { color: track.color },
          emphasis: { focus: "series" as const },
        })),
        {
          name: "Pit stops",
          type: "scatter" as const,
          symbol: "diamond",
          symbolSize: 7,
          data: pitData,
          tooltip: { show: false },
        },
      ],
    };
  }, [query.data]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Position Changes</CardTitle>
        <p className="text-xs text-zinc-500">
          Lap-by-lap order · diamonds mark pit stops
        </p>
      </CardHeader>
      <CardContent>
        {query.isLoading && <Skeleton className="h-[560px] w-full" />}
        {query.isError && (
          <div className="flex h-[320px] items-center justify-center text-center text-sm text-zinc-400">
            {query.error.message}
          </div>
        )}
        {query.data && <EChart option={option} height={560} />}
      </CardContent>
    </Card>
  );
}
