import { compoundColour, compoundLabel } from "@/lib/format";

export function CompoundBadge({
  compound,
}: {
  compound: string | null | undefined;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-zinc-300">
      <span
        className="h-2.5 w-2.5 rounded-full border border-white/20"
        style={{ backgroundColor: compoundColour(compound) }}
      />
      {compoundLabel(compound)}
    </span>
  );
}
