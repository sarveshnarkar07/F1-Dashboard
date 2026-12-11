import {
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { z } from "zod";

import { RootLayout } from "@/components/root-layout";
import { IndexPage } from "@/pages/index";
import { SeasonPage } from "@/pages/season";
import { SessionPage } from "@/pages/session";
import { StrategyPage } from "@/pages/strategy";

const rootRoute = createRootRoute({ component: RootLayout });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: IndexPage,
});

const viewSchema = z
  .enum([
    "laps",
    "telemetry",
    "positions",
    "strategy",
    "replay",
    "track",
    "optimizer",
  ])
  .catch("laps");

const sessionSearchSchema = z.object({
  view: viewSchema,
  d1: z.coerce.number().int().optional(),
  d2: z.coerce.number().int().optional(),
  lap1: z.coerce.number().int().optional(),
  lap2: z.coerce.number().int().optional(),
  lap: z.coerce.number().int().optional(),
  driver: z.coerce.number().int().optional(),
  compareDriver: z.coerce.number().int().optional(),
  includeSc: z.enum(["0", "1"]).optional(),
  pitLoss: z.coerce.number().optional(),
  fuelEffect: z.coerce.number().optional(),
});

export type SessionSearch = z.infer<typeof sessionSearchSchema>;

const sessionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sessions/$sessionKey",
  validateSearch: (search: Record<string, unknown>): SessionSearch =>
    sessionSearchSchema.parse(search),
  component: SessionPage,
});

const seasonSearchSchema = z.object({
  year: z.coerce.number().int().optional(),
});

export type SeasonSearch = z.infer<typeof seasonSearchSchema>;

const seasonRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/season",
  validateSearch: (search: Record<string, unknown>): SeasonSearch =>
    seasonSearchSchema.parse(search),
  component: SeasonPage,
});

const strategyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/strategy",
  component: StrategyPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  sessionRoute,
  seasonRoute,
  strategyRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
  scrollRestoration: true,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
