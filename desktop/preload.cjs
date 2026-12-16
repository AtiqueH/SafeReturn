
const { contextBridge, ipcRenderer } = require("electron");

let authCallbackHandler = null;
let pendingAuthURL = null;

ipcRenderer.on("auth:callback", (_event, url) => {
  if (authCallbackHandler) {
    authCallbackHandler(url);
  } else {
    pendingAuthURL = url;
  }
});

contextBridge.exposeInMainWorld("safeReturn", {
  getConfig: () => ipcRenderer.invoke("config:get"),

  saveConfig: (config) =>
    ipcRenderer.invoke("config:save", config),

  onAuthCallback: (callback) => {
    if (typeof callback !== "function") return () => {};

    authCallbackHandler = callback;

    if (pendingAuthURL) {
      const url = pendingAuthURL;
      pendingAuthURL = null;
      callback(url);
    }

    return () => {
      if (authCallbackHandler === callback) {
        authCallbackHandler = null;
      }
    };
  }
});
