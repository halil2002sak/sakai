// cli.ts - baglantilari tara, modelleri havuza dusur
// Kullanim: bun run connect

import { tara, type ModelTarama, type ProviderTarama } from "./scan";

const DIR = process.env.SAKAI_POOLS ?? "pools";

const pf = Bun.file(`${DIR}/providers.json`);
if (!(await pf.exists())) {
  console.error(`provider havuzu yok: ${DIR}/providers.json`);
  process.exit(1);
}

const pj = (await pf.json()) as { providers?: ProviderTarama[] };
const providers = pj.providers ?? [];

const models: ModelTarama[] = [];

for (const p of providers) {
  const anahtar = p.keyEnv ? (process.env[p.keyEnv] ?? "") : "";
  if (p.keyEnv && !anahtar) {
    console.log(`atlandi (anahtar yok): ${p.id} [${p.keyEnv}]`);
    continue;
  }

  try {
    const liste = await tara(p, anahtar);
    models.push(...liste);
    console.log(`${p.id}: ${liste.length} model`);
  } catch (e) {
    console.log(`hata: ${p.id} ${(e as Error).message}`);
  }
}

models.sort((a, b) => a.ref.localeCompare(b.ref));

await Bun.write(
  `${DIR}/models.json`,
  JSON.stringify({ format: "sakai/pools/models/1", models }, null, 2) + "\n",
);

console.log(`yazildi: ${DIR}/models.json (${models.length} model)`);
