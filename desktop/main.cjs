const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");

let mainWindow;
const configPath = path.join(app.getPath("userData"), "safereturn.supabase.config");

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

  mainWindow.loadFile(path.join(__dirname, "../src/index.html"));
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

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
