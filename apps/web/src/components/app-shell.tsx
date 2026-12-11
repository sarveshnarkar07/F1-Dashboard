import { Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { CommandPalette } from "./command-palette";

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-screen pit-grid">
      <header className="sticky top-0 z-40 border-b border-line bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid h-7 w-7 place-items-center rounded bg-accent text-[10px] font-black tracking-tight text-white">
              F1
            </span>
            <span className="text-sm font-semibold tracking-tight">Pit-Wall</span>
            <span className="hidden text-[11px] text-zinc-500 sm:inline">
              OpenF1 telemetry
            </span>
          </Link>
          <nav className="hidden items-center gap-4 text-xs text-zinc-500 sm:flex">
            <Link
              to="/strategy"
              className="transition-colors hover:text-zinc-200"
              activeProps={{ className: "text-zinc-100" }}
            >
              Strategy
            </Link>
            <Link
              to="/season"
              className="transition-colors hover:text-zinc-200"
              activeProps={{ className: "text-zinc-100" }}
            >
              Season
            </Link>
          </nav>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex items-center gap-2 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs text-zinc-400 transition-colors hover:border-white/20 hover:text-zinc-200"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Search</span>
            <kbd className="rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
              ⌘K
            </kbd>
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
      <CommandPalette open={open} onOpenChange={setOpen} />
    </div>
  );
}
