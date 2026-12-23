// tabs/DocsTab.tsx - dokumantasyon: kullanici rehberi + gelistirici/API dokumani.
import { useMemo, useRef, useState, type ReactNode } from "react";
import { BookOpenIcon, CodeIcon, ExternalLinkIcon, SearchIcon } from "monocolor/react";
import type { Dil } from "../i18n";
import { Bolum, Kart, Sayfa } from "../layout";
import { gelistiriciModu } from "../win";

function Kod({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-lg border border-border bg-bg-2 p-3 font-mono text-[11px] leading-relaxed text-muted">
      {children}
    </pre>
  );
}

type Dokuman = { id: string; baslik: string; icerik: ReactNode };

export function DocsTab(props: { dil: Dil; aktif?: boolean }) {
  const tr = props.dil === "tr";
  const devMode = gelistiriciModu();
  const [arama, setArama] = useState("");
  const [secili, setSecili] = useState("overview");
  const kapRef = useRef<HTMLDivElement | null>(null);

  const kullanici: Dokuman[] = useMemo(
    () =>
      tr
        ? [
            {
              id: "overview",
              baslik: "Genel bakış",
              icerik: (
                <>
                  <p>
                    Sakai tek pencereli, sekmeli bir çalışma tezgahıdır. Her workbench sekmesi kendi panelerini
                    barındırır; her pane tek bir uygulama açar: AI Chat, Dosyalar, Editör, Terminal, Tarayıcı,
                    Dokümanlar, Studio, Capture, Önizleme, Oturumlar, Modeller, API, Profil, Kayıtlar ve Ayarlar.
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li>
                      Üstteki <b>+</b> yeni bir workbench açar; sekmeleri sürükleyip sırala, orta tık veya sağ tık ile
                      kapat. Logo ya da <code>Ctrl K</code> komut paletini açar.
                    </li>
                    <li>
                      Sol raydaki <b>çalışma alanları</b> kendi sekmelerine sahiptir; sürükleyip üst üste bırakınca
                      klasörleşir. Sağ tık ile çalışma alanı ayarları (yeniden adlandırma, klasörden çıkarma, silme)
                      açılır.
                    </li>
                    <li>
                      Boş bir workbench'te uygulama kartlarından ilk paneyi aç; en fazla 12 pane kullanılabilir. Bir
                      paneye sağ tık ile yan yana veya alt alta yeni pane ekle; pane tutamacını başka paneye sürükleyerek
                      yer değiştir.
                    </li>
                    <li>
                      Her pane tek uygulama tutar; boş panelerde uygulama kartları görünür. AI Chat isteğinin araç
                      kapsamı odaklı çalışma alanı ve workbench panelerine göre belirlenir.
                    </li>
                    <li>Tüm veriler uygulamanın yanındaki <code>~/.sakai</code> klasöründe tutulur.</li>
                    <li>Dil ve tema Ayarlar'dan değiştirilir (Türkçe / English; 12 renk ve Koyu/Açık mod).</li>
                  </ul>
                </>
              ),
            },
            {
              id: "chat",
              baslik: "AI Chat",
              icerik: (
                <>
                  <p>Yerel model ya da eklediğin dış sağlayıcı modeliyle konuş. Sohbetler SQLite'a kaydedilir.</p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li>Model seçimi üstteki seçiciden yapılır; <b>Auto</b> uygun ilk modeli seçer.</li>
                    <li>Sohbet oturum listesi sol panelde açılır (üstteki panel düğmesi).</li>
                    <li>AI araçları odaklı çalışma alanı ve workbench panelerine göre kapsamlanır.</li>
                  </ul>
                </>
              ),
            },
            {
              id: "files",
              baslik: "Dosyalar ve Editör",
              icerik: (
                <>
                  <p>Dosyalar sekmesinde çalışma klasörünü seçip ağaçta gezebilirsin.</p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li>Dosyaya tıkla: dosya çalışma alanındaki Editör panesinde açılır; Editör panesi yoksa otomatik eklenir.</li>
                    <li>Editörde açılan dosyalar pane içi sekmelerde tutulur; Önizleme ayrı bir uygulamadır.</li>
                    <li>Görsel, video ve ses dosyaları Önizleme panesinde açılır.</li>
                    <li>Dosya ve klasör oluştur, yeniden adlandır, sil.</li>
                    <li>Editörde Ctrl+S ile kaydet; kaydedilmemiş dosya kapatılırken onay istenir.</li>
                    <li>Terminal sekmesi ConPTY ile PowerShell 7, Windows PowerShell, cmd, Git Bash ve WSL destekler.</li>
                  </ul>
                </>
              ),
            },
            {
              id: "studio",
              baslik: "Studio",
              icerik: (
                <>
                  <p>Vektör tasarım tuvali: dikdörtgen, elips, çizgi, metin ve serbest çizim.</p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li>Kısayollar: V seç, R dikdörtgen, O elips, L çizgi, T metin, P kalem.</li>
                    <li>Seçili şekilde 8 boyutlandırma tutamacı ve döndürme tutamacı bulunur; Shift ile 15° adım.</li>
                    <li>Izgara ve Yapıştır düğmeleri üst araç çubuğundadır; taşımada mavi akıllı kılavuz çizgileri çıkar.</li>
                    <li>Shift+tık veya sürüklemeli seçimle çoklu seçim; birleştir, çıkar, kesişim, dışla işlemleri.</li>
                    <li>SVG ve PNG dışa aktarımı şeffaf arka planla yapılır.</li>
                    <li>Sağ panelde <b>Palet</b>: baz renkten ton üret; ton seçili şekle dolgu olur ya da hex kopyalanır.</li>
                  </ul>
                </>
              ),
            },
            {
              id: "browser",
              baslik: "Tarayıcı",
              icerik: (
                <>
                  <p>Tarayıcı sekmesi Chromium tabanlıdır. Adres çubuğunda Ctrl+L odaklanır.</p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li>
                      Araç çubuğundaki <b>Eklentiler</b> düğmesinden Chrome Web Store bağlantısı/eklenti kimliğiyle
                      veya <code>manifest.json</code> içeren bir klasörle eklenti yüklenebilir; eklentiler yeniden
                      başlatınca da açık kalır.
                    </li>
                    <li>Mağaza dışı paketli <code>.crx</code> dosyaları desteklenmez.</li>
                    <li>Güvenlik için kamera, mikrofon ve konum gibi izinler tarayıcı görünümünde reddedilir.</li>
                    <li>Bağlantılar sistem tarayıcısında açılır.</li>
                  </ul>
                </>
              ),
            },
            {
              id: "models",
              baslik: "Model Yönetimi",
              icerik: (
                <>
                  <p>Üç bölümden oluşur:</p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li><b>Modeller:</b> havuzdaki modelleri görüntüle, aktif modeli seç, listeyi yenile.</li>
                    <li><b>Bağlantılar:</b> OpenAI uyumlu (OpenAI, OpenRouter, Groq, DeepSeek, Ollama vb.), Anthropic ya da Google Gemini bağlantısı ekle; anahtar ve adres gir; Dene / Kaydet.</li>
                    <li><b>Yerel Motor:</b> llama.cpp çalışma zamanını kur, HuggingFace'ten GGUF model indir, modeli yükle/boşalt.</li>
                  </ul>
                  <p className="text-muted">
                    Anahtarlar <code>~/.sakai/pools/keys.json</code> içinde yerel olarak saklanır; arayüzde gösterilmez.
                  </p>
                </>
              ),
            },
            {
              id: "shortcuts",
              baslik: "Kısayollar",
              icerik: (
                <div className="grid gap-2 sm:grid-cols-2">
                  {[
                    ["Ctrl K", "Komut paleti"],
                    ["Ctrl T", "Yeni sohbet"],
                    ["Ctrl W", "Aktif sekmeyi kapat"],
                    ["Ctrl ,", "Ayarlar"],
                    ["Ctrl Shift S", "Oturumlar"],
                    ["Ctrl Shift E", "Kayıtlar"],
                    ["Ctrl Shift A", "API sekmesi"],
                    ["Ctrl S", "Dosyayı kaydet"],
                    ["Ctrl Z / Ctrl Y", "Studio geri al / yinele"],
                    ["Ctrl D", "Studio çoğalt"],
                    ["Delete", "Seçileni sil"],
                    ["Ctrl + tekerlek", "Studio zoom"],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2 text-[11.5px]">
                      <span className="font-mono text-muted">{k}</span>
                      <span className="text-text">{v}</span>
                    </div>
                  ))}
                </div>
              ),
            },
          ]
        : [
            {
              id: "overview",
              baslik: "Overview",
              icerik: (
                <>
                  <p>
                    Sakai is a single-window, tabbed workbench. Each workbench tab holds its own panes, and every
                    pane opens one app: AI Chat, Files, Editor, Terminal, Browser, Docs, Studio, Preview, Sessions,
                    Models, API, Profile, Logs and Settings.
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li>
                      Use the top <b>+</b> to open a new workbench; drag tabs to reorder, middle-click or right-click
                      to close. The logo or <code>Ctrl K</code> opens the command palette.
                    </li>
                    <li>
                      <b>Workspaces</b> on the left rail keep their own tabs; drag one onto another to group them into
                      a folder. Right-click a workspace for settings (rename, remove from folder, delete).
                    </li>
                    <li>
                      On an empty workbench, pick an app card to open the first pane; up to 12 panes are supported.
                      Right-click a pane to add another beside or below it, and drag a pane handle onto another pane to
                      swap them.
                    </li>
                    <li>
                      Each pane holds one app; empty panes show app cards. AI Chat tool scope follows the focused
                      workspace and workbench panes.
                    </li>
                    <li>All data lives in the <code>~/.sakai</code> folder next to the app.</li>
                    <li>Language and theme are changed in Settings (English / Türkçe; 12 colors and Dark/Light mode).</li>
                  </ul>
                </>
              ),
            },
            {
              id: "chat",
              baslik: "AI Chat",
              icerik: (
                <>
                  <p>Chat with a local model or any external provider model you added. Sessions are stored in SQLite.</p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li>Pick a model from the top selector; <b>Auto</b> picks the first suitable model.</li>
                    <li>Toggle the session drawer from the toolbar button.</li>
                    <li>AI tools are scoped to the focused workspace and workbench panes.</li>
                  </ul>
                </>
              ),
            },
            {
              id: "files",
              baslik: "Files and Editor",
              icerik: (
                <>
                  <p>Pick a workspace folder and browse it as a tree in the Files tab.</p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li>Clicking a file opens it in the Editor pane; the pane is added automatically if needed.</li>
                    <li>Opened files live in in-pane tabs in the Editor; Preview is a separate app.</li>
                    <li>Images, video and audio open in the Preview pane.</li>
                    <li>Create, rename and delete files and folders.</li>
                    <li>Save with Ctrl+S; closing a dirty editor asks for confirmation.</li>
                    <li>Terminal uses ConPTY and supports PowerShell 7, Windows PowerShell, cmd, Git Bash and WSL.</li>
                  </ul>
                </>
              ),
            },
            {
              id: "studio",
              baslik: "Studio",
              icerik: (
                <>
                  <p>Vector design canvas: rectangle, ellipse, line, text and freehand pen.</p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li>Shortcuts: V select, R rectangle, O ellipse, L line, T text, P pen.</li>
                    <li>Selection shows 8 resize handles and a rotation handle; hold Shift for 15° steps.</li>
                    <li>Grid and Snap buttons live in the toolbar; moving shows blue smart guide lines.</li>
                    <li>Shift+click or marquee selects multiple shapes; union, subtract, intersect, exclude.</li>
                    <li>SVG and PNG export are transparent.</li>
                    <li><b>Palette</b> in the right panel: generate tones from a base color; click a tone to fill the selected shape or copy its hex.</li>
                  </ul>
                </>
              ),
            },
            {
              id: "browser",
              baslik: "Browser",
              icerik: (
                <>
                  <p>The Browser tab is Chromium based. Ctrl+L focuses the address bar.</p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li>
                      Use the <b>Extensions</b> button in the toolbar to install an extension from a Chrome Web Store
                      link/ID or from an unpacked folder with <code>manifest.json</code>; extensions stay loaded after
                      restart.
                    </li>
                    <li>Packed <code>.crx</code> files outside the store are not supported.</li>
                    <li>For safety, camera, microphone and location permissions are denied in the browser view.</li>
                    <li>External links open in your system browser.</li>
                  </ul>
                </>
              ),
            },
            {
              id: "models",
              baslik: "Model Manager",
              icerik: (
                <>
                  <p>Three sections:</p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li><b>Models:</b> inspect the pool, select the active model, refresh.</li>
                    <li><b>Connections:</b> add an OpenAI-compatible (OpenAI, OpenRouter, Groq, DeepSeek, Ollama…), Anthropic or Google Gemini provider; enter URL and key; Test / Save.</li>
                    <li><b>Local Engine:</b> install the llama.cpp runtime, download GGUF models from HuggingFace, load/unload.</li>
                  </ul>
                  <p className="text-muted">
                    Keys are stored locally in <code>~/.sakai/pools/keys.json</code> and never shown in the UI.
                  </p>
                </>
              ),
            },
            {
              id: "shortcuts",
              baslik: "Shortcuts",
              icerik: (
                <div className="grid gap-2 sm:grid-cols-2">
                  {[
                    ["Ctrl K", "Command palette"],
                    ["Ctrl T", "New chat"],
                    ["Ctrl W", "Close active tab"],
                    ["Ctrl ,", "Settings"],
                    ["Ctrl Shift S", "Sessions"],
                    ["Ctrl Shift E", "Logs"],
                    ["Ctrl Shift A", "API tab"],
                    ["Ctrl S", "Save file"],
                    ["Ctrl Z / Ctrl Y", "Studio undo / redo"],
                    ["Ctrl D", "Studio duplicate"],
                    ["Delete", "Delete selection"],
                    ["Ctrl + wheel", "Studio zoom"],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2 text-[11.5px]">
                      <span className="font-mono text-muted">{k}</span>
                      <span className="text-text">{v}</span>
                    </div>
                  ))}
                </div>
              ),
            },
          ],
    [tr],
  );

  const gelistirici: Dokuman[] = useMemo(
    () =>
      tr
        ? [
            {
              id: "architecture",
              baslik: "Mimari",
              icerik: (
                <>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li><b>Electron kabuğu:</b> <code>apps/desktop/electron</code>; arayüz <code>app://sakai/</code> protokolünden servis edilir, IPC köprüsü ile gateway'e bağlanır.</li>
                    <li><b>Gateway:</b> Bun HTTP sunucusu, <code>127.0.0.1:8520</code>; oturumlar SQLite, sağlayıcılar ve akış burada.</li>
                    <li><b>Arayüz:</b> React 19 + Tailwind v4 + monocolor; <code>apps/web/build.ts</code> → <code>public/app.js</code> + <code>style.css</code>.</li>
                    <li><b>Paketler:</b> <code>packages/sdk</code>, <code>pipeline</code>, <code>registry</code>, <code>protocol</code>, <code>adapter-openai</code>, <code>adapter-anthropic</code>, <code>adapter-google</code>, <code>pools</code>, <code>connect</code>, <code>apps</code>.</li>
                  </ul>
                  <Kod>{`bun run app        # gelistirme penceresi
bun run check      # test + tip kontrolu
bun run runtime    # gateway.exe + web ciktisi
bun run dist       # NSIS kurulum dosyasi`}</Kod>
                </>
              ),
            },
            {
              id: "api",
              baslik: "Gateway API",
              icerik: (
                <>
                  <p>
                    Taban: <code>http://127.0.0.1:8520</code>. Tüm uçlar (yalnız <code>/health</code> hariç){" "}
                    <code>Authorization: Bearer &lt;api-key&gt;</code> ister. Anahtar <code>~/.sakai/pools/api-key.json</code>{" "}
                    içinde; dış kapı kapalıyken ek olarak <code>x-sakai-internal</code> jetonu gerekir.
                  </p>
                  <Kod>{`GET  /health
POST /sakai/v1/calls               # sohbet (stream: true -> SSE)
GET  /sakai/v1/models
GET  /sakai/v1/pools/:kind         # providers | models
POST /sakai/v1/models/refresh
GET  /sakai/v1/providers
POST /sakai/v1/providers           # { id, adapter, baseUrl, key? }
POST /sakai/v1/providers/:id/test
DELETE /sakai/v1/providers/:id
GET  /sakai/v1/threads
GET  /sakai/v1/engine              # yerel motor durumu
POST /sakai/v1/engine/load         # model yukle
POST /sakai/v1/engine/unload`}</Kod>
                  <p className="text-muted">Örnek çağrı gövdesi:</p>
                  <Kod>{`{
  "head": { "version": "v1" },
  "body": {
    "config": { "provider": "auto", "model": "auto", "stream": false },
    "contexts": [{ "type": "text", "role": "user", "text": "Merhaba" }],
    "tasks": { "answer": { "kind": "text", "instruction": "Reply briefly." } }
  }
}`}</Kod>
                </>
              ),
            },
            {
              id: "providers",
              baslik: "Sağlayıcılar ve modeller",
              icerik: (
                <>
                  <p>
                    Sağlayıcılar <code>~/.sakai/pools/providers.json</code>, modeller <code>~/.sakai/pools/models.json</code>{" "}
                    içinde tutulur. Bir sağlayıcı eklendiğinde adaptörüne göre model listesi taranır:
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li><b>openai:</b> <code>GET {"{baseUrl}"}/models</code> (Bearer) → <code>POST {"{baseUrl}"}/chat/completions</code>.</li>
                    <li><b>anthropic:</b> <code>GET {"{baseUrl}"}/models</code> (<code>x-api-key</code>, <code>anthropic-version</code>) → <code>POST {"{baseUrl}"}/messages</code>.</li>
                    <li><b>google:</b> <code>GET {"{baseUrl}"}/models</code> (<code>x-goog-api-key</code>) → <code>POST {"{baseUrl}"}/models/:id:generateContent</code>.</li>
                  </ul>
                  <p className="text-muted">
                    Anahtarlar <code>~/.sakai/pools/keys.json</code> içinde <code>SAKAI_KEY_&lt;ID&gt;</code> olarak saklanır;
                    gateway açılışta bunları ortam değişkenlerine yükler.
                  </p>
                </>
              ),
            },
            {
              id: "tools",
              baslik: "Uygulama araçları",
              icerik: (
                <>
                  <p>Model, uygulamaları araç çağrılarıyla yönetir (model <code>tools</code> yeteneğine sahipse):</p>
                  <Kod>{`app_open, ide_open, ide_terminal,
studio_get, studio_set, studio_add, studio_update, studio_remove, studio_clear,
files_list, files_read, files_write, files_search,
terminal_run, browser_open, browser_read,
threads_list, thread_read, thread_search,
logs_read, sakai_info`}</Kod>
                  <p className="text-muted">
                    Dosya araçları çalışma alanı köküyle sınırlıdır; <code>terminal_run</code> 20 saniye zaman aşımına sahiptir.
                  </p>
                </>
              ),
            },
            {
              id: "data",
              baslik: "Veri ve klasörler",
              icerik: (
                <>
                  <Kod>{`~/.sakai/
  data/sakai.db          # oturumlar, olaylar, profiller
  data/models/           # GGUF modelleri
  data/engine/           # llama.cpp calisma zamani
  data/desktop/          # pencere, ayarlar, loglar, oturum
  pools/providers.json
  pools/models.json
  pools/keys.json        # API anahtarlari (yerel)
  pools/workspace.json`}</Kod>
                  <p className="text-muted">
                    Veri kökü kullanıcı klasöründeki <code>~/.sakai</code> klasörüdür; <code>SAKAI_HOME</code> ile
                    değiştirilebilir. Eski kurulumlardaki <code>.sakai</code> ilk açılışta buraya taşınır.
                  </p>
                </>
              ),
            },
          ]
        : [
            {
              id: "architecture",
              baslik: "Architecture",
              icerik: (
                <>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li><b>Electron shell:</b> <code>apps/desktop/electron</code>; UI is served from <code>app://sakai/</code> and talks to the gateway over IPC.</li>
                    <li><b>Gateway:</b> Bun HTTP server on <code>127.0.0.1:8520</code>; SQLite sessions, providers and streaming.</li>
                    <li><b>UI:</b> React 19 + Tailwind v4 + monocolor; <code>apps/web/build.ts</code> → <code>public/app.js</code> + <code>style.css</code>.</li>
                    <li><b>Packages:</b> <code>packages/sdk</code>, <code>pipeline</code>, <code>registry</code>, <code>protocol</code>, <code>adapter-openai</code>, <code>adapter-anthropic</code>, <code>adapter-google</code>, <code>pools</code>, <code>connect</code>, <code>apps</code>.</li>
                  </ul>
                  <Kod>{`bun run app        # dev window
bun run check      # tests + typecheck
bun run runtime    # gateway.exe + web assets
bun run dist       # NSIS installer`}</Kod>
                </>
              ),
            },
            {
              id: "api",
              baslik: "Gateway API",
              icerik: (
                <>
                  <p>
                    Base: <code>http://127.0.0.1:8520</code>. Every endpoint except <code>/health</code> requires{" "}
                    <code>Authorization: Bearer &lt;api-key&gt;</code> (from <code>~/.sakai/pools/api-key.json</code>).
                    While the external door is closed, an additional <code>x-sakai-internal</code> token is required.
                  </p>
                  <Kod>{`GET  /health
POST /sakai/v1/calls               # chat (stream: true -> SSE)
GET  /sakai/v1/models
GET  /sakai/v1/pools/:kind         # providers | models
POST /sakai/v1/models/refresh
GET  /sakai/v1/providers
POST /sakai/v1/providers           # { id, adapter, baseUrl, key? }
POST /sakai/v1/providers/:id/test
DELETE /sakai/v1/providers/:id
GET  /sakai/v1/threads
GET  /sakai/v1/engine              # local engine status
POST /sakai/v1/engine/load         # load model
POST /sakai/v1/engine/unload`}</Kod>
                  <p className="text-muted">Example request body:</p>
                  <Kod>{`{
  "head": { "version": "v1" },
  "body": {
    "config": { "provider": "auto", "model": "auto", "stream": false },
    "contexts": [{ "type": "text", "role": "user", "text": "Hello" }],
    "tasks": { "answer": { "kind": "text", "instruction": "Reply briefly." } }
  }
}`}</Kod>
                </>
              ),
            },
            {
              id: "providers",
              baslik: "Providers and models",
              icerik: (
                <>
                  <p>
                    Providers live in <code>~/.sakai/pools/providers.json</code>, models in{" "}
                    <code>~/.sakai/pools/models.json</code>. Adding a provider scans models by adapter:
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-muted">
                    <li><b>openai:</b> <code>GET {"{baseUrl}"}/models</code> (Bearer) → <code>POST {"{baseUrl}"}/chat/completions</code>.</li>
                    <li><b>anthropic:</b> <code>GET {"{baseUrl}"}/models</code> (<code>x-api-key</code>, <code>anthropic-version</code>) → <code>POST {"{baseUrl}"}/messages</code>.</li>
                    <li><b>google:</b> <code>GET {"{baseUrl}"}/models</code> (<code>x-goog-api-key</code>) → <code>POST {"{baseUrl}"}/models/:id:generateContent</code>.</li>
                  </ul>
                  <p className="text-muted">
                    Keys are stored in <code>~/.sakai/pools/keys.json</code> as <code>SAKAI_KEY_&lt;ID&gt;</code> and loaded
                    into the gateway environment at startup.
                  </p>
                </>
              ),
            },
            {
              id: "tools",
              baslik: "App tools",
              icerik: (
                <>
                  <p>The model can control apps through tool calls (when the model has the <code>tools</code> capability):</p>
                  <Kod>{`app_open, ide_open, ide_terminal,
studio_get, studio_set, studio_add, studio_update, studio_remove, studio_clear,
files_list, files_read, files_write, files_search,
terminal_run, browser_open, browser_read,
threads_list, thread_read, thread_search,
logs_read, sakai_info`}</Kod>
                  <p className="text-muted">
                    File tools are confined to the workspace root; <code>terminal_run</code> has a 20 second timeout.
                  </p>
                </>
              ),
            },
            {
              id: "data",
              baslik: "Data and folders",
              icerik: (
                <>
                  <Kod>{`~/.sakai/
  data/sakai.db          # sessions, events, profiles
  data/models/           # GGUF models
  data/engine/           # llama.cpp runtime
  data/desktop/          # window state, prefs, logs, session
  pools/providers.json
  pools/models.json
  pools/keys.json        # API keys (local)
  pools/workspace.json`}</Kod>
                  <p className="text-muted">
                    The data root is <code>~/.sakai</code> in the user home folder; override with <code>SAKAI_HOME</code>.
                    An existing <code>.sakai</code> next to the app is migrated there on first launch.
                  </p>
                </>
              ),
            },
          ],
    [tr],
  );

  const filtre = (d: Dokuman) =>
    !arama.trim() || d.baslik.toLowerCase().includes(arama.trim().toLowerCase());
  const kGorunen = kullanici.filter(filtre);
  const gGorunen = devMode ? gelistirici.filter(filtre) : [];
  const tumu = devMode ? [...kullanici, ...gelistirici] : [...kullanici];
  const aktifDokuman = tumu.find((d) => d.id === secili) ?? kullanici[0]!;

  return (
    <Sayfa genis className="!gap-6 !pt-5">
      <div className="flex min-h-0 gap-6">
        <aside className="hidden w-[210px] shrink-0 flex-col gap-4 md:flex">
          <div className="flex h-8 items-center gap-2 rounded-lg border border-border bg-surface px-2.5">
            <SearchIcon size="xs" className="shrink-0 text-faint" />
            <input
              value={arama}
              onChange={(e) => setArama(e.target.value)}
              placeholder={tr ? "Dokümanda ara…" : "Search docs…"}
              className="min-w-0 flex-1 border-0 bg-transparent text-[11.5px] text-text outline-none placeholder:text-faint"
            />
          </div>
          <nav className="flex flex-col gap-1">
            <div className="flex items-center gap-2 px-1 text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
              <BookOpenIcon size="xs" />
              {tr ? "Kullanıcı Rehberi" : "User Guide"}
            </div>
            {kGorunen.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setSecili(d.id);
                  kapRef.current?.scrollTo({ top: 0 });
                }}
                className={`rounded-md px-2 py-1.5 text-left text-[11.5px] transition-colors ${
                  secili === d.id ? "bg-surface-2 text-text" : "text-muted hover:bg-surface-2 hover:text-text"
                }`}
              >
                {d.baslik}
              </button>
            ))}
            {devMode && (
              <>
                <div className="mt-3 flex items-center gap-2 px-1 text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                  <CodeIcon size="xs" />
                  {tr ? "Geliştirici / API" : "Developer / API"}
                </div>
                {gGorunen.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setSecili(d.id);
                      kapRef.current?.scrollTo({ top: 0 });
                    }}
                    className={`rounded-md px-2 py-1.5 text-left text-[11.5px] transition-colors ${
                      secili === d.id ? "bg-surface-2 text-text" : "text-muted hover:bg-surface-2 hover:text-text"
                    }`}
                  >
                    {d.baslik}
                  </button>
                ))}
              </>
            )}
          </nav>
        </aside>

        <div ref={kapRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-[760px] flex-col gap-6 pb-10">
            <Kart className="!p-5">
              <Bolum
                baslik={aktifDokuman.baslik}
                aciklama={devMode ? (tr ? "Sakai v1 kullanım ve geliştirici dokümantasyonu." : "Sakai v1 user and developer documentation.") : (tr ? "Sakai v1 kullanım dokümantasyonu." : "Sakai v1 user documentation.")}
              >
                <div className="flex flex-col gap-3 text-[12.5px] leading-relaxed text-text [&_code]:rounded [&_code]:bg-bg-2 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[11px] [&_code]:text-muted">
                  {aktifDokuman.icerik}
                </div>
              </Bolum>
            </Kart>
            <div className="flex flex-wrap gap-2 md:hidden">
              {tumu.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSecili(d.id)}
                  className={`rounded-md border border-border px-2 py-1 text-[11px] ${
                    secili === d.id ? "bg-surface-2 text-text" : "text-muted"
                  }`}
                >
                  {d.baslik}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Sayfa>
  );
}
