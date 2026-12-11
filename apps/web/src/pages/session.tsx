import type { ResultRow } from "@bindings/ResultRow";
import type { ColumnDef } from "@tanstack/react-table";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { useMemo } from "react";

import { useRegisterCommands, type PaletteGroup } from "@/components/command-palette";
import { DataTable } from "@/components/data-table";
import { TrackView } from "@/components/track/track-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LapAnalysisView } from "@/components/views/lap-analysis";
import { PositionsView } from "@/components/views/positions";
import { ReplayView } from "@/components/replay/replay-view";
import { StrategyView } from "@/components/views/strategy";
import { TelemetryView } from "@/components/views/telemetry";
import { StrategyOptimizerView } from "@/components/strategy-optimizer/strategy-optimizer-view";
import { WatchlistPanel } from "@/components/watchlist/watchlist-panel";
import {
  copyShareLink,
  downloadCanvasPng,
  downloadCsv,
  findChartCanvases,
} from "@/lib/export";
import {
  useLaps,
  useOptimalStrategy,
  useOverview,
  useReplay,
  useStrategy,
  useTrack,
} from "@/lib/queries";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const route = getRouteApi("/sessions/$sessionKey");

type View =
  | "laps"
  | "telemetry"
  | "positions"
  | "strategy"
  | "replay"
  | "track"
  | "optimizer";

interface SearchPatch {
  view?: View;
  d1?: number;
  d2?: number;
  lap1?: number;
  lap2?: number;
  lap?: number;
  driver?: number;
  compareDriver?: number;
  includeSc?: "0" | "1";
  pitLoss?: number;
  fuelEffect?: number;
}

const VIEWS: { id: View; label: string }[] = [
  { id: "laps", label: "Lap Analysis" },
  { id: "telemetry", label: "Telemetry" },
  { id: "positions", label: "Race Progress" },
  { id: "replay", label: "Replay" },
  { id: "strategy", label: "Tire Strategy" },
  { id: "optimizer", label: "Strategy Optimizer" },
  { id: "track", label: "Track Map" },
];

function Kpi({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
        {label}
      </div>
      <div className="mt-1 truncate text-xl font-semibold tabular text-zinc-100">
        {value}
      </div>
      {hint ? <div className="mt-0.5 text-[11px] text-zinc-500">{hint}</div> : null}
    </div>
  );
}

export function SessionPage() {
  const { sessionKey } = route.useParams();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const key = Number(sessionKey);
  const overview = useOverview(key);

  // Default the telemetry pair to classified order (winner first).
  const telemetryDrivers = useMemo(() => {
    const data = overview.data;
    if (!data) return [];
    const order = new Map(
      data.results.map((row) => [row.driver_number, row.position] as const),
    );
    return [...data.drivers].sort(
      (a, b) =>
        (order.get(a.driver_number) ?? Number.MAX_SAFE_INTEGER) -
        (order.get(b.driver_number) ?? Number.MAX_SAFE_INTEGER),
    );
  }, [overview.data]);

  const trackQuery = useTrack(
    key,
    search.lap,
    search.driver,
    search.view === "track",
  );
  const replayQuery = useReplay(key, search.view === "replay");
  const watchlistEnabled = search.view === "laps" || search.view === "replay";
  const watchLaps = useLaps(key, undefined, watchlistEnabled);
  const watchStints = useStrategy(key, watchlistEnabled);

  const eligibleForOptimizer = overview.data?.session_type === "Race";
  const optimizerParams = {
    includeSc: search.includeSc === "1",
    pitLoss: search.pitLoss,
    fuelEffect: search.fuelEffect,
    compareDriver: search.compareDriver,
  };
  const optimizerQuery = useOptimalStrategy(
    key,
    {
      driverNumber: search.compareDriver,
      includeSc: optimizerParams.includeSc,
      pitLoss: search.pitLoss,
      fuelEffect: search.fuelEffect,
    },
    search.view === "optimizer" && eligibleForOptimizer,
  );

  const updateSearch = (patch: SearchPatch) => {
    void navigate({
      search: (previous) => ({ ...previous, ...patch }),
      replace: true,
      // Slider changes must not yank the page back to the top.
      resetScroll: false,
    });
  };

  const commands = useMemo<PaletteGroup[]>(    () => [
      {
        name: "Views",
        items: VIEWS.map((view) => ({
          id: view.id,
          label: view.label,
          hint: search.view === view.id ? "current" : "view",
          run: () => updateSearch({ view: view.id }),
        })),
      },
      {
        name: "Navigate",
        items: [
          {
            id: "home",
            label: "Session picker",
            hint: "home",
            run: () => void navigate({ to: "/" }),
          },
        ],
      },
    ],
    // updateSearch is stable for the life of the route render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigate, search.view],
  );

  useRegisterCommands(commands);

  const resultColumns = useMemo<ColumnDef<ResultRow>[]>(
    () => [
      {
        accessorKey: "position",
        header: "Pos",
        cell: ({ getValue }) => (
          <span className="tabular text-zinc-400">{getValue() as number}</span>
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
      { accessorKey: "team_name", header: "Team" },
      {
        accessorKey: "points",
        header: "Points",
        cell: ({ getValue }) => (
          <span className="tabular">{getValue() as number}</span>
        ),
      },
    ],
    [],
  );

  if (!Number.isFinite(key)) {
    return <div className="text-sm text-zinc-400">Invalid session key.</div>;
  }

  const handleCopy = async () => {
    try {
      await copyShareLink();
      toast.success("Link copied to clipboard");
    } catch {
      toast.error("Could not copy link");
    }
  };

  const handlePng = () => {
    const [canvas] = findChartCanvases();
    if (!canvas) {
      toast.error("No chart on screen to export");
      return;
    }
    downloadCanvasPng(canvas, `${overview.data?.session_name ?? "f1"}-chart.png`);
  };

  const handleCsv = () => {
    if (!overview.data) {
      toast.error("Session not loaded yet");
      return;
    }
    downloadCsv(
      overview.data.results as unknown as Record<string, unknown>[],
      `classification-${key}.csv`,
    );
  };

  const title = overview.data?.session_name;

  return (
    <div className="space-y-5">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs text-zinc-500 transition-colors hover:text-zinc-300"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Session picker
      </Link>

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {overview.isLoading ? (
            <Skeleton className="h-8 w-64" />
          ) : (
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
              {title ?? `Session ${key}`}
            </h1>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            {overview.data ? (
              <>
                <Badge>{overview.data.session_type}</Badge>
                <span>{overview.data.circuit_short_name}</span>
                <span aria-hidden>·</span>
                <span>{overview.data.year}</span>
              </>
            ) : (
              <Skeleton className="h-4 w-48" />
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleCopy}>
            Copy link
          </Button>
          <Button variant="outline" size="sm" onClick={handlePng}>
            PNG
          </Button>
          <Button variant="outline" size="sm" onClick={handleCsv}>
            CSV
          </Button>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label="Total laps"
          value={overview.data?.total_laps ?? "—"}
          hint="Green-flag session length"
        />
        <Kpi
          label="Drivers"
          value={overview.data?.drivers.length ?? "—"}
          hint="On the entry list"
        />
        <Kpi
          label="Session"
          value={overview.data?.session_type ?? "—"}
          hint={overview.data ? `${overview.data.year} season` : undefined}
        />
        <Kpi
          label="Circuit"
          value={overview.data?.circuit_short_name ?? "—"}
          hint="Current venue"
        />
      </div>

      {overview.data && overview.data.results.length > 0 ? (
        <details className="group rounded-lg border border-line bg-surface">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm text-zinc-300">
            Session classification
            <ChevronDown className="h-4 w-4 text-zinc-500 transition-transform group-open:rotate-180" />
          </summary>
          <div className="border-t border-line">
            <DataTable
              data={overview.data.results}
              columns={resultColumns}
              initialSort={[{ id: "position", desc: false }]}
            />
          </div>
        </details>
      ) : null}

      <div className="flex flex-wrap gap-1 border-b border-line pb-2">
        {VIEWS.map((view) => (
          <button
            key={view.id}
            type="button"
            onClick={() => updateSearch({ view: view.id })}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              search.view === view.id
                ? "bg-surface-2 text-zinc-50"
                : "text-zinc-500 hover:text-zinc-300",
            )}
          >
            {view.label}
          </button>
        ))}
      </div>

      {search.view === "laps" && <LapAnalysisView sessionKey={key} />}

      {search.view === "telemetry" && (
        <TelemetryView
          sessionKey={key}
          drivers={telemetryDrivers}
          driver1={search.d1}
          driver2={search.d2}
          lap1={search.lap1}
          lap2={search.lap2}
          onChange={(patch) => updateSearch(patch)}
        />
      )}

      {search.view === "positions" && <PositionsView sessionKey={key} />}

      {search.view === "replay" &&
        (replayQuery.isLoading ? (
          <Skeleton className="h-[560px] w-full" />
        ) : replayQuery.isError ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-zinc-400">
              {replayQuery.error.message}
            </CardContent>
          </Card>
        ) : replayQuery.data ? (
          <ReplayView
            data={replayQuery.data}
            lap={search.lap ?? 1}
            onLapChange={(lap) => updateSearch({ lap })}
          />
        ) : null)}

      {search.view === "strategy" && <StrategyView sessionKey={key} />}

      {search.view === "optimizer" &&
        (overview.isLoading ? (
          <Skeleton className="h-[620px] w-full" />
        ) : !eligibleForOptimizer ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-zinc-400">
              The strategy optimizer is available for Race and Sprint sessions.
            </CardContent>
          </Card>
        ) : optimizerQuery.isLoading ? (
          <Skeleton className="h-[620px] w-full" />
        ) : optimizerQuery.isError ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-zinc-400">
              {optimizerQuery.error.message}
            </CardContent>
          </Card>
        ) : optimizerQuery.data ? (
          <StrategyOptimizerView
            data={optimizerQuery.data}
            drivers={telemetryDrivers}
            params={optimizerParams}
            onChange={(patch) => {
              const next: SearchPatch = {};
              if ("includeSc" in patch) {
                next.includeSc = patch.includeSc ? "1" : "0";
              }
              if ("pitLoss" in patch) next.pitLoss = patch.pitLoss;
              if ("fuelEffect" in patch) next.fuelEffect = patch.fuelEffect;
              if ("compareDriver" in patch) next.compareDriver = patch.compareDriver;
              updateSearch(next);
            }}
            onReset={() =>
              updateSearch({
                includeSc: undefined,
                pitLoss: undefined,
                fuelEffect: undefined,
                compareDriver: undefined,
              })
            }
            isFetching={optimizerQuery.isFetching}
          />
        ) : null)}

      {search.view === "track" &&
        (trackQuery.isLoading ? (
          <Skeleton className="h-[560px] w-full" />
        ) : trackQuery.isError ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-zinc-400">
              {trackQuery.error.message}
            </CardContent>
          </Card>
        ) : trackQuery.data ? (
          <TrackView
            data={trackQuery.data}
            lap={search.lap ?? trackQuery.data.lap}
            onLapChange={(lap) => updateSearch({ lap })}
          />
        ) : null)}

      {watchlistEnabled &&
      watchLaps.data &&
      watchStints.data &&
      overview.data ? (
        <details className="group rounded-lg border border-line bg-surface">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm text-zinc-300">
            Watchlist &amp; alerts
            <ChevronDown className="h-4 w-4 text-zinc-500 transition-transform group-open:rotate-180" />
          </summary>
          <div className="border-t border-line p-4">
            <WatchlistPanel
              laps={watchLaps.data.laps}
              stints={watchStints.data.stints}
              drivers={overview.data.drivers}
              lap={search.lap}
            />
          </div>
        </details>
      ) : null}

      {overview.isError ? (
        <Card>
          <CardContent className="py-4 text-sm text-zinc-400">
            Overview unavailable: {overview.error.message}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
