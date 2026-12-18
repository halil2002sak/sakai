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

## Rotalar
`/health`, `/sakai/v1/calls`, `/models`, `/pools/*`, `/profiles`, `/threads*`, `/tiers`, `/purposes`,
`/tasks/<name>`, `/decide`, `/providers*`.

## Komutlar
- `bun run start` (monorepo kökünden) = gateway; `bun run dev` = gateway + web.
- Test: `bun test` (kök) — 56 test / 8 dosya (`test/*.test.ts`, mock upstream'li).
- `bun run test:offline`, `bun run test:server` (kök).
