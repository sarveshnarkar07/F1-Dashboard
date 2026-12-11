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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { StrategyCompoundModel } from "@/lib/contracts";
import { compoundColour, compoundLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

const CHART_COLOURS: Record<string, string> = {
  SOFT: "#EF4444",
  MEDIUM: "#EAB308",
  HARD: "#E4E4E7",
};

function chartColour(compound: string): string {
  return CHART_COLOURS[compound.toUpperCase()] ?? compoundColour(compound);
}

function formatDegRate(value: number): string {
  const sign = value >= 0 ? "+" : "−";
  return `${sign}${Math.abs(value).toFixed(3)}s/lap`;
}

function confidenceClass(confidence: StrategyCompoundModel["confidence"]): string {
  if (confidence === "high") return "text-emerald-400/70";
  if (confidence === "medium") return "text-amber-400/70";
  return "text-zinc-600";
}

interface DegradationTooltipItem {
  seriesName?: string;
  marker?: string;
  value?: number | Array<number | string>;
}

function degradationTooltip(raw: unknown): string {
  const items = (Array.isArray(raw) ? raw : [raw]) as DegradationTooltipItem[];
  return items
    .map((item) => {
      const value = Array.isArray(item.value) ? item.value : [];
      const age = value[0];
      const time = value[1];
      if (typeof age !== "number" || typeof time !== "number") return "";
      const marker = item.marker ?? "";
      const name = item.seriesName ?? "";
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:18px;font-variant-numeric:tabular-nums"><span>${marker}${name}</span><span style="color:#a1a1aa">${age} laps · ${time.toFixed(3)}s</span></div>`;
    })
    .join("");
}

export function DegradationChart({
  models,
}: {
  models: StrategyCompoundModel[];
}) {
  const option = useMemo<EChartsOption>(() => {
    const series = models.flatMap((model) => {
      const colour = chartColour(model.compound);
      const label = compoundLabel(model.compound);
      const points = model.scatter.map(
        (point) => [point.tyre_age, point.corrected_time] as [number, number],
      );
      const maxAge = model.scatter.reduce(
        (max, point) => Math.max(max, point.tyre_age),
        0,
      );
      const quadratic = model.quadratic_term ?? 0;
      const curve = Array.from(
        { length: Math.max(maxAge, 1) + 1 },
        (_, age): [number, number] => [
          age,
          Number(
            (
              model.base_offset_s +
              model.linear_deg_s_per_lap * age +
              quadratic * age * age
            ).toFixed(3),
          ),
        ],
      );

      return [
        {
          type: "scatter" as const,
          name: `${label} laps`,
          data: points,
          symbolSize: 4,
          itemStyle: { color: colour, opacity: 0.22 },
          emphasis: { itemStyle: { opacity: 0.7 } },
          z: 1,
        },
        {
          type: "line" as const,
          name: `${label} fit`,
          data: curve,
          showSymbol: false,
          lineStyle: { width: 2, color: colour },
          itemStyle: { color: colour },
          z: 2,
        },
      ];
    });

    return {
      animationDuration: 300,
      grid: { left: 14, right: 18, top: 18, bottom: 46, containLabel: true },
      tooltip: {
        ...TOOLTIP,
        trigger: "item",
        formatter: degradationTooltip,
      },
      xAxis: {
        type: "value",
        name: "Tyre age (laps)",
        nameLocation: "middle",
        nameGap: 26,
        nameTextStyle: AXIS_NAME,
        axisLabel: AXIS_LABEL,
        axisLine: AXIS_LINE,
        splitLine: SPLIT_LINE,
        min: 0,
      },
      yAxis: {
        type: "value",
        name: "Fuel-corrected lap (s)",
        nameTextStyle: AXIS_NAME,
        axisLabel: {
          ...AXIS_LABEL,
          formatter: (value: string | number) => Number(value).toFixed(1),
        },
        axisLine: AXIS_LINE,
        splitLine: SPLIT_LINE,
        scale: true,
      },
      series: series as unknown as EChartsOption["series"],
    };
  }, [models]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tyre degradation</CardTitle>
        <CardDescription>
          Fuel-corrected race pace vs tyre age, fitted from clean laps only.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {models.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-500">
            No degradation model available for this session.
          </p>
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {models.map((model, index) => (
                <div
                  key={`${model.compound}-${index}`}
                  className="flex items-center gap-2 rounded-md border border-line/70 bg-surface-2/50 px-2.5 py-1.5"
                  title={`${model.sample_count} clean laps · ${model.confidence} confidence`}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: chartColour(model.compound) }}
                  />
                  <span className="text-[11px] font-semibold text-zinc-200">
                    {compoundLabel(model.compound)}:
                  </span>
                  <span className="tabular text-[11px] text-zinc-400">
                    {formatDegRate(model.linear_deg_s_per_lap)}
                  </span>
                  <span className="tabular text-[10px] text-zinc-500">
                    (R² {model.r2.toFixed(2)})
                  </span>
                  <span
                    className={cn(
                      "ml-auto whitespace-nowrap text-[10px]",
                      confidenceClass(model.confidence),
                    )}
                  >
                    {model.sample_count} laps · {model.confidence}
                  </span>
                </div>
              ))}
            </div>
            <EChart option={option} height={340} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
