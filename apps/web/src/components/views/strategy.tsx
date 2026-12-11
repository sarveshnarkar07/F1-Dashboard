import type { StintRow } from "@bindings/StintRow";
import type { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";

import { CompoundBadge } from "@/components/compound-badge";
import { DataTable } from "@/components/data-table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { compoundColour, compoundLabel, formatLapTime } from "@/lib/format";
import { useStrategy } from "@/lib/queries";

interface DriverRow {
  driverNumber: number;
  acronym: string;
  segments: StintRow[];
}

export function StrategyView({ sessionKey }: { sessionKey: number }) {
  const query = useStrategy(sessionKey);

  const rows = useMemo<DriverRow[]>(() => {
    const map = new Map<number, DriverRow>();
    for (const stint of query.data?.stints ?? []) {
      const existing = map.get(stint.driver_number);
      if (existing) {
        existing.segments.push(stint);
      } else {
        map.set(stint.driver_number, {
          driverNumber: stint.driver_number,
          acronym: stint.acronym,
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
        (a, b) => (a.segments[0]?.lap_start ?? 0) - (b.segments[0]?.lap_start ?? 0),
      );
  }, [query.data]);

  const totalLaps = useMemo(() => {
    const data = query.data;
    if (!data) return 1;
    const max = data.stints.reduce(
      (value, stint) => Math.max(value, stint.lap_end),
      data.total_laps,
    );
    return Math.max(max, 1);
  }, [query.data]);

  const compounds = useMemo(() => {
    const seen = new Set<string>();
    for (const stint of query.data?.stints ?? []) {
      seen.add(stint.compound.toUpperCase());
    }
    return [...seen];
  }, [query.data]);

  const columns = useMemo<ColumnDef<StintRow>[]>(
    () => [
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
      { accessorKey: "stint", header: "Stint" },
      {
        accessorKey: "compound",
        header: "Compound",
        cell: ({ getValue }) => (
          <CompoundBadge compound={getValue() as string} />
        ),
      },
      {
        id: "laps",
        header: "Laps",
        accessorFn: (row) => `${row.lap_start}–${row.lap_end}`,
        cell: ({ row }) => (
          <span className="tabular text-zinc-400">
            {row.original.lap_start}–{row.original.lap_end}
          </span>
        ),
      },
      {
        accessorKey: "lap_count",
        header: "Length",
        cell: ({ getValue }) => (
          <span className="tabular">{getValue() as number}</span>
        ),
      },
      {
        accessorKey: "avg_lap_time",
        header: "Avg pace",
        cell: ({ getValue }) => (
          <span className="tabular">{formatLapTime(getValue() as number | null)}</span>
        ),
      },
    ],
    [],
  );

  if (query.isLoading) {
    return <Skeleton className="h-[520px] w-full" />;
  }

  if (query.isError) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-zinc-400">
          Could not load stint data: {query.error.message}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>Tire Strategy</CardTitle>
            <p className="text-xs text-zinc-500">
              Stint timeline across {totalLaps} laps
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {compounds.map((compound) => (
              <span
                key={compound}
                className="flex items-center gap-1.5 text-[11px] text-zinc-400"
              >
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: compoundColour(compound) }}
                />
                {compoundLabel(compound)}
              </span>
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {rows.map((row) => (
            <div key={row.driverNumber} className="flex items-center gap-3">
              <div className="w-12 shrink-0 text-right text-[11px] font-medium text-zinc-400">
                {row.acronym}
              </div>
              <div className="relative h-6 flex-1 overflow-hidden rounded bg-surface-2">
                {row.segments.map((segment) => {
                  const left = ((segment.lap_start - 1) / totalLaps) * 100;
                  const width = (segment.lap_count / totalLaps) * 100;
                  const showLabel = width > 4;
                  return (
                    <div
                      key={`${row.driverNumber}-${segment.stint}`}
                      className="absolute inset-y-0 flex items-center justify-center border-r border-black/50 text-[10px] font-bold text-black/70"
                      style={{
                        left: `${left}%`,
                        width: `${width}%`,
                        backgroundColor: compoundColour(segment.compound),
                      }}
                      title={`${segment.acronym} · ${segment.compound} · L${segment.lap_start}–${segment.lap_end}`}
                    >
                      {showLabel ? compoundLabel(segment.compound) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Stint Summary</CardTitle>
          <p className="text-xs text-zinc-500">
            Sortable by length, compound and average pace
          </p>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <DataTable
            data={query.data?.stints ?? []}
            columns={columns}
            initialSort={[{ id: "driver", desc: false }]}
            empty="No stint data"
          />
        </CardContent>
      </Card>
    </div>
  );
}
