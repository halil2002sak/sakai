// preload.cjs - window controls for the custom title bar.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sakaiWin", {
  minimize: () => ipcRenderer.send("win:minimize"),
  toggleMax: () => ipcRenderer.send("win:toggle-max"),
  close: () => ipcRenderer.send("win:close"),
  isMax: () => ipcRenderer.invoke("win:is-max"),
  tray: (state) => ipcRenderer.send("win:tray", state),
  onNewChat: (cb) => {
    const handler = () => cb();
    ipcRenderer.on("tray:new-chat", handler);
    return () => ipcRenderer.removeListener("tray:new-chat", handler);
  },
  onState: (cb) => {
    const handler = (_event, value) => cb(value);
    ipcRenderer.on("win:state", handler);
    return () => ipcRenderer.removeListener("win:state", handler);
  },
});
