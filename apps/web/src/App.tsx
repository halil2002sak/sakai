import { SettingsProvider } from "./state/settings";
import { AppShell } from "./shell/AppShell";

export function App() {
  return (
    <SettingsProvider>
      <AppShell />
    </SettingsProvider>
  );
}
