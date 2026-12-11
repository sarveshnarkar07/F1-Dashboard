import { Card, CardContent } from "@/components/ui/card";
import type { StrategyDataQuality } from "@/lib/contracts";
import { compoundColour, compoundLabel } from "@/lib/format";

function formatRetrieved(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function FooterItem({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="text-[9px] font-semibold uppercase tracking-wider text-zinc-600">
        {label}
      </span>
      <span className="tabular text-[10px] text-zinc-400">{value}</span>
    </span>
  );
}

export function DataQualityFooter({
  quality,
  source,
  retrievedAt,
}: {
  quality: StrategyDataQuality;
  source: string;
  retrievedAt: string;
}) {
  return (
    <Card className="bg-surface/60">
      <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3">
        <FooterItem label="Source" value={source} />
        <FooterItem label="Retrieved" value={formatRetrieved(retrievedAt)} />
        <FooterItem label="Clean laps" value={String(quality.clean_laps)} />
        <FooterItem label="Neutral laps" value={String(quality.neutral_laps)} />
        <span className="flex items-center gap-1.5">
          <span className="text-[9px] font-semibold uppercase tracking-wider text-zinc-600">
            Compounds
          </span>
          <span className="flex flex-wrap items-center gap-1.5">
            {quality.compounds_used.length === 0 ? (
              <span className="text-[10px] text-zinc-500">—</span>
            ) : (
              quality.compounds_used.map((compound) => (
                <span
                  key={compound}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-1.5 py-0.5 text-[9px] font-medium text-zinc-400"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: compoundColour(compound) }}
                  />
                  {compoundLabel(compound)}
                </span>
              ))
            )}
          </span>
        </span>
      </CardContent>
    </Card>
  );
}
