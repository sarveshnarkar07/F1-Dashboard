import * as Dialog from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import { Search } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

export interface PaletteGroup {
  name: string;
  items: PaletteItem[];
}

interface PaletteContextValue {
  groups: PaletteGroup[];
  setGroups: (groups: PaletteGroup[]) => void;
}

const PaletteContext = createContext<PaletteContextValue | null>(null);

export function PaletteProvider({ children }: { children: ReactNode }) {
  const [groups, setGroups] = useState<PaletteGroup[]>([]);
  const value = useMemo(() => ({ groups, setGroups }), [groups]);
  return (
    <PaletteContext.Provider value={value}>{children}</PaletteContext.Provider>
  );
}

export function usePalette() {
  const value = useContext(PaletteContext);
  if (!value) {
    throw new Error("usePalette must be used within a PaletteProvider");
  }
  return value;
}

/** Register command-palette actions for the current route. Memoize `groups`. */
export function useRegisterCommands(groups: PaletteGroup[]) {
  const { setGroups } = usePalette();
  useEffect(() => {
    setGroups(groups);
    return () => setGroups([]);
  }, [groups, setGroups]);
}

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { groups } = usePalette();

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-[16%] z-50 w-[92vw] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-line bg-[#0c0c0f] shadow-2xl">
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <Dialog.Description className="sr-only">
            Jump to a view or session.
          </Dialog.Description>
          <Command loop className="flex flex-col">
            <div className="flex items-center gap-2 border-b border-line px-3">
              <Search className="h-4 w-4 text-zinc-500" />
              <Command.Input
                autoFocus
                placeholder="Search views, sessions, drivers…"
                className="h-12 w-full bg-transparent text-sm text-zinc-100 outline-none placeholder:text-zinc-600"
              />
            </div>
            <Command.List className="max-h-[50vh] overflow-y-auto p-2">
              <Command.Empty className="py-8 text-center text-sm text-zinc-500">
                No results.
              </Command.Empty>
              {groups.map((group) => (
                <Command.Group
                  key={group.name}
                  heading={group.name}
                  className="mb-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-zinc-600"
                >
                  {group.items.map((item) => (
                    <Command.Item
                      key={item.id}
                      value={`${item.label} ${item.hint ?? ""}`}
                      onSelect={() => {
                        item.run();
                        onOpenChange(false);
                      }}
                      className="flex cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-sm text-zinc-300 outline-none"
                    >
                      <span>{item.label}</span>
                      {item.hint ? (
                        <span className="text-[11px] text-zinc-500">
                          {item.hint}
                        </span>
                      ) : null}
                    </Command.Item>
                  ))}
                </Command.Group>
              ))}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
