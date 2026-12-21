# @sakai/nodes — JSON tanimli LLM dugumleri

Modeli sohbet olarak degil, **input JSON → islem → output JSON** calisan tek bir dugum gibi kullanir. Her dugum hafizasizdir; gecmisi, arayuzu veya baska dugumleri gormez. Zinciri kod (akis tanimi) yonetir.

## Hizli kullanim

```bash
# tek dugum
bun run dugum nodes/niyet.json '{"metin":"test klasöründeki notlar.txt dosyasını aç"}'

# iki dugumlu akis (ozet -> baslik)
bun run dugum nodes/akis-ornek.json '{"metin":"Uzun bir metin..."}'

# arac kullanan dugum (files_list)
bun run dugum nodes/dosya-listele.json '{"path":""}'

# girdi dosyadan da verilebilir
bun run dugum nodes/niyet.json girdi.json
```

CLI ciktisi JSON'dur: `{ node|flow, output, meta }`. Hata olursa `{ ok:false, code, message }` yazar ve 1 ile cikar.

## Dugum tanimi (`DugumTanimi`)

```json
{
  "id": "niyet",
  "description": "kisa aciklama",
  "system": "Modelin sistem talimati",
  "prompt": "Kullanici istegi:\n{{input.metin}}",
  "input": { "type": "object", "properties": { "metin": { "type": "string" } }, "required": ["metin"] },
  "output": {
    "type": "object",
    "properties": { "uygulama": { "type": "string", "enum": ["dosyalar", "sohbet"] } },
    "required": ["uygulama"]
  },
  "thinking": false,
  "temperature": 0,
  "maxOutput": 160,
  "retries": 1,
  "tools": [],
  "maxToolRounds": 1,
  "model": "local/..."
}
```

- `thinking`: varsayilan `false`. `false` iken `chat_template_kwargs: { enable_thinking: false }` gonderilir; model dusunmeden dogrudan JSON uretir (cok daha hizli). Zor islerde `true` yapilabilir.
- `output`: zorunlu JSON semasi; modelin cevabi bu semaya gore kodda dogrulanir.
- `retries`: gecersiz JSON/sema sonrasi tekrar deneme sayisi (0–3, varsayilan 1). Tekrar denemede modelin hatali cevabi ve hata mesaji modele geri verilir.
- `tools`: yalniz bu dugumde izin verilen Sakai uygulama araclari (ornek: `["files_list"]`). Bos ise arac semasi gonderilmez.
- `maxToolRounds`: dugum icindeki arac turu siniri (0–4, varsayilan 1).
- `maxOutput`: varsayilan 512 token.

### Yer tutucular

`prompt` ve akis adimi `input` alanlarinda:

- `{{input}}`, `{{input.metin}}`, `{{input.a.b}}`
- akis adimlarinda ayrica `{{prev}}`, `{{prev.ozet}}`, `{{nodes.niyet.hedef}}`

Bir alanin tamami `{{...}}` ise deger tipi korunur (sayi/dizi/nesne); metin icindeyse string'e cevrilir.

## Akis tanimi (`AkisTanimi`)

```json
{
  "id": "ozet-ve-baslik",
  "input": { "...": "opsiyonel akis girdisi semasi" },
  "output": { "...": "opsiyonel son cikti semasi" },
  "nodes": [ { "id": "ozet", "...": "dugum alanlari" }, { "id": "baslik", "...": "dugum alanlari" } ],
  "steps": [
    { "node": "ozet", "input": { "metin": "{{input.metin}}" } },
    { "node": "baslik", "input": { "ozet": "{{prev.ozet}}" } }
  ]
}
```

Adimlar sirayla calisir; `input` bos ise ilk adim akis girdisini, sonrakiler onceki adimin ciktisini alir. Cikti: `{ flow, output, nodes, meta }`.

## Kod tarafinda kullanim

```ts
import { Sakai } from "@sakai/sdk";
import { dugumCalistir, akisCalistir } from "@sakai/nodes";

const sakai = new Sakai({ providers, models, keys, runTool }); // tools verme; dugum kendi arac listesini gonderir
const sonuc = await dugumCalistir(tanim, { metin: "..." }, { llm: sakai, tools: aracTanimlari });
// sonuc.output dogrulanmis JSON'dur
```

`akisCalistir(akisTanimi, girdi, { llm, tools })` ayni baglami kullanir.

## Notlar

- Model sunucusu tek slot (`--parallel 1`); dugum zinciri ve chat ayni motoru paylasir, istekler siraya girer.
- Dusunme kapaliyken bile uzun ciktilar yavastir; `maxOutput` ve kisa promptlarla sinirlayin.
- Dosya yazma/terminal gibi etkili araclar dugumde kullanilacaksa kullanici onayi/guvenlik kontrolu cagiran tarafta olmalidir.
- Desteklenen sema: `type`, `properties`, `required`, `additionalProperties`, `items`, `enum`, `minLength`, `maxLength`, `minimum`, `maximum`, `minItems`, `maxItems`.
