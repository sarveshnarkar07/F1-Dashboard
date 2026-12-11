import type { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";

import { DataTable } from "@/components/data-table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { StrategyOptimal } from "@/lib/contracts";
import { compoundColour, compoundLabel, formatLapTime } from "@/lib/format";
import { cn } from "@/lib/utils";

import { deltaToneClass, signedSeconds } from "./stint-bar";

export interface StrategyLeaderboardProps {
  plans: StrategyOptimal[];
  selectedRank: number | null;
  onSelect: (rank: number) => void;
}

export function StrategyLeaderboard({
  plans,
  selectedRank,
  onSelect,
}: StrategyLeaderboardProps) {
  const columns = useMemo<ColumnDef<StrategyOptimal>[]>(
    () => [
      {
        id: "rank",
        accessorKey: "rank",
        header: "Rank",
        cell: ({ row }) => {
          const selected = row.original.rank === selectedRank;
          return (
            <span className="flex items-center gap-1.5">
              <span
                className={cn(
                  "tabular text-xs font-semibold",
                  selected ? "text-accent" : "text-zinc-300",
                )}
              >
                {row.original.rank}
              </span>
              {selected ? (
                <span className="rounded bg-accent/15 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-accent">
                  sel
                </span>
              ) : null}
            </span>
          );
        },
      },
      {
        id: "stops",
        accessorKey: "stops",
        header: "Stops",
        cell: ({ row }) => (
          <span className="tabular text-xs text-zinc-300">
            {row.original.stops}
          </span>
        ),
      },
      {
        id: "strategy",
        header: "Strategy",
        accessorFn: (row) => row.compounds.join(" → "),
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {row.original.compounds.map((compound, index) => (
              <span
                key={`${compound}-${index}`}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300"
              >
                <span
                  className="h-2 w-2 rounded-full border border-white/20"
                  style={{ backgroundColor: compoundColour(compound) }}
                />
                {compoundLabel(compound)}
              </span>
            ))}
            <span className="tabular whitespace-nowrap text-[10px] text-zinc-500">
              {row.original.pit_laps.length > 0
                ? `pits L${row.original.pit_laps.join(", L")}`
                : "no stops"}
            </span>
          </div>
        ),
      },
      {
        id: "projected",
        accessorKey: "projected_time_s",
        header: () => <span className="block w-full text-right">Projected</span>,
        cell: ({ row }) => (
          <span className="tabular block text-right text-zinc-200">
            {formatLapTime(row.original.projected_time_s)}
          </span>
        ),
      },
      {
        id: "delta",
        accessorKey: "delta_to_best_s",
        header: () => <span className="block w-full text-right">Delta</span>,
        cell: ({ row }) => (
          <span
            className={cn(
              "tabular block text-right text-xs font-medium",
              deltaToneClass(row.original.delta_to_best_s),
            )}
          >
            {signedSeconds(row.original.delta_to_best_s)}
          </span>
        ),
      },
    ],
    [selectedRank],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Optimal plans</CardTitle>
        <CardDescription>
          Modelled total race time, sorted by projected pace. Click a plan to
          pin it to the hero strip.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0 pb-0">
        <DataTable
          data={plans}
          columns={columns}
          initialSort={[{ id: "projected", desc: false }]}
          onRowClick={(plan) => onSelect(plan.rank)}
          empty="No feasible strategies"
        />
      </CardContent>
    </Card>
  );
}
