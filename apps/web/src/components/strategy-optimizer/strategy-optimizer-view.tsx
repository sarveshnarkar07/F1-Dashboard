import { useMemo, useState } from "react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import type {
  DriverLike,
  StrategyOptimal,
  StrategyOptimization,
} from "@/lib/contracts";
import { formatLapTime } from "@/lib/format";

import { DataQualityFooter } from "./data-quality-footer";
import { DegradationChart } from "./degradation-chart";
import { StrategyLeaderboard } from "./strategy-leaderboard";
import {
  actualSegments,
  NeutralWindowLegend,
  optimalSegments,
  StintBar,
} from "./stint-bar";
import { WhatIfControls } from "./what-if-controls";

export interface StrategyOptimizerParams {
  includeSc: boolean;
  pitLoss?: number;
  fuelEffect?: number;
  compareDriver?: number;
}

export interface StrategyOptimizerViewProps {
  data: StrategyOptimization;
  drivers: DriverLike[];
  params: StrategyOptimizerParams;
  onChange: (patch: Partial<StrategyOptimizerParams>) => void;
  onReset: () => void;
  isFetching?: boolean;
}

export function StrategyOptimizerView({
  data,
  drivers,
  params,
  onChange,
  onReset,
  isFetching = false,
}: StrategyOptimizerViewProps) {
  const [selectedRank, setSelectedRank] = useState<number | null>(null);

  const optimal: StrategyOptimal | null =
    data.optimal_strategies.length > 0 ? data.optimal_strategies[0] : null;
  const winner = data.winner_actual;
  const comparison = data.driver_comparison;

  const selectedPlan = useMemo(
    () =>
      selectedRank === null
        ? null
        : (data.optimal_strategies.find((plan) => plan.rank === selectedRank) ??
          null),
    [data.optimal_strategies, selectedRank],
  );

  const pitLoss = params.pitLoss ?? data.pit_loss_s;
  const fuelEffect = params.fuelEffect ?? data.fuel_effect_s;

  const winnerSegments = actualSegments(winner);
  const comparisonSegments = comparison ? actualSegments(comparison) : [];
  const optimalBarSegments = optimal
    ? optimalSegments(optimal, data.total_laps)
    : [];

  const hasCompareDriver = drivers.some(
    (driver) => driver.driver_number === params.compareDriver,
  );

  return (
    <div className="space-y-4">
      <Card className="pit-grid">
        <CardHeader className="gap-3 pb-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex flex-wrap items-center gap-2">
              Race strategy
              <span className="rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                actual race fit
              </span>
            </CardTitle>
            <p className="text-xs text-zinc-500">
              {data.total_laps} laps · {data.optimal_strategies.length} feasible
              plans · fitted from actual session data
            </p>
          </div>
          <div className="flex flex-col gap-1.5 sm:items-end">
            <div className="flex items-center gap-2">
              <span className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Compare driver
              </span>
              <Select
                aria-label="Comparison driver"
                className="h-8 w-36 text-xs"
                value={
                  params.compareDriver === undefined
                    ? ""
                    : String(params.compareDriver)
                }
                onChange={(event) => {
                  const value = event.target.value;
                  onChange({
                    compareDriver:
                      value === "" ? undefined : Number(value),
                  });
                }}
              >
                <option value="">All / none</option>
                {params.compareDriver !== undefined && !hasCompareDriver ? (
                  <option value={params.compareDriver}>
                    {comparison?.acronym ?? `#${params.compareDriver}`}
                  </option>
                ) : null}
                {drivers.map((driver) => (
                  <option key={driver.driver_number} value={driver.driver_number}>
                    {driver.acronym}
                  </option>
                ))}
              </Select>
            </div>
            <NeutralWindowLegend />
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5">
          <div className="grid gap-2.5 lg:grid-cols-3">
            <StintBar
              title="Theoretical optimal"
              subtitle={
                optimal
                  ? `${optimal.stops} stops · ${formatLapTime(optimal.projected_time_s)}`
                  : undefined
              }
              segments={optimalBarSegments}
              pitLaps={optimal?.pit_laps ?? []}
              totalLaps={data.total_laps}
              windows={data.sc_vsc_windows}
              stops={optimal?.stops ?? 0}
              delta={0}
              baseline
              muted={optimal === null}
              hint="No feasible optimal plan"
            />
            <StintBar
              title="Race winner actual"
              subtitle={`${winner.acronym} · modelled ${formatLapTime(winner.modeled_time_s)}`}
              teamColour={winner.team_colour}
              segments={winnerSegments}
              pitLaps={winner.pit_laps}
              totalLaps={data.total_laps}
              windows={data.sc_vsc_windows}
              stops={winner.pit_laps.length}
              delta={winner.delta_to_optimal_s}
            />
            <StintBar
              title="Selected driver"
              subtitle={
                comparison
                  ? `${comparison.acronym} · modelled ${formatLapTime(comparison.modeled_time_s)}`
                  : undefined
              }
              teamColour={comparison?.team_colour}
              segments={comparisonSegments}
              pitLaps={comparison?.pit_laps ?? []}
              totalLaps={data.total_laps}
              windows={data.sc_vsc_windows}
              stops={comparison?.pit_laps.length ?? 0}
              delta={comparison?.delta_to_optimal_s ?? null}
              muted={!comparison}
              hint={
                params.compareDriver === undefined
                  ? "Choose a driver to compare"
                  : "No comparison data for this driver"
              }
            />
          </div>

          {selectedPlan ? (
            <StintBar
              title={`Selected plan · P${selectedPlan.rank}`}
              subtitle={`${selectedPlan.stops} stops · projected ${formatLapTime(
                selectedPlan.projected_time_s,
              )}`}
              segments={optimalSegments(selectedPlan, data.total_laps)}
              pitLaps={selectedPlan.pit_laps}
              totalLaps={data.total_laps}
              windows={data.sc_vsc_windows}
              stops={selectedPlan.stops}
              delta={selectedPlan.delta_to_best_s}
              emphasized
            />
          ) : null}
        </CardContent>
      </Card>

      <DegradationChart models={data.degradation_models} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <StrategyLeaderboard
          plans={data.optimal_strategies}
          selectedRank={selectedRank}
          onSelect={(rank) =>
            setSelectedRank((current) => (current === rank ? null : rank))
          }
        />
        <WhatIfControls
          includeSc={params.includeSc}
          pitLoss={pitLoss}
          fuelEffect={fuelEffect}
          defaultPitLoss={data.pit_loss_s}
          defaultFuelEffect={data.fuel_effect_s}
          isFetching={isFetching}
          onChange={onChange}
          onReset={onReset}
        />
      </div>

      <DataQualityFooter
        quality={data.data_quality}
        source={data.source}
        retrievedAt={data.retrieved_at}
      />
    </div>
  );
}
