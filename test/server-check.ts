export {};
// test/server-check.ts - sunucu uctan uca (sahte saglayici)
const T = "http://127.0.0.1:8521";

const saglik = await fetch(`${T}/health`).then((r) => r.json());
console.log("1) saglik:", JSON.stringify(saglik));

const modeller = await fetch(`${T}/sakai/v1/models`).then((r) => r.json());
console.log("2) modeller:", JSON.stringify((modeller as never as { data: unknown[] }).data));

const havuz = await fetch(`${T}/sakai/v1/pools/models`).then((r) => r.json());
console.log("3) model havuzu:", (havuz as never as { count: number }).count);

const cevap = await fetch(`${T}/sakai/v1/calls`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    version: "v1",
    messages: [{ role: "user", content: [{ type: "text", text: "selam" }] }],
  }),
}).then((r) => r.json());
console.log("4) auto cevap:", JSON.stringify(cevap));

const akis = await fetch(`${T}/sakai/v1/calls`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    version: "v1",
    stream: true,
    messages: [{ role: "user", content: [{ type: "text", text: "selam" }] }],
  }),
});
const metin = await akis.text();
const satirlar = metin.split("\n").filter((s) => s.startsWith("data:"));
let birlesik = "";
for (const s of satirlar) {
  const j = JSON.parse(s.slice(5).trim());
  if (j.type === "text") birlesik += j.text;
}
console.log("5) akis satiri:", satirlar.length, "| metin:", birlesik);

const tam = await fetch(`${T}/sakai/v1/calls`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    version: "v1",
    target: "mock/mock-fast",
    messages: [{ role: "user", content: [{ type: "text", text: "selam" }] }],
  }),
}).then((r) => r.json());
console.log("6) tam hedef:", JSON.stringify(tam));
