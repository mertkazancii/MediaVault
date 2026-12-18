const { app, BrowserWindow, Tray, Menu, nativeImage, protocol } = require("electron");
const path = require("path");
const { ensureLibrary } = require("./db");
const { registerMediaProtocol } = require("./protocol");
const { registerIpcHandlers } = require("./ipc");
const {
  startWebClipperBridge,
  stopWebClipperBridge,
  markRendererLoading
} = require("./clipper-bridge");

// Must be called before app.whenReady()
protocol.registerSchemesAsPrivileged([
  {
    scheme: "mediavault",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true
    }
  }
]);

let mainWindow = null;
let tray = null;
let isQuitting = false;
let currentLang = "en";

const TRAY_STRINGS = {
  en: {
    tooltip: "MediaVault — running in background",
    open: "Open MediaVault",
    quit: "Quit MediaVault"
  },
  tr: {
    tooltip: "MediaVault — arka planda çalışıyor",
    open: "MediaVault'u Aç",
    quit: "Tamamen Çıkış Yap"
  }
};

function updateTrayMenu() {
  if (!tray) return;
  const t = TRAY_STRINGS[currentLang] || TRAY_STRINGS.en;
  tray.setToolTip(t.tooltip);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: t.open, click: showMainWindow },
      { type: "separator" },
      {
        label: t.quit,
        click: () => {
          isQuitting = true;
          app.quit();
        }
      }
    ])
  );
}

function createWindow() {
  ensureLibrary();
  if (process.platform === "win32") app.setAppUserModelId("com.mediavault.desktop");

  const win = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 680,
    minHeight: 520,
    backgroundColor: "#111214",
    title: "MediaVault",
    icon: path.join(__dirname, "../assets/mediavault.ico"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true
    }
  });

  mainWindow = win;
  markRendererLoading();
  win.webContents.on("did-start-loading", () => markRendererLoading());

  win.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      win.hide();
    }
  });

  win.on("closed", () => {
    if (mainWindow === win) mainWindow = null;
  });

  if (!app.isPackaged) {
    win.loadURL("http://127.0.0.1:5173");
  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) createWindow();
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
}

function createTray() {
  if (tray) return;
  const iconPath = path.join(__dirname, "../assets/mediavault.ico");
  let icon = nativeImage.createFromPath(iconPath);
  if (icon.isEmpty()) icon = nativeImage.createEmpty();
  tray = new Tray(icon);
  updateTrayMenu();
  tray.on("double-click", showMainWindow);
  tray.on("click", showMainWindow);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => showMainWindow());

  app.whenReady().then(() => {
    ensureLibrary();
    registerMediaProtocol();
    registerIpcHandlers({
      getMainWindow: () => mainWindow,
      setTrayLanguage: (lang) => {
        currentLang = lang === "tr" ? "tr" : "en";
        updateTrayMenu();
      }
    });
    createWindow();
    createTray();
    startWebClipperBridge(() => mainWindow);
    app.on("activate", () => showMainWindow());
  });

  app.on("before-quit", () => {
    isQuitting = true;
    stopWebClipperBridge();
    try { tray?.destroy(); } catch {}
  });

  app.on("window-all-closed", () => {
    if (process.platform === "darwin" && isQuitting) app.quit();
  });
}
