// Monaco Editor dosyalarini public/monaco/vs altina kopyalar (AMD yukleyici + dil/worker parcalari).
import { cp, mkdir } from "node:fs/promises";
import { join } from "node:path";

export async function monacoKopyala(webDir: string): Promise<boolean> {
  const kaynak = join(webDir, "..", "..", "node_modules", "monaco-editor", "min", "vs");
  const hedef = join(webDir, "public", "monaco", "vs");
  const mevcut = Bun.file(join(hedef, "loader.js"));
  if (await mevcut.exists()) return false; // zaten kopyalanmis (monaco guncellenince public/monaco silinmeli)
  await mkdir(join(webDir, "public", "monaco"), { recursive: true });
  await cp(kaynak, hedef, { recursive: true, force: true });
  return true;
}
