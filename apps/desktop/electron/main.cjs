// sakai desktop shell (Electron)
// Marka (isim degisince SADECE burasi + apps/web/src/brand.ts)
function brandOku() {
  const adaylar = [
    path.join(process.resourcesPath || "", "brand.json"),
    path.join(__dirname, "..", "..", "..", "apps", "web", "src", "brand.json"),
  ];
  for (const f of adaylar) {
    try {
      return JSON.parse(fs.readFileSync(f, "utf8"));
    } catch {}
  }
  return { name: "sakai", slug: "sakai", appId: "com.halilsak.sakai", dbFile: "sakai.db" };
}
// Starts the local gateway and web server if they are not running,
// then shows the app in a native window.

const { app, BrowserWindow, Menu, Tray, WebContentsView, nativeImage, shell, dialog, nativeTheme, ipcMain, protocol, net: eNet, session, desktopCapturer, clipboard, screen } = require("electron");
const { execFile, spawn, spawnSync } = require("node:child_process");
const net = require("node:net");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { Readable } = require("node:stream");
const BRAND = brandOku();

const PAKET = app.isPackaged;
// Gelistirici modu: yalnizca --dev bayragi veya SAKAI_DEV=1 ile acilirsa etkin.
const GELISTIRICI = process.env.SAKAI_DEV === "1" || process.argv.includes("--dev");
const KAYNAK = PAKET ? process.resourcesPath : path.resolve(__dirname, "..", "..", "..");
const APP_DIR = PAKET ? path.dirname(process.execPath) : KAYNAK;
const WEB_URL = "http://127.0.0.1:8522";
const GATEWAY_URL = "http://127.0.0.1:8520";
const SMOKE = process.argv.includes("--smoke");

// ~/.sakai: kullanici klasorundeki veri koku (db, havuzlar, ayarlar, loglar, modeller).
// Eski kurulumlardaki uygulama klasoru icindeki .sakai ilk acilista buraya tasinir.
// SAKAI_HOME ile elle de verilebilir.
function eskiVeriyiTasi(eski, yeni) {
  if (eski === yeni) return;
  try {
    if (!fs.existsSync(eski)) return;
  } catch {
    return;
  }
  let hedefBos = !fs.existsSync(yeni);
  if (!hedefBos) {
    try {
      hedefBos = fs.readdirSync(yeni).length === 0;
    } catch {
      hedefBos = false;
    }
  }
  if (!hedefBos) return;
  try {
    if (fs.existsSync(yeni)) fs.rmdirSync(yeni);
    fs.renameSync(eski, yeni);
    return;
  } catch {
    /* farkli disk veya kilit: kopyalayarak dene */
  }
  const gecici = `${yeni}.tasiniyor-${process.pid}`;
  try {
    fs.rmSync(gecici, { recursive: true, force: true });
    fs.cpSync(eski, gecici, { recursive: true });
    if (fs.existsSync(yeni)) fs.rmSync(yeni, { recursive: true, force: true });
    fs.renameSync(gecici, yeni);
  } catch {
    try {
      fs.rmSync(gecici, { recursive: true, force: true });
    } catch {}
  }
}

function secHome() {
  if (process.env.SAKAI_HOME) return path.resolve(process.env.SAKAI_HOME);
  const yeni = path.join(os.homedir(), ".sakai");
  try {
    eskiVeriyiTasi(path.join(APP_DIR, ".sakai"), yeni);
    fs.mkdirSync(yeni, { recursive: true });
    fs.accessSync(yeni, fs.constants.W_OK);
    return yeni;
  } catch {
    return path.join(app.getPath("userData"), "sakai-home");
  }
}
const HOME = secHome();
// Dev: eski repo data/ klasoru varsa bir kez .sakai/data icine tasi (geri alinamaz islem degil, ayni diskte rename).
if (!PAKET) {
  const eskiData = path.join(KAYNAK, "data");
  const yeniData = path.join(HOME, "data");
  if (fs.existsSync(eskiData) && !fs.existsSync(yeniData)) {
    try { fs.renameSync(eskiData, yeniData); } catch {}
  }
}
const DATA = path.join(HOME, "data", "desktop");
const POOLS = path.join(HOME, "pools");
fs.mkdirSync(DATA, { recursive: true });
fs.mkdirSync(POOLS, { recursive: true });
// Varsayilan havuz dosyalarini (ve dev'de eski pools icerigini) eksikse kopyala.
try {
  const kaynakPools = PAKET ? path.join(process.resourcesPath, "pools") : path.join(KAYNAK, "pools");
  if (fs.existsSync(kaynakPools)) {
    for (const ad of fs.readdirSync(kaynakPools)) {
      if (!ad.endsWith(".json")) continue;
      const hedef = path.join(POOLS, ad);
      if (!fs.existsSync(hedef)) fs.copyFileSync(path.join(kaynakPools, ad), hedef);
    }
  }
} catch {}
const LOG_FILE = path.join(DATA, "electron.log");
const SMOKE_FILE = path.join(DATA, "smoke.txt");
const SMOKE_PNG = path.join(DATA, "smoke.png");

// The OS sandbox crashes on this Windows build. Opt back in with SAKAI_SANDBOX=1.
if (process.env.SAKAI_SANDBOX !== "1") {
  app.commandLine.appendSwitch("no-sandbox");
}
if (process.env.SAKAI_GPU === "0") {
  app.commandLine.appendSwitch("disable-gpu");
}

app.setPath("userData", DATA);
app.setPath("sessionData", path.join(DATA, "session"));
app.commandLine.appendSwitch("disk-cache-dir", path.join(DATA, "cache"));

const services = [];

// Kabuk kapaninca stdout EPIPE verir; uygulama bundan cokmemeli.
process.stdout.on("error", () => {});
process.stderr.on("error", () => {});

function log(line) {
  const text = `[${new Date().toISOString()}] ${line}`;
  if (!SMOKE) {
    try {
      console.log(text);
    } catch {
      /* kabuk kapandi */
    }
  }
  try {
    const st = fs.statSync(LOG_FILE, { throwIfNoEntry: false });
    if (st && st.size > 512 * 1024) fs.writeFileSync(LOG_FILE, "");
    fs.appendFileSync(LOG_FILE, text + "\r\n");
  } catch {}
}

function portOpen(port, timeout = 400) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port });
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(timeout);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

async function waitForPort(port, timeoutMs) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (await portOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 350));
  }
  return false;
}

function servisEnv() {
  const env = { ...process.env };
  env.SAKAI_HOME = HOME;
  env.SAKAI_DATA = path.join(HOME, "data", BRAND.dbFile);
  env.SAKAI_POOLS = POOLS;
  env.SAKAI_WORKSPACE = APP_DIR;
  if (PAKET) env.SAKAI_PUBLIC = path.join(process.resourcesPath, "web");
  return env;
}

function startService(name, args) {
  if (PAKET) {
    const exe = path.join(process.resourcesPath, "runtime", `${name}.exe`);
    log(`start ${name}: ${exe}`);
    const child = spawn(exe, [], {
      cwd: HOME,
      env: servisEnv(),
      windowsHide: true,
      stdio: "ignore",
    });
    child.on("error", (err) => log(`${name} spawn error: ${err.message}`));
    child.on("exit", (code) => log(`${name} exited: ${code}`));
    services.push({ name, pid: child.pid });
    return child;
  }

  log(`start ${name}: bun ${args.join(" ")}`);
  const child = spawn("cmd.exe", ["/d", "/s", "/c", `bun ${args.join(" ")}`], {
    cwd: KAYNAK,
    env: servisEnv(),
    windowsHide: true,
    stdio: "ignore",
  });
  child.on("error", (err) => log(`${name} spawn error: ${err.message}`));
  child.on("exit", (code) => log(`${name} exited: ${code}`));
  services.push({ name, pid: child.pid });
  return child;
}

function stopServices() {
  for (const svc of services.splice(0)) {
    if (!svc.pid) continue;
    log(`stop ${svc.name} (pid ${svc.pid})`);
    spawnSync("taskkill", ["/PID", String(svc.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
  }
}

function readBounds() {
  try {
    const file = path.join(app.getPath("userData"), "window.json");
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    if (Number.isFinite(data.width) && Number.isFinite(data.height)) return data;
  } catch {}
  return { width: 1280, height: 860 };
}

function saveBounds(win) {
  try {
    const bounds = { ...win.getNormalBounds(), maximized: win.isMaximized() };
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.writeFileSync(path.join(app.getPath("userData"), "window.json"), JSON.stringify(bounds));
  } catch {}
}

// --- prefs (data/desktop/prefs.json) ---

const PREFS_FILE = path.join(DATA, "prefs.json");
const PREFS_DEFAULT = { startAtLogin: false };

function readPrefs() {
  try {
    const data = JSON.parse(fs.readFileSync(PREFS_FILE, "utf8"));
    return { ...PREFS_DEFAULT, ...data };
  } catch {
    return { ...PREFS_DEFAULT };
  }
}

function writePrefs(next) {
  const prefs = { ...readPrefs(), ...(next || {}) };
  try {
    fs.writeFileSync(PREFS_FILE, JSON.stringify(prefs, null, 2));
  } catch (err) {
    log(`prefs write error: ${err.message}`);
  }
  return prefs;
}

function loginArgs() {
  const args = PAKET ? [] : [path.join(__dirname, "main.cjs")];
  if (process.env.SAKAI_SANDBOX !== "1") args.push("--no-sandbox");
  return args;
}

function applyLogin(prefs) {
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(prefs.startAtLogin),
      path: process.execPath,
      args: loginArgs(),
    });
    log(`login item: ${prefs.startAtLogin ? "on" : "off"}`);
  } catch (err) {
    log(`login item error: ${err.message}`);
  }
}

function tipOf(f) {
  const e = path.extname(f).toLowerCase();
  return e === ".html" ? "text/html; charset=utf-8"
    : e === ".js" || e === ".mjs" ? "text/javascript; charset=utf-8"
    : e === ".css" ? "text/css; charset=utf-8"
    : e === ".svg" ? "image/svg+xml"
    : e === ".png" ? "image/png"
    : e === ".ico" ? "image/x-icon"
    : e === ".json" || e === ".map" ? "application/json"
    : e === ".woff2" ? "font/woff2"
    : e === ".woff" ? "font/woff"
    : e === ".ttf" ? "font/ttf"
    : e === ".wasm" ? "application/wasm"
    : e === ".txt" ? "text/plain; charset=utf-8"
    : "application/octet-stream";
}

function isLocal(url) {
  try {
    const u = new URL(url);
    return u.protocol === "app:" || ((u.hostname === "127.0.0.1" || u.hostname === "localhost") && (u.port === "8522" || u.port === "8520"));
  } catch {
    return false;
  }
}

function smokeDone(code, text) {
  try {
    fs.writeFileSync(SMOKE_FILE, text + "\r\n");
  } catch {}
  log(`smoke: ${text}`);
  app.exit(code);
}

function httpVar(url) {
  return new Promise((resolve) => {
    let bitti = false;
    const bitir = (v) => {
      if (!bitti) {
        bitti = true;
        resolve(v);
      }
    };
    try {
      const mod = require("node:http");
      const req = mod.get(url, { timeout: 900 }, (res) => {
        let govde = "";
        res.setEncoding("utf8");
        res.on("data", (t) => {
          govde += t;
        });
        res.on("end", () => {
          try {
            const j = JSON.parse(govde);
            bitir(res.statusCode === 200 && Boolean(j) && j.ok === true);
          } catch {
            bitir(false);
          }
        });
      });
      req.on("timeout", () => {
        req.destroy();
        bitir(false);
      });
      req.on("error", () => bitir(false));
    } catch {
      bitir(false);
    }
  });
}

async function gatewayBekle(timeoutMs) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (await httpVar(`${GATEWAY_URL}/health`)) return true;
    await new Promise((r) => setTimeout(r, 350));
  }
  return false;
}

async function boot() {
  const gwAcik = await httpVar(`${GATEWAY_URL}/health`);
  if (!gwAcik) {
    if (await portOpen(8520)) {
      const mesaj = "8520 portu baska bir uygulama tarafindan kullaniliyor.";
      log(mesaj);
      if (SMOKE) return smokeDone(1, `FAIL ${mesaj}`);
      dialog.showErrorBox(BRAND.name, mesaj);
      return;
    }
    startService("gateway", ["run", "start"]);
    log("waiting for gateway 8520");
  }

  // web sunucusu yalniz gelistirmede (canli yenileme uclari icin); paketli uygulama dosyalari app:// uzerinden okur.
  if (!PAKET && !(await portOpen(8522))) startService("web", ["run", "web"]);

  const gw = gwAcik ? true : await gatewayBekle(120000);
  if (!gw) {
    log("services not ready: gateway (8520)");
    if (SMOKE) return smokeDone(1, "FAIL services not ready: gateway (8520)");
    dialog.showErrorBox(BRAND.name, "Yerel servis acilmadi: gateway (8520)");
    return;
  }

  await eklentileriYukle();
  log(`services ready, opening window (home: ${HOME})`);
  const win = createWindow();
  if (!SMOKE) createTray(win);
}

function createWindow() {
  const bounds = readBounds();
  nativeTheme.themeSource = "dark";

  const win = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#0a0a0a",
    title: BRAND.name,
    icon: path.join(__dirname, "icon.png"),
    frame: false,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  const tell = () => {
    if (!win.isDestroyed()) win.webContents.send("win:state", win.isMaximized());
  };
  win.on("maximize", tell);
  win.on("unmaximize", tell);

  if (bounds.maximized) win.maximize();

  win.once("ready-to-show", () => win.show());

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http")) shell.openExternal(url);
    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (event, url) => {
    if (isLocal(url)) return;
    event.preventDefault();
    if (url.startsWith("http")) shell.openExternal(url);
  });

  win.webContents.on("did-finish-load", () => {
    const url = win.webContents.getURL();
    log(`page loaded ${url}`);
    if (SMOKE) {
      setTimeout(async () => {
        try {
          const image = await win.webContents.capturePage();
          fs.writeFileSync(SMOKE_PNG, image.toPNG());
          const title = win.webContents.getTitle();
          smokeDone(0, `OK title="${title}" url=${url} png=${SMOKE_PNG}`);
        } catch (err) {
          smokeDone(1, `FAIL capture ${err && err.message}`);
        }
      }, 2500);
    }
  });

  win.webContents.on("did-fail-load", (_e, code, desc, url) => {
    log(`load failed ${code} ${desc} ${url}`);
  });

  winRef = win;

  win.on("close", (e) => {
    saveBounds(win);
    // Tray varsa kapatma dugmesi pencereyi yalnizca gizler.
    if (!quitting && !SMOKE && tray) {
      e.preventDefault();
      win.hide();
      log("window hidden to tray");
    }
  });
  win.on("closed", () => {
    log("window closed");
    tarayiciTemizle();
    if (winRef === win) winRef = null;
    if (!tray || SMOKE) app.quit();
  });

  win.loadURL(`app://${BRAND.slug}/`);
  return win;
}

// --- window ref (terminal/dosya IPC icin) ---

let winRef = null;
let tray = null;
let quitting = false;

function trayGoster(win) {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function windowsTaskbarDark() {
  return new Promise((resolve) => {
    try {
      execFile(
        "reg",
        ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize", "/v", "AppsUseLightTheme"],
        { windowsHide: true, encoding: "utf8", timeout: 4000 },
        (err, stdout) => {
          if (!err) {
            resolve(/AppsUseLightTheme\s+REG_DWORD\s+0x0\b/.test(String(stdout || "")));
            return;
          }
          resolve(true);
        },
      );
    } catch {
      resolve(true);
    }
  });
}

function trayImage(koyu = true) {
  // Acik gorev cubugu -> koyu ikon; koyu gorev cubugu -> beyaz ikon.
  const file = koyu ? "tray-dark.ico" : "tray-light.ico";
  const img = nativeImage.createFromPath(path.join(__dirname, "tray", file));
  if (!img.isEmpty()) return img;
  return nativeImage.createFromPath(path.join(__dirname, "tray", "tray-idle.ico"));
}

function createTray(win) {
  if (tray) return tray;
  try {
    const img = trayImage(true);
    tray = new Tray(img.isEmpty() ? path.join(__dirname, "icon.png") : img);
    tray.setToolTip(BRAND.name);
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: `${BRAND.name}'yi Aç`, click: () => trayGoster(winRef) },
        { type: "separator" },
        {
          label: "Çıkış",
          click: () => {
            quitting = true;
            app.quit();
          },
        },
      ]),
    );
    tray.on("click", () => {
      const w = winRef;
      if (!w || w.isDestroyed()) return;
      if (w.isVisible() && !w.isMinimized()) w.hide();
      else trayGoster(w);
    });
    tray.on("double-click", () => trayGoster(winRef));
    // Windows tema degisince tray ikonunu guncelle.
    let sonKoyu = true;
    let temaBekliyor = false;
    const temaGuncelle = () => {
      if (temaBekliyor) return;
      temaBekliyor = true;
      void windowsTaskbarDark().then((koyu) => {
        temaBekliyor = false;
        if (!tray || tray.isDestroyed()) return;
        if (koyu !== sonKoyu) {
          sonKoyu = koyu;
          tray.setImage(trayImage(koyu));
        }
      });
    };
    temaGuncelle();
    const temaZamanlayici = setInterval(() => {
      if (!tray || tray.isDestroyed()) return clearInterval(temaZamanlayici);
      temaGuncelle();
    }, 8000);
    log("tray ready");
  } catch (err) {
    log(`tray error: ${err && err.message}`);
    tray = null;
  }
  return tray;
}

function buildMenu() {
  const gelistiriciOgeleri = GELISTIRICI
    ? [
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
      ]
    : [];
  const template = [
    {
      label: "View",
      submenu: [
        ...gelistiriciOgeleri,
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

ipcMain.on("app:dev-mode", (event) => {
  event.returnValue = GELISTIRICI;
});

ipcMain.on("win:minimize", () => {
  BrowserWindow.getFocusedWindow()?.minimize();
});

ipcMain.on("win:toggle-max", () => {
  const win = BrowserWindow.getFocusedWindow();
  if (!win) return;
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
});

ipcMain.on("win:close", () => {
  BrowserWindow.getFocusedWindow()?.close();
});

ipcMain.handle("win:is-max", () => BrowserWindow.getFocusedWindow()?.isMaximized() ?? false);

ipcMain.handle("prefs:get", () => readPrefs());

ipcMain.handle("prefs:set", (_event, next) => {
  const prefs = writePrefs(next);
  if (next && Object.prototype.hasOwnProperty.call(next, "startAtLogin")) applyLogin(prefs);
  log(`prefs: startAtLogin=${prefs.startAtLogin}`);
  return prefs;
});

// --- terminal (ConPTY) ---

const pty = require("@homebridge/node-pty-prebuilt-multiarch");
const terminaller = new Map();

const komutVarOnbellek = new Map();
function komutVar(exe) {
  const ad = String(exe);
  if (komutVarOnbellek.has(ad)) return komutVarOnbellek.get(ad);
  const p = new Promise((resolve) => {
    try {
      execFile("where", [ad], { windowsHide: true, timeout: 4000 }, (err) => resolve(!err));
    } catch {
      resolve(false);
    }
  });
  komutVarOnbellek.set(ad, p);
  return p;
}

const GIT_BASH = [
  "C:\\Program Files\\Git\\bin\\bash.exe",
  "C:\\Program Files (x86)\\Git\\bin\\bash.exe",
].find((p) => fs.existsSync(p));

function wslVarMi() {
  return new Promise((resolve) => {
    try {
      execFile("wsl", ["-l", "-q"], { encoding: "utf8", windowsHide: true, timeout: 5000 }, (err, stdout) => {
        resolve(!err && Boolean(String(stdout ?? "").trim()));
      });
    } catch {
      resolve(false);
    }
  });
}

let shellSozu = null;
function shellListesi() {
  if (shellSozu) return shellSozu;
  shellSozu = (async () => {
    const [pwsh, powershell, wsl] = await Promise.all([komutVar("pwsh"), komutVar("powershell"), wslVarMi()]);
    const liste = [];
    if (pwsh) liste.push({ id: "pwsh", ad: "PowerShell 7" });
    if (powershell) liste.push({ id: "powershell", ad: "Windows PowerShell" });
    liste.push({ id: "cmd", ad: "Command Prompt" });
    if (GIT_BASH) liste.push({ id: "bash", ad: "Git Bash" });
    if (wsl) liste.push({ id: "wsl", ad: "WSL" });
    return liste;
  })();
  return shellSozu;
}

async function shellTanim(id) {
  const gecmis = path.join(DATA, "pshistory.txt");
  const psArgs = [
    "-NoLogo",
    "-NoProfile",
    "-NoExit",
    "-Command",
    `Set-PSReadLineOption -HistorySavePath '${gecmis.replace(/'/g, "''")}'`,
  ];

  switch (id) {
    case "powershell":
      return { exe: "powershell.exe", args: psArgs };
    case "cmd":
      return { exe: "cmd.exe", args: [] };
    case "bash":
      return GIT_BASH ? { exe: GIT_BASH, args: ["--login", "-i"] } : null;
    case "wsl":
      return (await komutVar("wsl")) ? { exe: "wsl.exe", args: [] } : null;
    case "pwsh":
      return (await komutVar("pwsh")) ? { exe: "pwsh.exe", args: psArgs } : null;
    default:
      return null;
  }
}

async function terminalBaslat(id, cols, rows, shellId, cwd) {
  if (terminaller.has(id)) return;

  const tanim = (await shellTanim(String(shellId || "pwsh"))) ?? (await shellTanim("cmd"));
  if (!tanim) {
    if (winRef && !winRef.isDestroyed()) {
      winRef.webContents.send("term:data", id, `\r\n[terminal] kabuk bulunamadi\r\n`);
    }
    return;
  }

  const baslangic = cwd && fs.existsSync(String(cwd)) && fs.statSync(String(cwd)).isDirectory() ? String(cwd) : APP_DIR;
  let proc;
  try {
    proc = pty.spawn(tanim.exe, tanim.args, {
      name: "xterm-256color",
      cols: Math.max(20, Number(cols) || 100),
      rows: Math.max(5, Number(rows) || 30),
      cwd: baslangic,
      env: { ...process.env, TERM: "xterm-256color" },
    });
  } catch (err) {
    if (winRef && !winRef.isDestroyed()) {
      winRef.webContents.send("term:data", id, `\r\n[terminal] ${err.message}\r\n`);
    }
    return;
  }

  terminaller.set(id, proc);
  proc.onData((data) => {
    if (winRef && !winRef.isDestroyed()) winRef.webContents.send("term:data", id, data);
  });
  proc.onExit(({ exitCode }) => {
    terminaller.delete(id);
    if (winRef && !winRef.isDestroyed()) winRef.webContents.send("term:exit", id, exitCode ?? 0);
  });
}

ipcMain.handle("term:shells", () => shellListesi());

// --- tarayici eklentileri (paketlenmemis Chrome eklentileri) ---

const { crxCikar, magazaIdAl } = require("./crx.cjs");
const { eklentiUyumlulastir } = require("./extensions-compat.cjs");

function eklentiKlasoruMu(dir) {
  try {
    const kok = path.resolve(HOME, "extensions") + path.sep;
    return path.resolve(dir).startsWith(kok);
  } catch {
    return false;
  }
}
const EKLENTI_DOSYA = path.join(HOME, "extensions.json");

function eklentiYollariOku() {
  try {
    const j = JSON.parse(fs.readFileSync(EKLENTI_DOSYA, "utf8"));
    return Array.isArray(j?.paths) ? j.paths.filter((x) => typeof x === "string" && x.trim()) : [];
  } catch {
    return [];
  }
}

function eklentiYollariYaz(yollar) {
  try {
    fs.writeFileSync(EKLENTI_DOSYA, JSON.stringify({ paths: [...new Set(yollar)] }, null, 2) + "\n");
  } catch {}
}

function eklentiYolaEkle(dir) {
  const yollar = eklentiYollariOku();
  if (!yollar.some((x) => path.resolve(x).toLowerCase() === path.resolve(dir).toLowerCase())) {
    yollar.push(dir);
    eklentiYollariYaz(yollar);
  }
}

function eklentiSayfalari(ext) {
  const m = ext.manifest || {};
  return {
    popup: String(m.action?.default_popup ?? m.browser_action?.default_popup ?? ""),
    optionsPage: String(m.options_ui?.page ?? m.options_page ?? ""),
  };
}

function eklentiIkonu(ext) {
  try {
    const m = ext.manifest || {};
    const aday = m.action?.default_icon ?? m.browser_action?.default_icon ?? m.icons;
    let rel = "";
    if (typeof aday === "string") rel = aday;
    else if (aday && typeof aday === "object") {
      const liste = Object.entries(aday)
        .map(([k, v]) => ({ boyut: Number(k) || 0, yol: typeof v === "string" ? v : "" }))
        .filter((x) => x.yol)
        .sort((a, b) => a.boyut - b.boyut);
      const uygun = liste.find((x) => x.boyut >= 32) ?? liste[liste.length - 1];
      rel = uygun?.yol ?? "";
    }
    if (!rel) return "";
    const kok = path.resolve(ext.path);
    const tam = path.resolve(kok, rel);
    if (!tam.startsWith(kok + path.sep)) return "";
    const veri = fs.readFileSync(tam);
    if (veri.length > 512 * 1024) return "";
    const uz = path.extname(tam).toLowerCase();
    const mime =
      uz === ".svg" ? "image/svg+xml" : uz === ".jpg" || uz === ".jpeg" ? "image/jpeg" : uz === ".gif" ? "image/gif" : uz === ".webp" ? "image/webp" : "image/png";
    return `data:${mime};base64,${veri.toString("base64")}`;
  } catch {
    return "";
  }
}

function eklentiListesi() {
  try {
    return session.defaultSession.extensions.getAllExtensions().map((e) => ({
      id: e.id,
      name: e.name || e.id,
      version: e.version || "",
      description: typeof e.manifest?.description === "string" ? e.manifest.description : "",
      path: e.path,
      icon: eklentiIkonu(e),
      ...eklentiSayfalari(e),
    }));
  } catch {
    return [];
  }
}

function eklentiDegistiYayinla() {
  if (winRef && !winRef.isDestroyed()) {
    winRef.webContents.send("extensions:changed", eklentiListesi());
  }
}

let eklentiPopup = null;
function eklentiPopupAc(id, x, y, browserId) {
  try {
    const ext = session.defaultSession.extensions.getExtension(String(id));
    if (!ext) return { ok: false, error: "Eklenti bulunamadı" };
    const { popup, optionsPage } = eklentiSayfalari(ext);
    const sayfa = popup || optionsPage;
    if (!sayfa) return { ok: false, error: "Bu eklentinin açılır penceresi yok" };
    try {
      if (eklentiPopup && !eklentiPopup.isDestroyed()) eklentiPopup.close();
    } catch {}
    const genislik = 380;
    const yukseklik = 560;
    const ana = winRef && !winRef.isDestroyed() ? winRef.getBounds() : { x: 100, y: 100, width: 1200, height: 800 };
    const sol = Math.max(ana.x + 8, Math.min(Math.round(ana.x + (Number(x) || 120) - 24), ana.x + ana.width - genislik - 8));
    const ust = Math.max(ana.y + 8, Math.min(Math.round(ana.y + (Number(y) || 60) + 6), ana.y + ana.height - yukseklik - 8));
    let sayfaUrl = "";
    let sayfaBaslik = "";
    try {
      const bt = browserId ? tarayicilar.get(String(browserId)) : null;
      const bwc = bt?.view?.webContents;
      if (bwc && !bwc.isDestroyed()) {
        sayfaUrl = bwc.getURL();
        sayfaBaslik = bwc.getTitle();
      }
    } catch {}
    const pop = new BrowserWindow({
      width: genislik,
      height: yukseklik,
      x: sol,
      y: ust,
      parent: winRef || undefined,
      frame: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      show: false,
      backgroundColor: "#202124",
      webPreferences: {
        preload: path.join(__dirname, "ext-popup-preload.cjs"),
        contextIsolation: false,
        nodeIntegration: false,
        sandbox: false,
        spellcheck: true,
        additionalArguments: [
          `--sakai-tab-url=${encodeURIComponent(sayfaUrl)}`,
          `--sakai-tab-title=${encodeURIComponent(sayfaBaslik)}`,
        ],
      },
    });
    pop.once("ready-to-show", () => pop.show());
    pop.on("blur", () => {
      if (!pop.isDestroyed()) pop.close();
    });
    pop.webContents.on("before-input-event", (_e, input) => {
      if (input.key === "Escape") pop.close();
    });
    pop.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
      return { action: "deny" };
    });
    pop.webContents.on("did-fail-load", (_e, kod, aciklama, url) =>
      log(`eklenti popup hata: ${kod} ${aciklama} ${url}`),
    );
    eklentiPopup = pop;
    pop.on("closed", () => {
      if (eklentiPopup === pop) eklentiPopup = null;
    });
    const adres = `${ext.url.replace(/\/+$/, "")}/${String(sayfa).replace(/^\/+/, "")}`;
    void pop.loadURL(adres).catch((e) => log(`eklenti popup yuklenemedi: ${e && e.message ? e.message : e}`));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
}

async function eklentileriYukle() {
  const yollar = eklentiYollariOku();
  for (const dir of yollar) {
    try {
      if (!fs.existsSync(path.join(dir, "manifest.json"))) continue;
      if (eklentiKlasoruMu(dir)) eklentiUyumlulastir(dir);
      const varOlan = session.defaultSession.extensions
        .getAllExtensions()
        .find((e) => path.resolve(e.path).toLowerCase() === path.resolve(dir).toLowerCase());
      if (varOlan) continue;
      await session.defaultSession.extensions.loadExtension(dir, { allowFileAccess: true });
      log(`eklenti yuklendi: ${path.basename(dir)}`);
    } catch (e) {
      log(`eklenti yuklenemedi (${dir}): ${e && e.message ? e.message : String(e)}`);
    }
  }
}

ipcMain.handle("extensions:list", () => eklentiListesi());

ipcMain.handle("extensions:add", async () => {
  try {
    const secim = await dialog.showOpenDialog(winRef, {
      title: "Eklenti klasörü seç",
      properties: ["openDirectory"],
    });
    if (secim.canceled || !secim.filePaths[0]) {
      return { ok: false, canceled: true, items: eklentiListesi() };
    }
    let dir = secim.filePaths[0];
    if (!fs.existsSync(path.join(dir, "manifest.json"))) {
      return { ok: false, error: "manifest.json bulunamadı", items: eklentiListesi() };
    }
    if (!eklentiKlasoruMu(dir)) {
      const ad = path.basename(dir).replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 40) || "eklenti";
      const hedef = path.join(HOME, "extensions", `local-${ad}-${Date.now().toString(36)}`);
      await fs.promises.mkdir(path.dirname(hedef), { recursive: true });
      await fs.promises.cp(dir, hedef, { recursive: true });
      dir = hedef;
    }
    eklentiUyumlulastir(dir);
    const varOlan = session.defaultSession.extensions
      .getAllExtensions()
      .find((e) => path.resolve(e.path).toLowerCase() === path.resolve(dir).toLowerCase());
    if (!varOlan) {
      await session.defaultSession.extensions.loadExtension(dir, { allowFileAccess: true });
    }
    eklentiYolaEkle(dir);
    eklentiDegistiYayinla();
    return { ok: true, items: eklentiListesi() };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e), items: eklentiListesi() };
  }
});

ipcMain.handle("extensions:install-store", async (_e, girdi) => {
  try {
    const id = magazaIdAl(girdi);
    if (!id) {
      return {
        ok: false,
        error: "Geçerli bir Chrome Web Store bağlantısı veya 32 karakterlik eklenti kimliği gir",
        items: eklentiListesi(),
      };
    }
    const chrome = String(process.versions.chrome ?? "146");
    const url =
      "https://clients2.google.com/service/update2/crx?response=redirect" +
      `&prodversion=${encodeURIComponent(chrome)}&acceptformat=crx2,crx3` +
      `&x=${encodeURIComponent(`id=${id}&uc`)}`;
    const cevap = await fetch(url, {
      redirect: "follow",
      headers: {
        "user-agent": `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chrome} Safari/537.36`,
      },
      signal: AbortSignal.timeout(90000),
    });
    if (!cevap.ok) {
      return { ok: false, error: `Chrome Web Store HTTP ${cevap.status}`, items: eklentiListesi() };
    }
    const buf = Buffer.from(await cevap.arrayBuffer());
    const dir = path.join(HOME, "extensions", id);
    await fs.promises.rm(dir, { recursive: true, force: true });
    try {
      crxCikar(buf, dir);
    } catch (e) {
      await fs.promises.rm(dir, { recursive: true, force: true });
      return { ok: false, error: e && e.message ? e.message : String(e), items: eklentiListesi() };
    }
    if (!fs.existsSync(path.join(dir, "manifest.json"))) {
      await fs.promises.rm(dir, { recursive: true, force: true });
      return { ok: false, error: "manifest.json bulunamadı", items: eklentiListesi() };
    }
    eklentiUyumlulastir(dir);
    for (const e of session.defaultSession.extensions.getAllExtensions()) {
      if (e.id === id || path.resolve(e.path).toLowerCase() === path.resolve(dir).toLowerCase()) {
        try {
          session.defaultSession.extensions.removeExtension(e.id);
        } catch {}
      }
    }
    await session.defaultSession.extensions.loadExtension(dir, { allowFileAccess: true });
    eklentiYolaEkle(dir);
    log(`eklenti magazadan kuruldu: ${id}`);
    eklentiDegistiYayinla();
    return { ok: true, items: eklentiListesi() };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e), items: eklentiListesi() };
  }
});

ipcMain.handle("extensions:remove", (_e, id) => {
  try {
    const ext = session.defaultSession.extensions.getExtension(String(id));
    const yol = ext?.path ?? "";
    session.defaultSession.extensions.removeExtension(String(id));
    if (yol) {
      const kalan = eklentiYollariOku().filter(
        (x) => path.resolve(x).toLowerCase() !== path.resolve(yol).toLowerCase(),
      );
      eklentiYollariYaz(kalan);
    }
  } catch {}
  eklentiDegistiYayinla();
  return eklentiListesi();
});

ipcMain.handle("extensions:open-popup", (_e, id, x, y, browserId) => eklentiPopupAc(id, x, y, browserId));

// --- capture (ekran kaydi + canli yayin, ffmpeg sidecar) ---

const { cihazlariAyristir, argumanlariKur } = require("./capture.cjs");
const KAYIT_DIR = path.join(HOME, "recordings");
let captureProc = null;
let captureState = { active: false, mode: null, startedAt: 0, file: "", error: "" };
let captureDurduruluyor = false;
let captureLog = [];

function ffmpegYolu() {
  const adaylar = [
    process.env.SAKAI_FFMPEG,
    PAKET ? path.join(process.resourcesPath, "runtime", "ffmpeg.exe") : path.join(KAYNAK, "build", "runtime", "ffmpeg.exe"),
  ].filter(Boolean);
  for (const aday of adaylar) {
    try {
      if (fs.existsSync(aday)) return aday;
    } catch {}
  }
  return "ffmpeg";
}

function captureDurum() {
  return { ...captureState, dir: KAYIT_DIR };
}

function captureYayinla() {
  if (winRef && !winRef.isDestroyed()) winRef.webContents.send("capture:state", captureDurum());
}

function captureCihazlari() {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let bitti = false;
    let proc;
    const bitir = (hata) => {
      if (bitti) return;
      bitti = true;
      if (zaman) clearTimeout(zaman);
      if (hata && !stdout && !stderr) {
        resolve({ cameras: [], mics: [], error: hata });
        return;
      }
      resolve(cihazlariAyristir(`${stdout}\n${stderr}`));
    };
    const zaman = setTimeout(() => {
      try {
        proc.kill();
      } catch {}
      bitir();
    }, 12000);
    try {
      proc = spawn(ffmpegYolu(), ["-hide_banner", "-list_devices", "true", "-f", "dshow", "-i", "dummy"], {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (e) {
      bitir(e && e.message ? e.message : String(e));
      return;
    }
    proc.stdout.on("data", (d) => {
      stdout += String(d);
    });
    proc.stderr.on("data", (d) => {
      stderr += String(d);
    });
    proc.on("error", (e) => bitir(e && e.message ? e.message : String(e)));
    proc.on("close", () => bitir());
  });
}

async function captureEkranlar() {
  try {
    const kaynaklar = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: { width: 640, height: 360 },
    });
    return kaynaklar.map((s) => ({ id: s.id, name: s.name, thumbnail: s.thumbnail.toDataURL() }));
  } catch {
    return [];
  }
}

function captureBaslat(cfg) {
  if (captureProc) return { ok: false, error: "Zaten aktif bir kayıt/yayın var" };
  try {
    fs.mkdirSync(KAYIT_DIR, { recursive: true });
  } catch {}
  let plan;
  try {
    plan = argumanlariKur(cfg || {}, KAYIT_DIR);
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
  captureDurduruluyor = false;
  captureLog = [];
  let proc;
  try {
    proc = spawn(ffmpegYolu(), plan.args, { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] });
  } catch (e) {
    captureState = { active: false, mode: null, startedAt: 0, file: "", error: e && e.message ? e.message : String(e) };
    captureYayinla();
    return { ok: false, error: captureState.error };
  }
  captureProc = proc;
  captureState = { active: true, mode: plan.mode, startedAt: Date.now(), file: plan.file, error: "" };
  captureYayinla();
  proc.stderr.on("data", (d) => {
    for (const satir of String(d).split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) captureLog.push(satir);
    if (captureLog.length > 40) captureLog.splice(0, captureLog.length - 40);
  });
  const bitir = (hata) => {
    if (captureProc !== proc) return;
    captureProc = null;
    const mesaj = hata ?? "";
    captureState = { active: false, mode: captureState.mode, startedAt: captureState.startedAt, file: captureState.file, error: mesaj };
    captureYayinla();
  };
  proc.on("error", (e) => bitir(e && e.message ? e.message : "ffmpeg başlatılamadı"));
  proc.on("exit", (code) => {
    let hata = captureDurduruluyor || code === 0 ? "" : captureLog.slice(-3).join(" | ") || `ffmpeg exit ${code}`;
    if (hata && plan.mode === "stream" && /Error opening output|I\/O error|End of file/i.test(captureLog.join("\n"))) {
      hata =
        "Yayın sunucusu bağlantıyı kabul etmedi: yayın anahtarı geçersiz, sıfırlanmış veya başka bir cihazda kullanımda olabilir. Kick/Twitch panelinden güncel anahtarı kopyalayıp ağ bağlantınızla birlikte tekrar deneyin.";
    }
    bitir(hata);
  });
  return { ok: true, file: plan.file };
}

function captureDurdur() {
  const proc = captureProc;
  if (!proc) return Promise.resolve({ ok: true });
  captureDurduruluyor = true;
  return new Promise((resolve) => {
    let bitti = false;
    let zaman;
    const bitir = () => {
      if (bitti) return;
      bitti = true;
      clearTimeout(zaman);
      resolve({ ok: true });
    };
    proc.once("exit", bitir);
    proc.once("error", bitir);
    zaman = setTimeout(() => {
      try {
        proc.kill();
      } catch {}
      bitir();
    }, 4000);
    try {
      proc.stdin.write("q");
    } catch {}
  });
}

ipcMain.handle("capture:devices", () => captureCihazlari());
ipcMain.handle("capture:screens", () => captureEkranlar());
ipcMain.handle("capture:start", (_e, cfg) => captureBaslat(cfg));
ipcMain.handle("capture:stop", () => captureDurdur());
ipcMain.handle("capture:state", () => captureDurum());
ipcMain.handle("capture:open-folder", async () => {
  try {
    fs.mkdirSync(KAYIT_DIR, { recursive: true });
  } catch {}
  await shell.openPath(KAYIT_DIR);
  return true;
});

// --- api anahtari (gateway her zaman anahtar ister) ---

// --- gateway koprusu: renderer dogrudan HTTP yapmaz, istek buradan 8520'ye gider ---

async function gwAnahtar() {
  try {
    const kk = process.env.SAKAI_POOLS || POOLS;
    return JSON.parse(await fs.promises.readFile(path.join(kk, "api-key.json"), "utf8")).anahtar || "";
  } catch { return ""; }
}

async function gwIcJeton() {
  try {
    const kk = process.env.SAKAI_POOLS || POOLS;
    return JSON.parse(await fs.promises.readFile(path.join(kk, "internal-token.json"), "utf8")).jeton || "";
  } catch { return ""; }
}

ipcMain.handle("gw:istek", async (event, istek) => {
  const anahtar = await gwAnahtar();
  const hedef = new URL(`${GATEWAY_URL}${istek.yol}`);
  const basliklar = { ...(istek.headers || {}) };
  if (anahtar) basliklar.authorization = `Bearer ${anahtar}`;
  const ic = await gwIcJeton();
  if (ic) basliklar["x-sakai-internal"] = ic;
  if (istek.body) basliklar["content-length"] = Buffer.byteLength(istek.body);
  const mod = require("node:http");
  return await new Promise((resolve) => {
    const req = mod.request(hedef, { method: istek.method || "GET", headers: basliklar }, (res) => {
      const akis = String(res.headers["content-type"] || "").includes("text/event-stream");
      if (akis) {
        const id = istek.akisId || "";
        res.on("data", (b) => { if (id) event.sender.send("gw:parca", id, b.toString("utf8")); });
        res.on("end", () => { if (id) event.sender.send("gw:bitti", id); resolve({ durum: res.statusCode || 0, metin: "", akisId: id }); });
        res.on("error", () => { if (id) event.sender.send("gw:bitti", id); resolve({ durum: 0, metin: "", akisId: id }); });
        return;
      }
      let govde = "";
      res.setEncoding("utf8");
      res.on("data", (t) => { govde += t; });
      res.on("end", () => resolve({ durum: res.statusCode || 0, metin: govde }));
      res.on("error", () => resolve({ durum: 0, metin: "" }));
    });
    req.on("error", () => resolve({ durum: 0, metin: "" }));
    if (istek.body) req.write(istek.body);
    req.end();
  });
});

ipcMain.handle("api:key", async () => {
  try {
    const kok = process.env.SAKAI_POOLS || POOLS;
    return JSON.parse(await fs.promises.readFile(path.join(kok, "api-key.json"), "utf8")).anahtar || "";
  } catch { return ""; }
});

// --- gomulu tarayici (WebContentsView) ---
// Ayri <webview> etiketi yerine Electron'un onerilen WebContentsView yapisi; her tarayici sekmesi icin bir view.

const tarayicilar = new Map();

// --- tarayici sag tik menusu: ayri kucuk pencere (native Menu WebContentsView'i beyazlatmasin) ---
let tarayiciMenuWin = null;
let tarayiciMenuBaglam = null;
let tarayiciMenuVeri = { items: [], colors: {} };
let sonTemaRenkleri = { panel: "#141414", text: "#f9f9f9", muted: "#a3a3a3", border: "#383838", hover: "#1f1f1f" };

async function tarayiciTemaRenkleri() {
  try {
    if (!winRef || winRef.isDestroyed()) return sonTemaRenkleri;
    const r = await winRef.webContents.executeJavaScript(`(() => {
      const s = getComputedStyle(document.documentElement);
      const g = (n, d) => s.getPropertyValue(n).trim() || d;
      return { panel: g("--panel", "#141414"), text: g("--text", "#f9f9f9"), muted: g("--muted", "#a3a3a3"), border: g("--line", "#383838"), hover: g("--panel-2", "#1f1f1f") };
    })()`);
    if (r && typeof r === "object") sonTemaRenkleri = r;
  } catch {}
  return sonTemaRenkleri;
}

function tarayiciMenuKapat() {
  const w = tarayiciMenuWin;
  tarayiciMenuWin = null;
  tarayiciMenuBaglam = null;
  if (w && !w.isDestroyed()) {
    try {
      w.close();
    } catch {}
  }
}

function tarayiciMenuOgeleri(wc, p) {
  const o = [];
  if (p.linkURL) {
    o.push({ id: "link-yeni", label: "Bağlantıyı yeni sekmede aç" });
    o.push({ id: "link-kopya", label: "Bağlantı adresini kopyala" });
    o.push({ separator: true });
  }
  if (p.mediaType === "image" && p.srcURL && /^https?:/i.test(p.srcURL)) {
    o.push({ id: "resim-yeni", label: "Resmi yeni sekmede aç" });
    o.push({ id: "resim-kopya", label: "Resim adresini kopyala" });
    o.push({ separator: true });
  }
  if (p.isEditable) {
    o.push({ id: "kes", label: "Kes", enabled: Boolean(p.editFlags?.canCut) });
    o.push({ id: "kopyala", label: "Kopyala", enabled: Boolean(p.editFlags?.canCopy) });
    o.push({ id: "yapistir", label: "Yapıştır", enabled: Boolean(p.editFlags?.canPaste) });
    o.push({ id: "tumunu-sec", label: "Tümünü seç", enabled: Boolean(p.editFlags?.canSelectAll) });
    o.push({ separator: true });
  } else if (p.selectionText) {
    o.push({ id: "secim-kopya", label: "Kopyala" });
    o.push({ separator: true });
  }
  o.push({ id: "geri", label: "Geri", enabled: wc.navigationHistory.canGoBack() });
  o.push({ id: "ileri", label: "İleri", enabled: wc.navigationHistory.canGoForward() });
  o.push({ id: "yenile", label: "Yenile" });
  o.push({ separator: true });
  o.push({ id: "adres-kopya", label: "Sayfa adresini kopyala" });
  return o;
}

async function tarayiciMenuAc(anahtar, wc, p) {
  try {
    tarayiciMenuKapat();
    const items = tarayiciMenuOgeleri(wc, p);
    const colors = await tarayiciTemaRenkleri();
    const genislik = 220;
    const yukseklik = 10 + items.reduce((a, it) => a + (it.separator ? 9 : 26), 0);
    const cur = screen.getCursorScreenPoint();
    const wa = screen.getDisplayNearestPoint(cur).workArea;
    const sol = Math.max(wa.x + 4, Math.min(cur.x, wa.x + wa.width - genislik - 4));
    const ust = Math.max(wa.y + 4, Math.min(cur.y, wa.y + wa.height - yukseklik - 4));
    tarayiciMenuVeri = { items, colors };
    tarayiciMenuBaglam = { anahtar, wc, p };
    const mw = new BrowserWindow({
      width: genislik,
      height: yukseklik,
      x: sol,
      y: ust,
      parent: winRef && !winRef.isDestroyed() ? winRef : undefined,
      frame: false,
      transparent: true,
      show: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: true,
      backgroundColor: "#00000000",
      webPreferences: {
        preload: path.join(__dirname, "browser-menu-preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });
    tarayiciMenuWin = mw;
    mw.once("ready-to-show", () => {
      if (!mw.isDestroyed()) mw.show();
    });
    mw.on("blur", () => tarayiciMenuKapat());
    mw.on("closed", () => {
      if (tarayiciMenuWin === mw) {
        tarayiciMenuWin = null;
        tarayiciMenuBaglam = null;
      }
    });
    void mw.loadFile(path.join(__dirname, "browser-menu.html")).catch(() => tarayiciMenuKapat());
  } catch (err) {
    log(`baglam menusu hata: ${err && err.message ? err.message : err}`);
  }
}

function tarayiciMenuSec(id) {
  const b = tarayiciMenuBaglam;
  tarayiciMenuKapat();
  if (!b) return;
  const { anahtar, wc, p } = b;
  try {
    if (wc.isDestroyed()) return;
    switch (id) {
      case "link-yeni":
        if (p.linkURL) tarayiciYayin(anahtar, { tip: "yeni-sekme", url: p.linkURL });
        break;
      case "link-kopya":
        if (p.linkURL) clipboard.writeText(p.linkURL);
        break;
      case "resim-yeni":
        if (p.srcURL) tarayiciYayin(anahtar, { tip: "yeni-sekme", url: p.srcURL });
        break;
      case "resim-kopya":
        if (p.srcURL) clipboard.writeText(p.srcURL);
        break;
      case "kes":
        wc.cut();
        break;
      case "kopyala":
        wc.copy();
        break;
      case "yapistir":
        wc.paste();
        break;
      case "tumunu-sec":
        wc.selectAll();
        break;
      case "secim-kopya":
        if (p.selectionText) clipboard.writeText(p.selectionText);
        break;
      case "geri":
        wc.navigationHistory.goBack();
        break;
      case "ileri":
        wc.navigationHistory.goForward();
        break;
      case "yenile":
        wc.reload();
        break;
      case "adres-kopya":
        clipboard.writeText(wc.getURL() || p.pageURL || "");
        break;
    }
  } catch (err) {
    log(`baglam menusu eylem hatasi: ${err && err.message ? err.message : err}`);
  }
}

ipcMain.on("browser-menu:state", (event) => {
  event.returnValue = tarayiciMenuVeri;
});
ipcMain.on("browser-menu:sec", (_e, id) => tarayiciMenuSec(String(id)));
ipcMain.on("browser-menu:kapat", () => tarayiciMenuKapat());

function tarayiciYayin(id, veri) {
  if (winRef && !winRef.isDestroyed()) winRef.webContents.send("browser:olay", { id: String(id), ...veri });
}

function tarayiciAl(id, url) {
  const anahtar = String(id);
  let t = tarayicilar.get(anahtar);
  if (t) return t;
  const view = new WebContentsView({
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });
  const wc = view.webContents;
  // Bazi siteler Electron UA'sina takiliyor; standart Chrome UA gonder.
  const chromeSurum = String(process.versions.chrome ?? "140").split(".")[0];
  wc.setUserAgent(
    `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeSurum}.0.0.0 Safari/537.36`,
  );
  const durum = () => ({
    canGoBack: wc.navigationHistory.canGoBack(),
    canGoForward: wc.navigationHistory.canGoForward(),
  });
  wc.setWindowOpenHandler(({ url: u }) => {
    if (/^https?:\/\//i.test(u)) tarayiciYayin(anahtar, { tip: "yeni-sekme", url: u });
    return { action: "deny" };
  });
  wc.on("will-navigate", (e, u) => {
    if (!/^https?:\/\//i.test(u)) e.preventDefault();
  });
  wc.on("context-menu", (_e, p) => {
    void tarayiciMenuAc(anahtar, wc, p);
  });
  wc.on("did-start-loading", () => tarayiciYayin(anahtar, { tip: "yukleniyor", yukleniyor: true }));
  wc.on("did-stop-loading", () => tarayiciYayin(anahtar, { tip: "yukleniyor", yukleniyor: false, ...durum() }));
  wc.on("did-navigate", (_e, u) => tarayiciYayin(anahtar, { tip: "gitti", url: u, ad: wc.getTitle(), ...durum() }));
  wc.on("did-navigate-in-page", (_e, u) =>
    tarayiciYayin(anahtar, { tip: "gitti", url: u, ad: wc.getTitle(), ...durum() }),
  );
  wc.on("page-title-updated", (_e, ad) => tarayiciYayin(anahtar, { tip: "baslik", url: wc.getURL(), ad, ...durum() }));
  wc.on("found-in-page", (_e, sonuc) =>
    tarayiciYayin(anahtar, { tip: "bulundu", aktif: sonuc.activeMatchOrdinal, toplam: sonuc.matches }),
  );
  wc.on("focus", () => tarayiciYayin(anahtar, { tip: "odak" }));
  view.setBackgroundColor("#ffffff");
  view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
  t = { view, bagli: false };
  tarayicilar.set(anahtar, t);
  if (url && /^https?:\/\//i.test(String(url))) void wc.loadURL(String(url)).catch(() => {});
  return t;
}

function tarayiciBagla(t) {
  if (winRef && !winRef.isDestroyed() && !t.bagli) {
    winRef.contentView.addChildView(t.view);
    t.bagli = true;
  }
}

function tarayiciAyir(t) {
  if (winRef && !winRef.isDestroyed() && t.bagli) {
    try {
      winRef.contentView.removeChildView(t.view);
    } catch {
      /* */
    }
    t.bagli = false;
  }
}

function tarayiciKaldir(id) {
  const anahtar = String(id);
  const t = tarayicilar.get(anahtar);
  if (!t) return;
  tarayiciAyir(t);
  try {
    t.view.webContents.close();
  } catch {
    /* */
  }
  tarayicilar.delete(anahtar);
}

function tarayiciTemizle() {
  for (const id of [...tarayicilar.keys()]) tarayiciKaldir(id);
}

ipcMain.handle("browser:ensure", (_e, id, url) => {
  tarayiciAl(id, url);
  return true;
});
ipcMain.handle("browser:navigate", async (_e, id, url) => {
  const u = String(url || "");
  if (!/^https?:\/\//i.test(u)) return false;
  const t = tarayiciAl(id);
  try {
    await t.view.webContents.loadURL(u);
    return true;
  } catch {
    return false;
  }
});
ipcMain.handle("browser:back", (_e, id) => {
  const t = tarayicilar.get(String(id));
  if (t && t.view.webContents.navigationHistory.canGoBack()) t.view.webContents.navigationHistory.goBack();
  return true;
});
ipcMain.handle("browser:forward", (_e, id) => {
  const t = tarayicilar.get(String(id));
  if (t && t.view.webContents.navigationHistory.canGoForward()) t.view.webContents.navigationHistory.goForward();
  return true;
});
ipcMain.handle("browser:reload", (_e, id) => {
  const t = tarayicilar.get(String(id));
  if (t) t.view.webContents.reload();
  return true;
});
ipcMain.handle("browser:stop", (_e, id) => {
  const t = tarayicilar.get(String(id));
  if (t) t.view.webContents.stop();
  return true;
});
ipcMain.handle("browser:zoom", (_e, id, n) => {
  const t = tarayicilar.get(String(id));
  if (t) t.view.webContents.setZoomFactor(Math.max(0.5, Math.min(2, Number(n) || 1)));
  return true;
});
ipcMain.handle("browser:find", (_e, id, metin, opts) => {
  const t = tarayicilar.get(String(id));
  const m = String(metin || "");
  if (!t || !m.trim()) return false;
  t.view.webContents.findInPage(m, {
    forward: opts?.forward !== false,
    findNext: opts?.findNext === true,
  });
  return true;
});
ipcMain.handle("browser:stopfind", (_e, id, action) => {
  const t = tarayicilar.get(String(id));
  if (t) t.view.webContents.stopFindInPage(action === "keepSelection" ? "keepSelection" : "clearSelection");
  return true;
});
ipcMain.handle("browser:snapshot", async (_e, id) => {
  const t = tarayicilar.get(String(id));
  if (!t || t.view.webContents.isDestroyed()) return "";
  try {
    const img = await t.view.webContents.capturePage();
    if (img.isEmpty()) return "";
    const size = img.getSize();
    const kucuk = size.width > 1600 ? img.resize({ width: 1600, quality: "good" }) : img;
    const jpeg = kucuk.toJPEG(78);
    return jpeg.length ? `data:image/jpeg;base64,${jpeg.toString("base64")}` : "";
  } catch {
    return "";
  }
});
ipcMain.handle("browser:state", (_e, id) => {
  const t = tarayicilar.get(String(id));
  if (!t) return null;
  const wc = t.view.webContents;
  return {
    url: wc.getURL(),
    ad: wc.getTitle(),
    canGoBack: wc.navigationHistory.canGoBack(),
    canGoForward: wc.navigationHistory.canGoForward(),
    yukleniyor: wc.isLoading(),
  };
});
ipcMain.handle("browser:destroy", (_e, id) => {
  tarayiciKaldir(id);
  return true;
});
ipcMain.on("browser:bounds", (_e, id, b) => {
  const t = tarayicilar.get(String(id));
  if (!t || !b) return;
  const x = Math.round(Number(b.x) || 0);
  const y = Math.round(Number(b.y) || 0);
  const width = Math.max(0, Math.round(Number(b.width) || 0));
  const height = Math.max(0, Math.round(Number(b.height) || 0));
  if (width < 2 || height < 2) {
    tarayiciAyir(t);
    return;
  }
  t.view.setBounds({ x, y, width, height });
  tarayiciBagla(t);
});
ipcMain.on("browser:visible", (_e, id, gorunur) => {
  const t = tarayicilar.get(String(id));
  if (!t) return;
  if (gorunur) tarayiciBagla(t);
  else tarayiciAyir(t);
});

// --- dosyalar ---

let dosyaKok = null;

function kokIcinde(rel) {
  if (!dosyaKok) throw new Error("klasor secilmedi");
  const kok = path.resolve(dosyaKok);
  const tam = path.resolve(kok, String(rel || ""));
  if (tam !== kok && !tam.startsWith(kok + path.sep)) throw new Error("yol klasor disinda");
  return tam;
}

ipcMain.handle("files:choose", async () => {
  const sonuc = await dialog.showOpenDialog(winRef, { properties: ["openDirectory"] });
  if (sonuc.canceled || !sonuc.filePaths[0]) return null;
  dosyaKok = sonuc.filePaths[0];
  return dosyaKok;
});

ipcMain.handle("files:setRoot", async (_event, p) => {
  const tam = path.resolve(String(p || ""));
  const st = await fs.promises.stat(tam).catch(() => null);
  if (!st || !st.isDirectory()) throw new Error("klasor yok");
  dosyaKok = tam;
  return tam;
});

ipcMain.handle("files:list", async (_event, rel) => {
  const tam = kokIcinde(rel);
  const taban = String(rel || "").replace(/\\/g, "/");
  const kayitlar = await fs.promises.readdir(tam, { withFileTypes: true });
  return kayitlar
    .filter((d) => d.name !== "node_modules" && d.name !== ".git")
    .map((d) => ({
      ad: d.name,
      yol: taban ? `${taban}/${d.name}` : d.name,
      klasor: d.isDirectory(),
    }))
    .sort((a, b) => Number(b.klasor) - Number(a.klasor) || a.ad.localeCompare(b.ad));
});

ipcMain.handle("files:read", async (_event, rel) => {
  const tam = kokIcinde(rel);
  const st = await fs.promises.stat(tam);
  if (st.size > 2_000_000) throw new Error("dosya 2 MB'tan buyuk");
  const buf = await fs.promises.readFile(tam);
  if (buf.includes(0)) throw new Error("ikili dosya");
  return buf.toString("utf8");
});

ipcMain.handle("files:write", async (_event, rel, icerik) => {
  const tam = kokIcinde(rel);
  await fs.promises.writeFile(tam, String(icerik ?? ""), "utf8");
  return true;
});

ipcMain.handle("files:new", async (_event, rel) => {
  const tam = kokIcinde(rel);
  const varMi = await fs.promises.stat(tam).catch(() => null);
  if (varMi) throw new Error("dosya zaten var");
  await fs.promises.mkdir(path.dirname(tam), { recursive: true });
  await fs.promises.writeFile(tam, "", "utf8");
  return true;
});

ipcMain.handle("files:mkdir", async (_event, rel) => {
  const tam = kokIcinde(rel);
  const varMi = await fs.promises.stat(tam).catch(() => null);
  if (varMi) throw new Error("klasor zaten var");
  await fs.promises.mkdir(tam, { recursive: true });
  return true;
});

ipcMain.handle("files:rename", async (_event, rel, yeniAd) => {
  const tam = kokIcinde(rel);
  const ad = String(yeniAd ?? "").trim();
  if (!ad || ad === "." || ad === ".." || /[\\/:*?"<>|]/.test(ad)) throw new Error("gecersiz ad");
  const kok = path.resolve(dosyaKok);
  const hedef = path.join(path.dirname(tam), ad);
  if (hedef !== kok && !hedef.startsWith(kok + path.sep)) throw new Error("yol klasor disinda");
  const varMi = await fs.promises.stat(hedef).catch(() => null);
  if (varMi) throw new Error("hedef zaten var");
  await fs.promises.rename(tam, hedef);
  return path.relative(kok, hedef).replace(/\\/g, "/");
});

ipcMain.handle("files:delete", async (_event, rel) => {
  const tam = kokIcinde(rel);
  const kok = path.resolve(dosyaKok);
  if (tam === kok) throw new Error("kok klasor silinemez");
  const varMi = await fs.promises.stat(tam).catch(() => null);
  if (!varMi) throw new Error("dosya yok");
  await fs.promises.rm(tam, { recursive: true, force: true });
  return true;
});

function medyaTipi(dosya) {
  const e = path.extname(dosya).toLowerCase();
  const m = {
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
    ".webp": "image/webp", ".bmp": "image/bmp", ".svg": "image/svg+xml", ".avif": "image/avif",
    ".ico": "image/x-icon",
    ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".m4v": "video/mp4",
    ".ogv": "video/ogg", ".mkv": "video/x-matroska",
    ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".flac": "audio/flac",
    ".m4a": "audio/mp4", ".aac": "audio/aac", ".opus": "audio/ogg",
    ".pdf": "application/pdf",
  };
  return m[e] ?? "application/octet-stream";
}

// --- grafik dosyalari (Studio): diyalogla ac / kaydet ---
ipcMain.handle("graphic:open", async () => {
  try {
    const sonuc = await dialog.showOpenDialog(winRef, {
      properties: ["openFile"],
      filters: [
        { name: "Grafik", extensions: ["svg", "json"] },
        { name: "Tum dosyalar", extensions: ["*"] },
      ],
    });
    if (sonuc.canceled || !sonuc.filePaths[0]) return null;
    const tam = sonuc.filePaths[0];
    const st = await fs.promises.stat(tam);
    if (st.size > 5_000_000) throw new Error("dosya 5 MB'tan buyuk");
    return { path: tam, ad: path.basename(tam), icerik: await fs.promises.readFile(tam, "utf8") };
  } catch (e) {
    return { hata: e && e.message ? e.message : "acilamadi" };
  }
});

ipcMain.handle("graphic:save", async (_e, yol, icerik, onAd) => {
  try {
    let hedef = typeof yol === "string" && yol.trim() ? yol : "";
    if (hedef && !path.isAbsolute(hedef)) hedef = path.resolve(dosyaKok || APP_DIR, hedef);
    if (!hedef) {
      const sonuc = await dialog.showSaveDialog(winRef, {
        defaultPath: path.join(APP_DIR, onAd || "tasarim.svg"),
        filters: [{ name: "SVG", extensions: ["svg"] }],
      });
      if (sonuc.canceled || !sonuc.filePath) return null;
      hedef = sonuc.filePath;
    }
    await fs.promises.mkdir(path.dirname(hedef), { recursive: true });
    await fs.promises.writeFile(hedef, String(icerik ?? ""), "utf8");
    return { path: hedef, ad: path.basename(hedef) };
  } catch (e) {
    return { hata: e && e.message ? e.message : "kaydedilemedi" };
  }
});

ipcMain.on("term:create", (_event, id, cols, rows, shell, cwd) => {
  void terminalBaslat(String(id), cols, rows, shell, cwd).catch((err) => {
    if (winRef && !winRef.isDestroyed()) {
      winRef.webContents.send("term:data", id, `\r\n[terminal] ${err && err.message ? err.message : err}\r\n`);
    }
  });
});

ipcMain.on("term:input", (_event, id, data) => {
  const proc = terminaller.get(String(id));
  if (proc) proc.write(String(data));
});

ipcMain.on("term:resize", (_event, id, cols, rows) => {
  const proc = terminaller.get(String(id));
  if (!proc) return;
  try {
    proc.resize(Math.max(20, Number(cols) || 100), Math.max(5, Number(rows) || 30));
  } catch {
    /* kapanmis olabilir */
  }
});

ipcMain.on("term:kill", (_event, id) => {
  const anahtar = String(id);
  const proc = terminaller.get(anahtar);
  terminaller.delete(anahtar);
  if (proc) {
    try {
      proc.kill();
    } catch {
      /* zaten kapali */
    }
  }
});

function terminalleriKapat() {
  for (const proc of terminaller.values()) {
    try {
      proc.kill();
    } catch {
      /* zaten kapali */
    }
  }
  terminaller.clear();
}

app.on("before-quit", terminalleriKapat);
app.on("before-quit", tarayiciTemizle);
app.on("before-quit", () => {
  if (!captureProc) return;
  captureDurduruluyor = true;
  try {
    captureProc.stdin.write("q");
  } catch {}
});

const gotLock = app.requestSingleInstanceLock();if (!gotLock) {
  log("another instance is running, quitting");
  app.quit();
} else {
  app.on("second-instance", () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return;
    if (win.isMinimized()) win.restore();
    if (!win.isVisible()) win.show();
    win.focus();
  });

  app.setAppUserModelId(BRAND.appId);

  if (SMOKE) {
    setTimeout(() => smokeDone(1, "FAIL timeout"), 120000);
  }

  protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  { scheme: "sakai-file", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

app.whenReady().then(() => {
    // Tarayici sekmesi dahil tum pencereler icin izinler: varsayilan reddet, yalniz guvenli olanlara izin ver.
    // Capture onizlemesi (kamera) icin yalniz ana uygulama penceresine medya izni verilir.
    const IZINLI = new Set(["clipboard-sanitized-write", "fullscreen", "pointerLock"]);
    const izinVar = (wc, permission) =>
      IZINLI.has(permission) || (permission === "media" && Boolean(winRef) && wc === winRef.webContents);
    session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
      callback(izinVar(wc, permission));
    });
    session.defaultSession.setPermissionCheckHandler((wc, permission) => izinVar(wc, permission));
    // sakai-file://local/<rel> : calisma alani icindeki medya dosyalari (onizleme; Range destekli)
    protocol.handle("sakai-file", async (req) => {
      try {
        const u = new URL(req.url);
        const rel = decodeURIComponent(u.pathname.replace(/^\/+/, ""));
        const tam = kokIcinde(rel);
        const st = await fs.promises.stat(tam);
        if (!st.isFile()) return new Response("not found", { status: 404 });
        const tip = medyaTipi(tam);
        const aralik = req.headers.get("range");
        if (aralik) {
          const m = /^bytes=(\d*)-(\d*)$/.exec(aralik);
          if (m) {
            const bas = m[1] ? Number(m[1]) : 0;
            const son = m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
            if (bas <= son && bas < st.size) {
              const akis = fs.createReadStream(tam, { start: bas, end: son });
              return new Response(Readable.toWeb(akis), {
                status: 206,
                headers: {
                  "content-type": tip,
                  "content-length": String(son - bas + 1),
                  "content-range": `bytes ${bas}-${son}/${st.size}`,
                  "accept-ranges": "bytes",
                },
              });
            }
          }
        }
        return new Response(Readable.toWeb(fs.createReadStream(tam)), {
          status: 200,
          headers: { "content-type": tip, "content-length": String(st.size), "accept-ranges": "bytes" },
        });
      } catch {
        return new Response("forbidden", { status: 403 });
      }
    });

    // app://sakai : uygulama protokolu. dev: 8522 web sunucusuna proxy (/__dev, /__build), paket: public/ dosyasi
    protocol.handle("app", async (req) => {
      const u = new URL(req.url);
      const yol = u.pathname === "/" ? "/index.html" : u.pathname;
      // dev ozel uclari (/__dev, /__build) web sunucusuna gider; geri kalan her sey dosyadan sunulur
      if (!PAKET && (yol === "/__dev" || yol === "/__build" || yol === "/__ver")) {
        try {
          return await eNet.fetch(`${WEB_URL}${yol}${u.search}`, {
            method: req.method,
            headers: { "content-type": req.headers.get("content-type") || "application/json" },
            body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.text(),
          });
        } catch {
          return new Response(JSON.stringify({ ok: false, dev: false }), {
            status: 502,
            headers: { "content-type": "application/json" },
          });
        }
      }
      if (yol === "/__dev" || yol === "/__build" || yol === "/__ver") {
        return new Response(JSON.stringify({ dev: false }), {
          status: 200,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }
      const dosyaKok = PAKET ? path.join(process.resourcesPath, "web") : path.join(KAYNAK, "apps", "web", "public");
      let cozulenYol = "";
      try {
        cozulenYol = decodeURIComponent(yol);
      } catch {
        return new Response("bad request", { status: 400 });
      }
      const tam = path.normalize(path.join(dosyaKok, cozulenYol));
      const kokN = path.normalize(dosyaKok);
      const win = process.platform === "win32";
      const tamK = win ? tam.toLowerCase() : tam;
      const kokK = win ? kokN.toLowerCase() : kokN;
      if (tamK !== kokK && !tamK.startsWith(kokK + path.sep)) return new Response("forbidden", { status: 403 });
      try {
        const st = await fs.promises.stat(tam);
        if (!st.isFile()) return new Response("not found", { status: 404 });
        return new Response(Readable.toWeb(fs.createReadStream(tam)), {
          headers: {
            "content-type": tipOf(tam),
            "content-length": String(st.size),
            ...(PAKET ? {} : { "cache-control": "no-store" }),
          },
        });
      } catch {
        return new Response("not found", { status: 404 });
      }
    });
    buildMenu();
    applyLogin(readPrefs());
    boot().catch((err) => {
      log(`boot error: ${err && err.stack ? err.stack : err}`);
      if (SMOKE) smokeDone(1, `FAIL ${err && err.message}`);
      else dialog.showErrorBox(BRAND.name, String(err && err.message));
    });
  });

  app.on("window-all-closed", () => {
    if (!tray || SMOKE) app.quit();
  });
  app.on("before-quit", () => {
    quitting = true;
    stopServices();
  });
  process.on("exit", stopServices);
}