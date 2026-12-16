const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("safeReturn", {
  getConfig: () => ipcRenderer.invoke("config:get"),
  saveConfig: (config) => ipcRenderer.invoke("config:save", config)
});
