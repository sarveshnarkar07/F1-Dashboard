import type { LapsResponse } from "@bindings/LapsResponse";
import type { MeetingDto } from "@bindings/MeetingDto";
import type { PositionResponse } from "@bindings/PositionResponse";
import type { SessionDto } from "@bindings/SessionDto";
import type { SessionOverview } from "@bindings/SessionOverview";
import type { StrategyResponse } from "@bindings/StrategyResponse";
import type { TelemetryResponse } from "@bindings/TelemetryResponse";
import type {
  RaceControlEvent,
  ReplayData,
  SeasonData,
  StrategyOptimization,
  TrackData,
} from "./contracts";

// Relative by default so the SPA and API share one origin (prod via the Rust
// server, dev via the Vite proxy). Override for split deployments.
const BASE = (import.meta.env.VITE_API_BASE_URL ?? "/api/v1").replace(/\/$/, "");

type Query = Record<string, string | number | undefined>;

async function request<T>(
  path: string,
  query?: Query,
  signal?: AbortSignal,
): Promise<T> {
  const params = new URLSearchParams();
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== "") {
        params.set(key, String(value));
      }
    }
  }

  const qs = params.toString();
  const response = await fetch(`${BASE}${path}${qs ? `?${qs}` : ""}`, {
    signal,
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;
    try {
      const body = (await response.json()) as {
        error?: { message?: string };
      };
      if (body?.error?.message) {
        message = body.error.message;
      }
    } catch {
      // Non-JSON error body; keep the HTTP status message.
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export const api = {
  years: (signal?: AbortSignal) => request<number[]>("/years", undefined, signal),
  meetings: (year: number, signal?: AbortSignal) =>
    request<MeetingDto[]>("/meetings", { year }, signal),
  sessions: (meetingKey: number, signal?: AbortSignal) =>
    request<SessionDto[]>(`/meetings/${meetingKey}/sessions`, undefined, signal),
  overview: (sessionKey: number, signal?: AbortSignal) =>
    request<SessionOverview>(`/sessions/${sessionKey}/overview`, undefined, signal),
  laps: (sessionKey: number, drivers?: string, signal?: AbortSignal) =>
    request<LapsResponse>(`/sessions/${sessionKey}/laps`, { drivers }, signal),
  telemetry: (
    sessionKey: number,
    driver1: number,
    driver2: number,
    lap1?: number,
    lap2?: number,
    signal?: AbortSignal,
  ) =>
    request<TelemetryResponse>(
      `/sessions/${sessionKey}/telemetry`,
      { driver1, driver2, lap1, lap2 },
      signal,
    ),
  positions: (sessionKey: number, signal?: AbortSignal) =>
    request<PositionResponse>(`/sessions/${sessionKey}/positions`, undefined, signal),
  strategy: (sessionKey: number, signal?: AbortSignal) =>
    request<StrategyResponse>(`/sessions/${sessionKey}/strategy`, undefined, signal),
  replay: (sessionKey: number, signal?: AbortSignal) =>
    request<ReplayData>(`/sessions/${sessionKey}/replay`, undefined, signal),
  track: (sessionKey: number, lap?: number, driver?: number, signal?: AbortSignal) =>
    request<TrackData>(`/sessions/${sessionKey}/track`, { lap, driver }, signal),
  raceControl: (sessionKey: number, signal?: AbortSignal) =>
    request<RaceControlEvent[]>(`/sessions/${sessionKey}/race-control`, undefined, signal),
  season: (year: number, signal?: AbortSignal) =>
    request<SeasonData>(`/season/${year}/summary`, undefined, signal),
  optimalStrategy: (
    sessionKey: number,
    params: {
      driverNumber?: number;
      includeSc?: boolean;
      pitLoss?: number;
      fuelEffect?: number;
    },
    signal?: AbortSignal,
  ) =>
    request<StrategyOptimization>(
      `/sessions/${sessionKey}/strategy/optimal`,
      {
        driver_number: params.driverNumber,
        include_sc_windows:
          params.includeSc === undefined
            ? undefined
            : params.includeSc
              ? "true"
              : "false",
        pit_loss_override_s: params.pitLoss,
        fuel_effect_s: params.fuelEffect,
      },
      signal,
    ),
};
