// shell/CommandCenter.tsx - VS Code tarzı komut merkezi: başlığın ortasında Ctrl+K kutusu
import { Search } from "../icons";

export function CommandCenter({ onOpen, label, hint }: { onOpen: () => void; label: string; hint: string }) {
  return (
    <button type="button" className="komut-merkez" onClick={onOpen} title={`${label} (${hint})`} aria-label={label}>
      <Search size={13} />
      <span className="komut-merkez-yazi">{label}</span>
      <kbd>{hint}</kbd>
    </button>
  );
}
