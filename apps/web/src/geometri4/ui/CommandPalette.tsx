// geometri4/ui/CommandPalette.tsx - Ctrl+K komut paleti (cmdk)
import { Command } from "cmdk";
import { useEffect, useState } from "react";

export type Cmd = { id: string; label: string; hint?: string; run: () => void };

export function CommandPalette({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: Cmd[] }) {
  const [q, setQ] = useState("");
  useEffect(() => { if (open) setQ(""); }, [open]);
  if (!open) return null;
  return (
    <div className="geo-cmd-back" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <Command className="geo-cmd" label="Komut paleti">
        <Command.Input autoFocus value={q} onValueChange={setQ} placeholder="Komut ara… (Esc kapat)" className="geo-cmd-input" />
        <Command.List className="geo-cmd-list">
          <Command.Empty className="geo-cmd-empty">Sonuç yok</Command.Empty>
          {commands.map((c) => (
            <Command.Item key={c.id} value={c.label + (c.hint ?? "")} className="geo-cmd-item"
              onSelect={() => { c.run(); onClose(); }}>
              <span>{c.label}</span>{c.hint && <kbd>{c.hint}</kbd>}
            </Command.Item>
          ))}
        </Command.List>
      </Command>
    </div>
  );
}
