# Sakai Calls API (sadelestirilmis format)

`POST /sakai/v1/calls` iki govde kabul eder:

- **Yeni/sade format:** `head` + `body` (`config`, `contexts`, `tasks`) - karar ve uretim tek istekte.
- **Eski sohbet formati:** `version` + `messages` (Chat arayuzu ve geriye uyumluluk icin).

Kimlik dogrulama: `Authorization: Bearer <api-key>`; Electron ayrica `x-sakai-internal` jetonu gonderir.

## Istek

```json
{
  "head": {
    "version": "v1"
  },
  "body": {
    "config": {
      "provider": "auto",
      "model": "auto",
      "temperature": 0,
      "maxOutput": 512
    },
    "contexts": [
      { "type": "text", "text": "Open notlar.txt and summarize it briefly." }
    ],
    "tasks": {
      "route": {
        "kind": "choice",
        "instruction": "Which app should handle this request?",
        "options": [
          { "id": "files", "description": "Open, list or edit files" },
          { "id": "chat", "description": "General conversation" }
        ],
        "default": "chat"
      },
      "urgent": {
        "kind": "predicate",
        "instruction": "Is this request urgent?",
        "default": false
      },
      "priority": {
        "kind": "score",
        "instruction": "How important is this request?",
        "levels": ["low", "medium", "high"],
        "default": "medium"
      },
      "summary": {
        "kind": "text",
        "instruction": "Summarize the user's request in one short sentence."
      }
    }
  }
}
```

### Alanklar

- `head.version`: `"v1"` (zorunlu).
- `body.config.provider`: `"auto"` veya saglayici id (`local`, `openai`, ...).
- `body.config.model`: `"auto"` veya model ref/native adi.
- `body.config.temperature`: varsayilan `0`.
- `body.config.maxOutput`: metin gorevleri icin varsayilan `512`.
- `body.contexts`: omnimodal baglam dizisi:
  - `{ "type": "text", "text": "..." }`
  - `{ "type": "image|audio|video", "url": "https://..." }`
  - `{ "type": "image|audio|video|file", "mime": "...", "encoding": "base64", "data": "..." }`
  - `{ "type": "file", "name": "notes.txt", "url": "..." }` (veya base64)
- `body.tasks`: anahtar -> gorev. Anahtarlar cevaptaki `output` alan adlaridir.
  - `choice`: `options` (`["files"]` veya `[{ "id": "files", "description": "..." }]`), istege bagli `default`.
  - `score`: `levels` (ayni bicim), istege bagli `default`.
  - `predicate`: evet/hayir; istege bagli `default` boolean.
  - `text`: serbest icerik; istege bagli `default`, `maxOutput`.
  - Tum gorevlerde `instruction` zorunlu; `retries` 0-3 (varsayilan 1).

## Cevap

```json
{
  "head": { "version": "v1" },
  "body": {
    "output": {
      "route": "files",
      "urgent": false,
      "priority": "high",
      "summary": "The user wants to open and summarize notlar.txt."
    },
    "meta": {
      "provider": "local",
      "model": "local/Nemotron-3.5-Bolt-E2B-Q4_K_M",
      "usage": { "input": 120, "output": 18 },
      "ms": 1450
    }
  }
}
```

- Model JSON uretmez; her gorev icin sadece secim veya icerik degeri alinir.
- `output` JSON'u uygulama kurar.
- Gecersiz cevapta gorev `retries` kadar tekrar denenir; sonra `default` varsa o kullanilir, yoksa `invalid_output` hatasi doner.
- Dusunme modu bu yolda varsayilan kapalidir (`thinking: false`).

## Stream chat (yeni format)

Chat arayuzu ayni `calls` ucuna `config.stream: true` ile istek atar; cevap SSE olarak akar (`start`, `text`, `tool`, `done`, `error`). Konusma gecmisi `contexts` icinde `role` ile tasinir; `system` baglamlari `instructions` olarak modele verilir.

```json
{
  "head": {
    "version": "v1",
    "threadId": "thread-id",
    "regenerate": false
  },
  "body": {
    "config": {
      "provider": "auto",
      "model": "auto",
      "session": "thread-id",
      "stream": true
    },
    "contexts": [
      { "type": "text", "role": "system", "text": "You are Sakai." },
      { "type": "text", "role": "user", "text": "Merhaba" },
      { "type": "text", "role": "assistant", "text": "Merhaba! Nasil yardimci olabilirim?" },
      { "type": "text", "role": "user", "text": "Kisaca kendini tanit." }
    ],
    "tasks": {
      "answer": { "kind": "text", "instruction": "Reply to the user's last message." }
    }
  }
}
```

- `head.threadId`: oturum kaydi icin (opsiyonel).
- `head.regenerate`: son cevabi yeniden uretir (opsiyonel).
- `config.thinking`: `false` ise dusunme kapatilir; bos birakilirsa model varsayilani kullanilir.
- `config.tools: false` uygulama araclarini kapatir; bos birakilirsa gateway araclari sunulur.
- Eski `version + messages` govdesi de geriye uyumluluk icin kabul edilmeye devam eder.
