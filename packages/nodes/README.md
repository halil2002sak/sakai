# @sakai/nodes — JSON tanimli LLM dugumleri

Modeli sohbet olarak degil, **input JSON → deger doldurma → output JSON** calisan bir dugum gibi kullanir. JSON'un tamamini model uretmez: **semayi/JSON'u uygulama kurar, model sadece her alanin degerini/icerigini yazar.** Her dugum hafizasizdir; gecmisi, arayuzu veya baska dugumleri gormez. Zinciri kod yonetir.

## Hizli kullanim

```bash
# tek dugum (niyet: uygulama, islem, hedef alanlarini doldurur)
bun run dugum nodes/niyet.json '{"metin":"test klasöründeki notlar.txt dosyasını aç"}'

# iki dugumlu akis (ozet -> baslik)
bun run dugum nodes/akis-ornek.json '{"metin":"Uzun bir metin..."}'

# arac kullanan dugum (files_list -> dosyalar dizisi)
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
  "system": "Modelin sistem talimati (paylasilan baglam)",
  "prompt": "Kullanici istegi:\n{{input.metin}}",
  "input": { "type": "object", "properties": { "metin": { "type": "string" } }, "required": ["metin"] },
  "output": {
    "type": "object",
    "properties": {
      "uygulama": { "type": "string", "enum": ["dosyalar", "sohbet"] },
      "hedef": { "type": "string" }
    },
    "required": ["uygulama", "hedef"]
  },
  "values": {
    "uygulama": "Kullanicinin istegi hangi uygulamaya ait? dosyalar veya sohbet yaz.",
    "hedef": "Istegin hedefini kisa yaz."
  },
  "thinking": false,
  "temperature": 0,
  "maxOutput": 80,
  "retries": 1,
  "tools": [],
  "maxToolRounds": 1,
  "model": "local/..."
}
```

- `output`: uygulamanin kuracagi JSON ciktisinin semasi. Cikti kodda olusturulup bu semaya gore dogrulanir.
- `values`: `JSON anahtari -> modelin dolduracagi deger talimati`. Her alan icin model ayri cagrilir; model sadece degeri/icerigi yazar (JSON, anahtar, tirnak, aciklama istemez). Ic ice alanlar nokta yoluyla yazilir: `"adres.sehir"`.
- `thinking`: varsayilan `false`; `chat_template_kwargs: { enable_thinking: false }` gonderilir. Dusunmeden dogrudan deger uretir (cok daha hizli). Zor alanlarda `true` yapilabilir.
- `retries`: gecersiz deger sonrasi tekrar deneme sayisi (0–3, varsayilan 1). Tekrar denemede modelin hatali cevabi ve hata mesaji modele geri verilir.
- `tools`: yalniz bu dugumde izin verilen Sakai uygulama araclari (ornek: `["files_list"]`). Bos ise arac semasi gonderilmez.
- `maxToolRounds`: dugum icindeki arac turu siniri (0–4, varsayilan 1).
- `maxOutput`: alan basina token siniri (varsayilan 512).

Desteklenen alan tipleri: `string`, `string (enum)`, `number`, `integer`, `boolean`, `array` (string/number/boolean ogeleri). `array` icin modelden her satira bir deger yazmasi istenir; uygulama satirlari diziye cevirir. `number`/`integer` sayiya, `boolean` (`true/false`, `evet/hayır`) mantiksal degere cevrilir; enum degerleri buyuk/kucuk harf duyarsiz eslestirilir.

### Yer tutucular

`prompt` ve `values` talimatlarinda:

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
// sonuc.output: uygulamanin kurdugu, semaya gore dogrulanmis JSON
```

`akisCalistir(akisTanimi, girdi, { llm, tools })` ayni baglami kullanir.

## Notlar

- Alan basina bir model cagrisi yapilir; cok alanli dugumlerde toplam sure artar. Tek alanli dugumler en hizli secenektir.
- Model sunucusu tek slot (`--parallel 1`); dugum zinciri ve chat ayni motoru paylasir, istekler siraya girer.
- Dusunme kapaliyken bile uzun ciktilar yavastir; `maxOutput` ve kisa promptlarla sinirlayin.
- Dosya yazma/terminal gibi etkili araclar dugumde kullanilacaksa kullanici onayi/guvenlik kontrolu cagiran tarafta olmalidir.
- Desteklenen sema: `type`, `properties`, `required`, `additionalProperties`, `items`, `enum`, `minLength`, `maxLength`, `minimum`, `maximum`, `minItems`, `maxItems`.
