import { RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

import type { StrategyOptimizerParams } from "./strategy-optimizer-view";

export interface WhatIfControlsProps {
  includeSc: boolean;
  pitLoss: number;
  fuelEffect: number;
  defaultPitLoss: number;
  defaultFuelEffect: number;
  isFetching?: boolean;
  onChange: (patch: Partial<StrategyOptimizerParams>) => void;
  onReset: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function WhatIfControls({
  includeSc,
  pitLoss,
  fuelEffect,
  defaultPitLoss,
  defaultFuelEffect,
  isFetching = false,
  onChange,
  onReset,
}: WhatIfControlsProps) {
  const pitLossValue = clamp(pitLoss, 10, 40);
  const fuelEffectValue = clamp(fuelEffect, 0, 0.08);

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>What-if controls</CardTitle>
          <CardDescription>
            Re-fit the race with hypothetical pit loss and fuel burn.
          </CardDescription>
        </div>
        {isFetching ? (
          <span className="flex shrink-0 items-center gap-1.5 text-[10px] uppercase tracking-wide text-zinc-500">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
            updating…
          </span>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex items-center justify-between gap-4 rounded-md border border-line/70 bg-surface-2/40 px-3 py-2.5">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-zinc-200">
              Include actual SC/VSC pit windows
            </p>
            <p className="text-[10px] text-zinc-500">
              Keep neutralised laps in the fitted model.
            </p>
          </div>
          <Switch
            aria-label="Include actual SC/VSC pit windows"
            checked={includeSc}
            onCheckedChange={(checked) => onChange({ includeSc: checked })}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">
              Pit-lane loss
            </span>
            <span className="tabular text-xs text-zinc-200">
              {pitLossValue.toFixed(1)}s
            </span>
          </div>
          <Slider
            aria-label="Pit-lane loss in seconds"
            min={10}
            max={40}
            step={0.1}
            value={[pitLossValue]}
            onValueChange={(values) => {
              const value = values[0];
              if (value === undefined || !Number.isFinite(value)) return;
              onChange({ pitLoss: Number(value.toFixed(1)) });
            }}
          />
          <div className="tabular flex justify-between text-[10px] text-zinc-600">
            <span>10s</span>
            <span>40s</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">
              Fuel effect
            </span>
            <span className="tabular text-xs text-zinc-200">
              {fuelEffectValue.toFixed(3)}s/lap
            </span>
          </div>
          <Slider
            aria-label="Fuel effect in seconds per lap"
            min={0}
            max={0.08}
            step={0.001}
            value={[fuelEffectValue]}
            onValueChange={(values) => {
              const value = values[0];
              if (value === undefined || !Number.isFinite(value)) return;
              onChange({ fuelEffect: Number(value.toFixed(3)) });
            }}
          />
          <div className="tabular flex justify-between text-[10px] text-zinc-600">
            <span>0.000</span>
            <span>0.080</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-3">
          <span className="tabular text-[10px] text-zinc-500">
            Race defaults: {defaultPitLoss.toFixed(1)}s pit loss ·{" "}
            {defaultFuelEffect.toFixed(3)} fuel effect
          </span>
          <Button type="button" variant="outline" size="sm" onClick={onReset}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to race defaults
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
