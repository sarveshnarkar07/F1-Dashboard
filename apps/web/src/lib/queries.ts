import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { api } from "./api";
import { useDebouncedValue } from "./use-debounced";

export function useYears() {
  return useQuery({
    queryKey: ["years"],
    queryFn: ({ signal }) => api.years(signal),
  });
}

export function useMeetings(year?: number) {
  return useQuery({
    queryKey: ["meetings", year],
    queryFn: ({ signal }) => api.meetings(year as number, signal),
    enabled: typeof year === "number",
  });
}

export function useSessions(meetingKey?: number) {
  return useQuery({
    queryKey: ["sessions", meetingKey],
    queryFn: ({ signal }) => api.sessions(meetingKey as number, signal),
    enabled: typeof meetingKey === "number",
  });
}

export function useOverview(sessionKey: number) {
  return useQuery({
    queryKey: ["overview", sessionKey],
    queryFn: ({ signal }) => api.overview(sessionKey, signal),
  });
}

export function useLaps(sessionKey: number, drivers?: string, enabled = true) {
  return useQuery({
    queryKey: ["laps", sessionKey, drivers ?? "all"],
    queryFn: ({ signal }) => api.laps(sessionKey, drivers, signal),
    enabled,
  });
}

export function useTelemetry(
  sessionKey: number,
  driver1?: number,
  driver2?: number,
  lap1?: number,
  lap2?: number,
) {
  return useQuery({
    queryKey: ["telemetry", sessionKey, driver1, driver2, lap1, lap2],
    queryFn: ({ signal }) =>
      api.telemetry(sessionKey, driver1 as number, driver2 as number, lap1, lap2, signal),
    enabled: typeof driver1 === "number" && typeof driver2 === "number",
  });
}

export function usePositions(sessionKey: number) {
  return useQuery({
    queryKey: ["positions", sessionKey],
    queryFn: ({ signal }) => api.positions(sessionKey, signal),
  });
}

export function useStrategy(sessionKey: number, enabled = true) {
  return useQuery({
    queryKey: ["strategy", sessionKey],
    queryFn: ({ signal }) => api.strategy(sessionKey, signal),
    enabled,
  });
}

export function useReplay(sessionKey: number, enabled = true) {
  return useQuery({
    queryKey: ["replay", sessionKey],
    queryFn: ({ signal }) => api.replay(sessionKey, signal),
    enabled,
  });
}

export function useTrack(
  sessionKey: number,
  lap?: number,
  driver?: number,
  enabled = true,
) {
  return useQuery({
    queryKey: ["track", sessionKey, lap, driver],
    queryFn: ({ signal }) => api.track(sessionKey, lap, driver, signal),
    enabled,
    // Keep the previous lap's map on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

export function useRaceControl(sessionKey: number) {
  return useQuery({
    queryKey: ["race-control", sessionKey],
    queryFn: ({ signal }) => api.raceControl(sessionKey, signal),
  });
}

export function useSeason(year?: number) {
  return useQuery({
    queryKey: ["season", year],
    queryFn: ({ signal }) => api.season(year as number, signal),
    enabled: typeof year === "number",
  });
}

export interface OptimalStrategyParams {
  driverNumber?: number;
  includeSc?: boolean;
  pitLoss?: number;
  fuelEffect?: number;
}

export function useOptimalStrategy(
  sessionKey: number,
  params: OptimalStrategyParams,
  enabled = true,
) {
  const driverNumber = useDebouncedValue(params.driverNumber, 150);
  const includeSc = useDebouncedValue(params.includeSc, 150);
  const pitLoss = useDebouncedValue(params.pitLoss, 150);
  const fuelEffect = useDebouncedValue(params.fuelEffect, 150);

  return useQuery({
    queryKey: [
      "optimal-strategy",
      sessionKey,
      driverNumber,
      includeSc,
      pitLoss,
      fuelEffect,
    ],
    queryFn: ({ signal }) =>
      api.optimalStrategy(
        sessionKey,
        { driverNumber, includeSc, pitLoss, fuelEffect },
        signal,
      ),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
  });
}
