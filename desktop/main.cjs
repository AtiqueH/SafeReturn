
const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");

const PROTOCOL = "safereturn";

// Ensure only one application instance runs.
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {

  let mainWindow;
  let pendingAuthUrl = null;

  const configPath = path.join(
    app.getPath("userData"),
    "safereturn.supabase.config"
  );

  function readConfig() {
    try {
      if (fs.existsSync(configPath)) {
        return JSON.parse(fs.readFileSync(configPath, "utf8"));
      }
    } catch (error) {
      console.error("Config read error:", error);
    }

    return {};
  }

  function isValidAuthURL(rawURL) {
    try {
      const url = new URL(rawURL);

      return (
        url.protocol === `${PROTOCOL}:` &&
        url.hostname === "auth" &&
        url.pathname === "/callback"
      );
    } catch {
      return false;
    }
  }

  function deliverAuthURL(rawURL) {
    if (!isValidAuthURL(rawURL)) return;

    pendingAuthUrl = rawURL;

    if (
      mainWindow &&
      !mainWindow.isDestroyed() &&
      !mainWindow.webContents.isLoading()
    ) {
      mainWindow.webContents.send(
        "auth:callback",
        pendingAuthUrl
      );

      pendingAuthUrl = null;
    }
  }

  function flushPendingAuthURL() {
    if (
      !pendingAuthUrl ||
      !mainWindow ||
      mainWindow.isDestroyed()
    ) {
      return;
    }

    mainWindow.webContents.send(
      "auth:callback",
      pendingAuthUrl
    );

    pendingAuthUrl = null;
  }

  function createWindow() {
    mainWindow = new BrowserWindow({
      width: 1250,
      height: 800,
      minWidth: 900,
      minHeight: 600,
      title: "SafeReturn",

      webPreferences: {
        preload: path.join(__dirname, "preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });

    mainWindow.webContents.once(
      "did-finish-load",
      flushPendingAuthURL
    );

    mainWindow.loadFile(
      path.join(__dirname, "../src/index.html")
    );

    mainWindow.on("closed", () => {
      mainWindow = null;
    });
  }

  ipcMain.handle("config:get", () => readConfig());

  ipcMain.handle("config:save", (_event, config) => {
    if (
      !config ||
      typeof config.url !== "string" ||
      typeof config.key !== "string" ||
      !config.url.startsWith("https://") ||
      !config.key.trim()
    ) {
      throw new Error("Invalid Supabase configuration.");
    }

    fs.writeFileSync(
      configPath,
      JSON.stringify({
        url: config.url.trim(),
        key: config.key.trim()
      }, null, 2),
      "utf8"
    );

    return { success: true };
  });

  // macOS custom protocol callback.
  app.on("open-url", (event, url) => {
    event.preventDefault();
    deliverAuthURL(url);
  });

  // Windows: receive a deep link from another launch attempt.
  app.on("second-instance", (_event, commandLine) => {
    const authURL = commandLine.find((arg) =>
      arg.startsWith(`${PROTOCOL}://`)
    );

    if (authURL) {
      deliverAuthURL(authURL);
    }

    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }

      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    // Register the custom protocol.
    if (app.isPackaged) {
      app.setAsDefaultProtocolClient(PROTOCOL);
    } else {
      app.setAsDefaultProtocolClient(
        PROTOCOL,
        process.execPath,
        [path.resolve(process.argv[1] || ".")]
      );
    }

    // Handle a deep link received during startup.
    const initialURL = process.argv.find((arg) =>
      arg.startsWith(`${PROTOCOL}://`)
    );

    if (initialURL) {
      deliverAuthURL(initialURL);
    }

    createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });

}
