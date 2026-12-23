// preload.cjs - window controls for the custom title bar.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sakaiWin", {
  minimize: () => ipcRenderer.send("win:minimize"),
  toggleMax: () => ipcRenderer.send("win:toggle-max"),
  close: () => ipcRenderer.send("win:close"),
  isMax: () => ipcRenderer.invoke("win:is-max"),
  devMode: Boolean(ipcRenderer.sendSync("app:dev-mode")),
  prefs: {
    get: () => ipcRenderer.invoke("prefs:get"),
    set: (next) => ipcRenderer.invoke("prefs:set", next),
  },
  api: {
    key: () => ipcRenderer.invoke("api:key"),
  },
  gateway: (istek) => ipcRenderer.invoke("gw:istek", istek),
  gwAkis: (id, onParca, onBitti) => {
    const p = (_e, xid, txt) => { if (xid === id) onParca(txt); };
    const b = (_e, xid) => { if (xid === id) { bitir(); onBitti(); } };
    const bitir = () => {
      ipcRenderer.removeListener("gw:parca", p);
      ipcRenderer.removeListener("gw:bitti", b);
    };
    ipcRenderer.on("gw:parca", p);
    ipcRenderer.on("gw:bitti", b);
    return bitir;
  },
  extensions: {
    list: () => ipcRenderer.invoke("extensions:list"),
    add: () => ipcRenderer.invoke("extensions:add"),
    installStore: (girdi) => ipcRenderer.invoke("extensions:install-store", girdi),
    remove: (id) => ipcRenderer.invoke("extensions:remove", id),
    openPopup: (id, x, y, browserId) => ipcRenderer.invoke("extensions:open-popup", id, x, y, browserId),
    onChanged: (cb) => {
      const h = (_e, items) => cb(items);
      ipcRenderer.on("extensions:changed", h);
      return () => ipcRenderer.removeListener("extensions:changed", h);
    },
  },
  capture: {
    devices: () => ipcRenderer.invoke("capture:devices"),
    screens: () => ipcRenderer.invoke("capture:screens"),
    start: (cfg) => ipcRenderer.invoke("capture:start", cfg),
    stop: () => ipcRenderer.invoke("capture:stop"),
    state: () => ipcRenderer.invoke("capture:state"),
    openFolder: () => ipcRenderer.invoke("capture:open-folder"),
    onState: (cb) => {
      const h = (_e, v) => cb(v);
      ipcRenderer.on("capture:state", h);
      return () => ipcRenderer.removeListener("capture:state", h);
    },
  },
  term: {
    shells: () => ipcRenderer.invoke("term:shells"),
    create: (id, cols, rows, shell, cwd) => ipcRenderer.send("term:create", id, cols, rows, shell, cwd),
    input: (id, data) => ipcRenderer.send("term:input", id, data),
    resize: (id, cols, rows) => ipcRenderer.send("term:resize", id, cols, rows),
    kill: (id) => ipcRenderer.send("term:kill", id),
    onData: (cb) => {
      const handler = (_event, id, data) => cb(id, data);
      ipcRenderer.on("term:data", handler);
      return () => ipcRenderer.removeListener("term:data", handler);
    },
    onExit: (cb) => {
      const handler = (_event, id, code) => cb(id, code);
      ipcRenderer.on("term:exit", handler);
      return () => ipcRenderer.removeListener("term:exit", handler);
    },
  },
  graphic: {
    open: () => ipcRenderer.invoke("graphic:open"),
    save: (yol, icerik, onAd) => ipcRenderer.invoke("graphic:save", yol, icerik, onAd),
  },
  browser: {
    ensure: (id, url) => ipcRenderer.invoke("browser:ensure", id, url),
    navigate: (id, url) => ipcRenderer.invoke("browser:navigate", id, url),
    back: (id) => ipcRenderer.invoke("browser:back", id),
    forward: (id) => ipcRenderer.invoke("browser:forward", id),
    reload: (id) => ipcRenderer.invoke("browser:reload", id),
    stop: (id) => ipcRenderer.invoke("browser:stop", id),
    zoom: (id, n) => ipcRenderer.invoke("browser:zoom", id, n),
    find: (id, metin, opts) => ipcRenderer.invoke("browser:find", id, metin, opts),
    stopFind: (id, action) => ipcRenderer.invoke("browser:stopfind", id, action),
    state: (id) => ipcRenderer.invoke("browser:state", id),
    snapshot: (id) => ipcRenderer.invoke("browser:snapshot", id),
    bounds: (id, b) => ipcRenderer.send("browser:bounds", id, b),
    visible: (id, v) => ipcRenderer.send("browser:visible", id, v),
    destroy: (id) => ipcRenderer.invoke("browser:destroy", id),
    onEvent: (cb) => {
      const h = (_e, v) => cb(v);
      ipcRenderer.on("browser:olay", h);
      return () => ipcRenderer.removeListener("browser:olay", h);
    },
  },
  files: {
    choose: () => ipcRenderer.invoke("files:choose"),
    setRoot: (p) => ipcRenderer.invoke("files:setRoot", p),
    list: (rel) => ipcRenderer.invoke("files:list", rel),
    read: (rel) => ipcRenderer.invoke("files:read", rel),
    write: (rel, icerik) => ipcRenderer.invoke("files:write", rel, icerik),
    yeni: (rel) => ipcRenderer.invoke("files:new", rel),
    mkdir: (rel) => ipcRenderer.invoke("files:mkdir", rel),
    rename: (rel, yeniAd) => ipcRenderer.invoke("files:rename", rel, yeniAd),
    delete: (rel) => ipcRenderer.invoke("files:delete", rel),
  },
  onState: (cb) => {
    const handler = (_event, value) => cb(value);
    ipcRenderer.on("win:state", handler);
    return () => ipcRenderer.removeListener("win:state", handler);
  },
});
