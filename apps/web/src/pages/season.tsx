import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { SeasonView } from "@/components/season/season-view";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useSeason, useYears } from "@/lib/queries";

const route = getRouteApi("/season");

export function SeasonPage() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const years = useYears();
  const year = search.year ?? years.data?.[0];
  const season = useSeason(year);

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
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
            Season
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Championship, teammate battles and race-pace evolution
          </p>
        </div>
        <div className="w-28">
          <Select
            value={year ?? ""}
            onChange={(event) =>
              void navigate({
                search: { year: Number(event.target.value) },
                replace: true,
                resetScroll: false,
              })
            }
            disabled={years.isLoading}
          >
            {!years.data && <option value="">Loading…</option>}
            {years.data?.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </div>
      </header>

      {season.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-64 w-full" />
          <p className="text-xs text-zinc-500">
            Building the championship from race results — the first load for a
            season warms the cache and can take a minute.
          </p>
        </div>
      ) : null}

      {season.isError ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-zinc-400">
            Could not build season summary: {season.error.message}
          </CardContent>
        </Card>
      ) : null}

      {season.data ? <SeasonView data={season.data} /> : null}
    </div>
  );
}
