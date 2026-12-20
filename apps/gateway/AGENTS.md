# apps/gateway — Bun HTTP (8520)

Yerel API sunucusu. Giriş: `src/index.ts` — `export async function handle(req): Promise<Response>`
(routing burada, `Bun.serve` sadece sarmalar).

## Güvenlik (bozmayın)
- **API anahtarı her zaman zorunlu** — localhost dahil; yalnız `/health` muaf. Bearer (`yetkili()`).
- Dış kapı varsayılan **kapalı**: `HTTP_ACIK = process.env.SAKAI_HTTP === "1"`; açılınca yalnız
  `x-sakai-internal` jetonuyla (`IC_JETON`, `pools/internal-token.json`) — `kapiGecer`.
- CORS: `CORS_IZINLI = {app://sakai, http://127.0.0.1:8522, null}`, `corsYansit(req)`; wildcard yok.
- `/sakai/v1/api` GET/POST `{acik, revoke}` (API durumu; POST revoke → yeni anahtar).
- Sır dosyaları `pools/` altında, gitignored: `api-key.json`, `internal-token.json`, `keys.json`.

## Rotalar (sade AI katmanı)
`/health`, `/sakai/v1/calls`, `/models`, `/pools/*` (providers + models), `/profiles`, `/threads*`,
`/models/refresh`, `/providers*`. Eski `/tiers`, `/purposes`, `/tasks/*`, `/decide` kaldırıldı.

## Sade AI katmanı + LM Studio
- Tek çağrı yolu: `Sakai` (sdk) → `pipeline` (`runOnce`/`runStream`) → adapter. Muhakeme turları, hakem/judge,
  modality yardımcıları, purposes, tools/agents/workflows/swarms yok.
- Sağlayıcılar OpenAI uyumlu; şu an yalnız `lmstudio` var (`http://127.0.0.1:1234/v1`, `keyEnv: ""` → anahtar gerekmez). nvidia/go kaldırıldı; kaldırılmış sağlayıcıların modelleri refresh'te havuzdan atılır.
- `packages/connect/src/scan.ts`: LM Studio için `/api/v0/models` (llm+vlm, `max_context_length` → `limits.context`),
  yedek `/v1/models`; model adından parametre (örn. `gemma-3-2b-it` → `small`, `fast`); embeddings/PII/rerank elenir.
- Küçük modeller: `pipeline.mesajKirp()` `limits.context` varsa eski mesajları atar, son mesajı kırpar.
- `pools/` yalnız `providers.json`, `models.json` (+ gitignored anahtarlar).

## Komutlar
- `bun run start` (monorepo kökünden) = gateway; `bun run dev` = gateway + web.
- Test: `bun test` (kök) — 37 test / 7 dosya (`test/*.test.ts`, mock upstream'li).
- `bun run test:offline`, `bun run test:server` (kök).
