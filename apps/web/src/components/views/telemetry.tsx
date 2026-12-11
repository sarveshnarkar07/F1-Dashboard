import type { DriverDto } from "@bindings/DriverDto";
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
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatLapTime } from "@/lib/format";
import { useTelemetry } from "@/lib/queries";

interface TelemetryPatch {
  d1?: number;
  d2?: number;
  lap1?: number;
  lap2?: number;
}

interface TelemetryViewProps {
  sessionKey: number;
  drivers: DriverDto[];
  driver1?: number;
  driver2?: number;
  lap1?: number;
  lap2?: number;
  onChange: (patch: TelemetryPatch) => void;
}

const TITLE_STYLE = { color: "#71717a", fontSize: 11, fontWeight: 500 } as const;
const GRID_LEFT = 64;
const GRID_RIGHT = 62;

export function TelemetryView({
  sessionKey,
  drivers,
  driver1,
  driver2,
  lap1,
  lap2,
  onChange,
}: TelemetryViewProps) {
  const first = driver1 ?? drivers[0]?.driver_number;
  const second =
    driver2 ??
    drivers.find((driver) => driver.driver_number !== first)?.driver_number;

  const query = useTelemetry(sessionKey, first, second, lap1, lap2);

  const option = useMemo<EChartsOption>(() => {
    const data = query.data;
    if (!data) return {};

    const colour1 = data.driver1.team_colour;
    const colour2 = data.driver2.team_colour;
    const pairs = (values: number[]) =>
      data.distance.map((distance, index) => [distance, values[index] ?? 0]);

    const line = (
      name: string,
      xAxisIndex: number,
      yAxisIndex: number,
      values: number[],
      colour: string,
      width = 1.6,
      extra: Partial<{ step: "end"; opacity: number; dashed: boolean }> = {},
    ) => ({
      name,
      type: "line" as const,
      showSymbol: false,
      xAxisIndex,
      yAxisIndex,
      data: pairs(values),
      lineStyle: {
        width,
        color: colour,
        opacity: extra.opacity ?? 1,
        type: extra.dashed ? ("dashed" as const) : ("solid" as const),
      },
      itemStyle: { color: colour },
      step: extra.step,
    });

    return {
      backgroundColor: "transparent",
      animation: false,
      axisPointer: {
        link: [{ xAxisIndex: "all" }],
        lineStyle: { color: "#52525b", type: "dashed" },
        label: { backgroundColor: "#18181b" },
      },
      tooltip: {
        trigger: "axis",
        ...TOOLTIP,
        axisPointer: { type: "cross", link: [{ xAxisIndex: "all" }] },
        valueFormatter: (value) => Number(value).toFixed(2),
      },
      title: [
        { text: "Speed · km/h", left: GRID_LEFT, top: 2, textStyle: TITLE_STYLE },
        { text: "Throttle · %", left: GRID_LEFT, top: 132, textStyle: TITLE_STYLE },
        { text: "Brake", left: GRID_LEFT, top: 234, textStyle: TITLE_STYLE },
        { text: "Gear / RPM", left: GRID_LEFT, top: 332, textStyle: TITLE_STYLE },
        { text: "Time delta · s", left: GRID_LEFT, top: 460, textStyle: TITLE_STYLE },
      ],
      grid: [
        { left: GRID_LEFT, right: GRID_RIGHT, top: 22, height: 96 },
        { left: GRID_LEFT, right: GRID_RIGHT, top: 152, height: 72 },
        { left: GRID_LEFT, right: GRID_RIGHT, top: 254, height: 56 },
        { left: GRID_LEFT, right: GRID_RIGHT, top: 352, height: 76 },
        { left: GRID_LEFT, right: GRID_RIGHT, top: 480, height: 96 },
      ],
      xAxis: [0, 1, 2, 3, 4].map((index) => ({
        type: "value" as const,
        gridIndex: index,
        name: index === 4 ? "Distance (m)" : undefined,
        nameLocation: "middle" as const,
        nameGap: 26,
        nameTextStyle: AXIS_NAME,
        axisLabel: index === 4 ? AXIS_LABEL : { show: false },
        axisLine: AXIS_LINE,
        splitLine: { show: false },
        axisTick: { show: false },
      })),
      yAxis: [
        {
          gridIndex: 0,
          type: "value" as const,
          axisLabel: AXIS_LABEL,
          axisLine: AXIS_LINE,
          splitLine: SPLIT_LINE,
        },
        {
          gridIndex: 1,
          type: "value" as const,
          min: 0,
          max: 100,
          axisLabel: AXIS_LABEL,
          axisLine: AXIS_LINE,
          splitLine: SPLIT_LINE,
        },
        {
          gridIndex: 2,
          type: "value" as const,
          min: 0,
          max: 100,
          axisLabel: { show: false },
          axisLine: AXIS_LINE,
          splitLine: SPLIT_LINE,
        },
        {
          gridIndex: 3,
          type: "value" as const,
          min: 0,
          max: 8,
          axisLabel: AXIS_LABEL,
          axisLine: AXIS_LINE,
          splitLine: SPLIT_LINE,
        },
        {
          gridIndex: 3,
          type: "value" as const,
          position: "right" as const,
          axisLabel: AXIS_LABEL,
          axisLine: AXIS_LINE,
          splitLine: { show: false },
        },
        {
          gridIndex: 4,
          type: "value" as const,
          axisLabel: AXIS_LABEL,
          axisLine: AXIS_LINE,
          splitLine: SPLIT_LINE,
        },
      ],
      series: [
        line(data.driver1.acronym, 0, 0, data.driver1.channel.speed, colour1, 2),
        line(data.driver2.acronym, 0, 0, data.driver2.channel.speed, colour2, 2),
        line(`${data.driver1.acronym} thr`, 1, 1, data.driver1.channel.throttle, colour1),
        line(`${data.driver2.acronym} thr`, 1, 1, data.driver2.channel.throttle, colour2),
        line(`${data.driver1.acronym} brk`, 2, 2, data.driver1.channel.brake, colour1),
        line(`${data.driver2.acronym} brk`, 2, 2, data.driver2.channel.brake, colour2),
        line(`${data.driver1.acronym} gear`, 3, 3, data.driver1.channel.gear, colour1, 1.4, {
          step: "end",
        }),
        line(`${data.driver2.acronym} gear`, 3, 3, data.driver2.channel.gear, colour2, 1.4, {
          step: "end",
        }),
        line(`${data.driver1.acronym} rpm`, 3, 4, data.driver1.channel.rpm, colour1, 1, {
          opacity: 0.35,
        }),
        line(`${data.driver2.acronym} rpm`, 3, 4, data.driver2.channel.rpm, colour2, 1, {
          opacity: 0.35,
        }),
        {
          ...line(
            "delta",
            4,
            5,
            data.delta,
            "#f4f4f5",
            1.8,
            { dashed: false },
          ),
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: "#3f3f46", type: "dashed" as const },
            data: [{ yAxis: 0 }],
          },
        },
      ],
    };
  }, [query.data]);

  if (!drivers.length) {
    return <Skeleton className="h-[520px] w-full" />;
  }

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <CardTitle>Telemetry Comparison</CardTitle>
            <p className="text-xs text-zinc-500">
              Aligned by computed distance · synced crosshair across all channels
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Select
              className="w-32"
              value={first ?? ""}
              onChange={(event) => onChange({ d1: Number(event.target.value) })}
            >
              {drivers.map((driver) => (
                <option key={driver.driver_number} value={driver.driver_number}>
                  {driver.acronym}
                </option>
              ))}
            </Select>
            <Select
              className="w-32"
              value={second ?? ""}
              onChange={(event) => onChange({ d2: Number(event.target.value) })}
            >
              {drivers.map((driver) => (
                <option key={driver.driver_number} value={driver.driver_number}>
                  {driver.acronym}
                </option>
              ))}
            </Select>
            <input
              type="number"
              min={1}
              placeholder="Lap"
              value={lap1 ?? ""}
              onChange={(event) =>
                onChange({
                  lap1: event.target.value ? Number(event.target.value) : undefined,
                })
              }
              className="h-9 w-20 rounded-md border border-line bg-surface-2 px-2 text-sm text-zinc-100 outline-none focus:border-white/30"
            />
            <input
              type="number"
              min={1}
              placeholder="Lap"
              value={lap2 ?? ""}
              onChange={(event) =>
                onChange({
                  lap2: event.target.value ? Number(event.target.value) : undefined,
                })
              }
              className="h-9 w-20 rounded-md border border-line bg-surface-2 px-2 text-sm text-zinc-100 outline-none focus:border-white/30"
            />
          </div>
        </div>

        {query.data && (
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: query.data.driver1.team_colour }}
              />
              <span className="font-medium text-zinc-200">
                {query.data.driver1.acronym}
              </span>
              <span className="tabular text-zinc-500">
                L{query.data.driver1.lap_number} ·{" "}
                {formatLapTime(query.data.driver1.lap_duration)}
              </span>
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: query.data.driver2.team_colour }}
              />
              <span className="font-medium text-zinc-200">
                {query.data.driver2.acronym}
              </span>
              <span className="tabular text-zinc-500">
                L{query.data.driver2.lap_number} ·{" "}
                {formatLapTime(query.data.driver2.lap_duration)}
              </span>
            </span>
          </div>
        )}
      </CardHeader>
      <CardContent>
        {query.isLoading && <Skeleton className="h-[600px] w-full" />}
        {query.isError && (
          <div className="flex h-[320px] items-center justify-center text-center text-sm text-zinc-400">
            {query.error.message}
          </div>
        )}
        {query.data && <EChart option={option} height={600} />}
      </CardContent>
    </Card>
  );
}
