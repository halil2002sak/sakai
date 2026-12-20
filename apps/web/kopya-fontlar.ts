// Monocolor font dosyalarini public/fonts/ altina kopyalar (fonts.css goreli url kullanir).
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { Glob } from "bun";

export async function fontlariKopyala(webDir: string): Promise<number> {
  const kaynak = join(webDir, "..", "..", "node_modules", "monocolor", "src", "fonts");
  const hedef = join(webDir, "public", "fonts");
  await mkdir(hedef, { recursive: true });
  let adet = 0;
  for await (const yol of new Glob("*.woff2").scan(kaynak)) {
    const ad = yol.replaceAll("\\", "/").split("/").pop()!;
    await Bun.write(join(hedef, ad), Bun.file(join(kaynak, yol)));
    adet++;
  }
  return adet;
}
