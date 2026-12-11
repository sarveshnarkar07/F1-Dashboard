import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { SessionPicker } from "@/components/session-picker";
import { Card } from "@/components/ui/card";

export function StrategyPage() {
  return (
    <div className="space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs text-zinc-500 transition-colors hover:text-zinc-300"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Home
      </Link>

      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
          Strategy Optimizer
        </h1>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-zinc-500">
          Pick a Race or Sprint. The engine fits tyre degradation from that
          session's real laps, parses its neutralisations, then solves the
          fastest legal strategy and compares it with what the winner actually
          did.
        </p>
      </header>

      <Card className="p-5">
        <SessionPicker initialView="optimizer" />
      </Card>
    </div>
  );
}
