import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { SessionPicker } from "@/components/session-picker";

const FEATURES = [
  {
    title: "Lap Analysis",
    body: "Lap-time curves with out-lap and safety-car filtering, plus fastest-lap gaps.",
  },
  {
    title: "Telemetry",
    body: "Distance-aligned speed, throttle, brake, gear, RPM and time delta.",
  },
  {
    title: "Race Progress",
    body: "Lap-by-lap position bump chart with pit-stop markers.",
  },
  {
    title: "Tire Strategy",
    body: "Stint Gantt timeline and sortable compound / pace summary.",
  },
];

export function IndexPage() {
  return (
    <div className="space-y-8">
      <section className="pt-4">
        <Badge className="border-accent/40 bg-accent/10 text-accent">
          v3 · OpenF1 · Rust + React
        </Badge>
        <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight text-zinc-50 sm:text-4xl">
          Pit-wall precision for every session.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-400">
          Ten seasons of timing, telemetry and strategy, ingested from OpenF1 by a
          Rust backend and rendered at 60fps. Pick a session to begin.
        </p>
      </section>

      <Card className="p-5">
        <SessionPicker />
      </Card>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((feature) => (
          <div
            key={feature.title}
            className="rounded-lg border border-line bg-surface p-4"
          >
            <h2 className="text-sm font-medium text-zinc-200">{feature.title}</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
              {feature.body}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}
