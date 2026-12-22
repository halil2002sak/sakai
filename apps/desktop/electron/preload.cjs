// preload.cjs - window controls for the custom title bar.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sakaiWin", {
  minimize: () => ipcRenderer.send("win:minimize"),
  toggleMax: () => ipcRenderer.send("win:toggle-max"),
  close: () => ipcRenderer.send("win:close"),
  isMax: () => ipcRenderer.invoke("win:is-max"),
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
