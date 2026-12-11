import { Outlet } from "@tanstack/react-router";

import { AppShell } from "./app-shell";
import { PaletteProvider } from "./command-palette";

export function RootLayout() {
  return (
    <PaletteProvider>
      <AppShell>
        <Outlet />
      </AppShell>
    </PaletteProvider>
  );
}
