const { GoogleGenAI, ThinkingLevel } = require('@google/genai');
const { app, BrowserWindow, globalShortcut, ipcMain, screen, Tray, nativeImage, Menu } = require('electron');
const path = require('path');
const fs = require("fs");
const screenshot = require("screenshot-desktop");
const sharp = require("sharp");

let overlayWindow = null;
let splashWindow = null;
let tray = null; // Переменная для tray
let API_KEY;

let ai;
let history = [];
const models = [
  { name: "gemini-3.7-flash", thinkingLevel: ThinkingLevel.LOW },
  { name: "gemini-3.5-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL }
];
const MAX_HISTORY_MESSAGES = 12;
//Мною было добавлено даполнительную ии модель что бы в случае не сработки первой, дублировалось на вторую.
//getResponse getResponseWithRetray

// функция чтобы при следуйщем открытии окно открывалось в том же месте
function overlayWindowSettingsPath() {
  return path.join(app.getPath("userData"), "overlayWindowSettings.json");
}

function saveOverlayWindowPosition() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const [x, y] = overlayWindow.getPosition();
  try {
    fs.writeFileSync(overlayWindowSettingsPath(), JSON.stringify({ x, y }, null, 2), "utf-8");
  } catch (err) {
    console.error(`Error in updating overlay window settings: ${err.message}`);
  }
}

function createOverlayWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
    const winWidth = 514; // +64px боковая панель + 10px отступ
  const winHeight = 380;

  let savedPos = null;
  try {
    const filePath = overlayWindowSettingsPath();
    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      //проверка что окно влезет
      if (typeof data.x === "number" && typeof data.y === "number" &&
          data.x >= 0 && data.y >= 0 && data.x <= width - 50 && data.y <= height - 50) {
        savedPos = data;
      }
    }
  } catch (err) {
    console.log(`Error in reading overlay window settings: ${err.message}`);
  }

  overlayWindow = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    x: savedPos ? savedPos.x : Math.round((width - winWidth) / 2),
    y: savedPos ? savedPos.y : Math.round((height - winHeight) / 2) - 40,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    movable: true,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  overlayWindow.loadFile(path.join(__dirname, 'renderer', 'overlay.html'));
  overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  // overlayWindow.webContents.openDevTools();

  overlayWindow.on('hide', saveOverlayWindowPosition);

/*  overlayWindow.on('blur', () => {
    if (overlayWindow && !overlayWindow.webContents.isDevToolsOpened()) {
      overlayWindow.hide();
    }
  });
*/
}

function toggleOverlay() {
  if (screenshotWin) updateScreenshotWinPosition();
  if (!overlayWindow) createOverlayWindow();
  if (overlayWindow.isVisible()) {
    overlayWindow.hide();
  } else {
    overlayWindow.show();
    overlayWindow.focus();
    overlayWindow.webContents.send('overlay-shown');
  }
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 600,
    height: 424,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    center: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  splashWindow.loadFile(path.join(__dirname, 'renderer', 'splash.html'));

  setTimeout(() => {
    if (splashWindow) {
      splashWindow.close();
      splashWindow = null;
    }
    createOverlayWindow();
    overlayWindow.show();
  }, 3000);
}

app.whenReady().then(() => {
  createSplashWindow();
  try {
    const apiKeyPath = path.join(__dirname, "api_key.txt");
    const file = fs.readFileSync(apiKeyPath, "utf-8");
    API_KEY = file.trim();
    console.log("Api key file successfully read!");
    ai = new GoogleGenAI({ apiKey: API_KEY });
    console.log("AI initialization successfully")
  } catch (err) {
    console.error(`Error in reading api key file: ${err.message}`);
  }

  const registered = globalShortcut.register('CommandOrControl+Shift+Space', toggleOverlay);
  if (!registered) {
    console.error('Hotkey registration failed — it may be taken by another app.');
  }

  let icon = nativeImage.createFromPath(path.join(__dirname, "img/MainiconW.png"));
  icon = icon.resize({ width: 22, height: 22 });
  icon.setTemplateImage(false);
  tray = new Tray(icon);
  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Show",
      click: () => toggleOverlay()
    },
    {
      type: "separator"
    },
    {
      label: "Exit",
      click: () => app.quit()
    }
  ])

  tray.setContextMenu(contextMenu);
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', (e) => {
  e.preventDefault(); // keep running in the background so the hotkey keeps working
});

ipcMain.on('hide-overlay', () => {
  if (overlayWindow) overlayWindow.hide();
});

// screenshot
function updateScreenshotWinPosition() {
  if (!screenshotWin || screenshotWin.isDestroyed()) return;
  const [x, y] = screenshotWin.getPosition();
  const [width, height] = screenshotWin.getSize();
  const data = {x, y, width, height};

  try {
    const filePath = path.join(app.getPath("userData"), "screenshotWindowSettings.json");
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
    console.log("Screenshot window settings updated successfully!");
  } catch (err) {
    console.error(`Error in updating screenshot window settings: ${err.message}`);
  }
  
  workingImage = null;
  closeAiPanelWindow();
  screenshotWin.destroy();
  screenshotWin = null;
}

async function desktopCapture() {
  try {
    const img = await screenshot({ format: "png" });
    const imgBase64 = img.toString("base64");
    const htmlDataUrl = `data:image/png;base64,${imgBase64}`;
    return {
      img,
      htmlDataUrl
    };
  } catch (err) {
    console.error(`Error in making screenshot: ${err.message}`);
  }
}

let screenshotWin;
let workingImage;
ipcMain.on("make-screenshot", () => {
  let screenshotWindowSettingsData = {};
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;

  try {
    const filePath = path.join(app.getPath("userData"), "screenshotWindowSettings.json");
    if (!fs.existsSync(filePath)) throw new Error("Screenshot window settings file doesn't exists");
    screenshotWindowSettingsData = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    if (screenshotWindowSettingsData.width > width) screenshotWindowSettingsData.width = null;
    if (screenshotWindowSettingsData.height > height) screenshotWindowSettingsData.height = null;
    if (screenshotWindowSettingsData.x > width) screenshotWindowSettingsData.x = null;
    if (screenshotWindowSettingsData.y > height) screenshotWindowSettingsData.y = null;
  } catch (err) {
    console.log(`Error in reading screenshot window file: ${err.message}`);
    screenshotWindowSettingsData = { width: null, height: null, x: null, y: null };
  }

  const winWidth = screenshotWindowSettingsData.width || width - 100;
  const winHeight = screenshotWindowSettingsData.height || height - 100;
  const x = screenshotWindowSettingsData.x || Math.round((width - winWidth) / 2);
  const y = screenshotWindowSettingsData.y || Math.round((height - winHeight) / 2);
  console.log(`width: ${winWidth}, height: ${winHeight}, x: ${x}, y: ${y}`);
  screenshotWin = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    x,
    y,
    useContentSize: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  })
  screenshotWin.setMenuBarVisibility(false);
  screenshotWin.loadFile("./renderer/screenshot_wrapper/index.html");
  // screenshotWin.webContents.openDevTools();

  const win = screenshotWin;

  win.once("ready-to-show", async () => {
    overlayWindow.hide();
    await new Promise(r => setTimeout(r, 150));

    const capture = await desktopCapture();

    if (!capture || win.isDestroyed() || screenshotWin !== win) return;

    workingImage = capture.img;
    lastCaptureDataUrl = capture.htmlDataUrl;
    win.show();
    win.webContents.send("screenshot-capture", capture.htmlDataUrl);
  });

  screenshotWin.on("close", event => {
    updateScreenshotWinPosition();
    event.preventDefault();
  })
})

let croppedImage = null;

ipcMain.handle("cut-selection", async (event, r) => {
  if (!workingImage) return null;
  try {
    const meta = await sharp(workingImage).metadata();
    const kx = meta.width / r.viewW;
    const ky = meta.height / r.viewH;

    const left = Math.max(0, Math.round(r.x * kx));
    const top = Math.max(0, Math.round(r.y * ky));
    const width = Math.min(meta.width - left, Math.round(r.width * kx));
    const height = Math.min(meta.height - top, Math.round(r.height * ky));
    if (width < 1 || height < 1) return null;

    croppedImage = await sharp(workingImage)
      .extract({ left, top, width, height })
      .png()
      .toBuffer();

    return croppedImage;
  } catch (err) {
    console.error(`Error in cutting selection: ${err.message}`);
    return null;
  }
});

//!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
ipcMain.on("new-chat", () => {
  history = [];
})
const CHAT_HISTORY_TTL_MS = 7 * 24 * 60 * 60 * 1000; // хранить неделю
function chatHistoryPath() {
  return path.join(app.getPath("userData"), "chatHistory.json");
}

ipcMain.handle("load-chat-history", () => {
  try {
    const filePath = chatHistoryPath();
    if (!fs.existsSync(filePath)) return [];
    const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    if (!Array.isArray(data)) return [];
    const cutoff = Date.now() - CHAT_HISTORY_TTL_MS;
    return data.filter(m => m && typeof m.ts === "number" && m.ts >= cutoff);
  } catch (err) {
    console.error(`Error in reading chat history: ${err.message}`);
    return [];
  }
});

ipcMain.on("save-chat-history", (event, log) => {
  if (!Array.isArray(log)) return;
  try {
    fs.writeFileSync(chatHistoryPath(), JSON.stringify(log, null, 2), "utf-8");
  } catch (err) {
    console.error(`Error in saving chat history: ${err.message}`);
  }
});

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function getResponse(userMessage, modelCfg, onChunk) {
  const { text: prompt, image } = userMessage;
  const parts = [{ text: prompt }];
  if (image) {
    const [meta, base64] = image.split(",");
    parts.push({ inlineData: { mimeType: meta.slice(5, meta.indexOf(";")), data: base64 } });
  }
  const userMsg = { role: "user", parts };
  const stream = await ai.models.generateContentStream({
    model: modelCfg.name,
    contents: [...history, userMsg],
    config: { thinkingConfig: { thinkingLevel: modelCfg.thinkingLevel } }
  });

  let reply = "";
  for await (const chunk of stream) {
    const text = chunk.text;
    if (text) {
      reply += text;
      onChunk(text);
    }
  }

  history.push(userMsg);
  history.push({ role: "model", parts: [{ text: reply }] });
  if (history.length > MAX_HISTORY_MESSAGES) {
    history = history.slice(-MAX_HISTORY_MESSAGES);
  }
  return reply;
}

async function getResponseWithRetray(maxAttemptsAI, data, onChunk) {
  let started = false;
  const emit = text => { started = true; onChunk(text); };

  for (const modelCfg of models) {
    for (let attempt = 1; attempt <= maxAttemptsAI; attempt++) {
      try {
        await getResponse(data, modelCfg, emit);
        return null;
      } catch (err) {
        console.warn(`${modelCfg.name}: error ${err.status}, attempt ${attempt} from ${maxAttemptsAI}`);
        if (started) return "\n\n…(connection lost)";
        if (err.status == 429) break;
        if (err.status != 500 && err.status != 503) return `Error ${err.status}`;
        await sleep(attempt * 500);
      }
    }
  }
  return "We have some problems with server, try again later...";
}

ipcMain.on("send-message-to-ai", async (event, data) => {
  const maxAttemptsAI = 2;
  const send = (channel, payload) => {
    if (overlayWindow && !overlayWindow.isDestroyed()) overlayWindow.webContents.send(channel, payload);
  };
  const tail = await getResponseWithRetray(maxAttemptsAI, data, text => send("reply-chunk", text));
  send("reply-end", tail);
})
//!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!

//AI-PANELKA 
const AI_PANEL_W = 270;
const AI_PANEL_H = 380;
const AI_PAD = 28; // прозрачное поле вокруг панели

let aiPanelWin = null;
let lastCaptureDataUrl = null;

// pos — левый верхний угол ОКНА
function clampAiWinPos(x, y) {
  const b = screen.getPrimaryDisplay().bounds;
  return {
    x: Math.round(Math.max(b.x - AI_PAD, Math.min(x, b.x + b.width - AI_PANEL_W - AI_PAD))),
    y: Math.round(Math.max(b.y - AI_PAD, Math.min(y, b.y + b.height - AI_PANEL_H - AI_PAD)))
  };
}

function setAiWinPos(x, y) {
  const p = clampAiWinPos(x, y);
  aiPanelWin.setBounds({ x: p.x, y: p.y, width: AI_PANEL_W + AI_PAD * 2, height: AI_PANEL_H + AI_PAD * 2 });
}

function closeAiPanelWindow() {
  if (aiPanelWin && !aiPanelWin.isDestroyed()) aiPanelWin.destroy();
  aiPanelWin = null;
}

function createAiPanelWindow(panelX, panelY) {
  const p = clampAiWinPos(panelX - AI_PAD, panelY - AI_PAD);
  const win = new BrowserWindow({
    width: AI_PANEL_W + AI_PAD * 2,
    height: AI_PANEL_H + AI_PAD * 2,
    x: p.x,
    y: p.y,
    frame: false,
    transparent: true,
    resizable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    fullscreenable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  aiPanelWin = win;
  win.setAlwaysOnTop(true, "screen-saver");
  win.setMenuBarVisibility(false);
  //win.setContentProtection(true);
  win.loadFile(path.join(__dirname, "renderer", "ai_panel", "index.html"));

  win.webContents.once("did-finish-load", () => {
    const b = screen.getPrimaryDisplay().bounds;
    win.webContents.send("ai-scene", {
      dataUrl: lastCaptureDataUrl,
      displayW: b.width,
      displayH: b.height,
      originX: b.x,
      originY: b.y
    });
  });
  win.on("closed", () => { if (aiPanelWin === win) aiPanelWin = null; });
}

const aiPanelAlive = () => aiPanelWin && !aiPanelWin.isDestroyed();
const isNum = n => typeof n === "number" && Number.isFinite(n);

ipcMain.on("toggle-ai-panel", (event, pos) => {
  if (aiPanelAlive()) {
    closeAiPanelWindow();
    return;
  }
  if (!pos || !isNum(pos.x) || !isNum(pos.y)) return;
  createAiPanelWindow(pos.x, pos.y);
});

ipcMain.on("ai-panel-ready", () => {
  if (aiPanelAlive()) aiPanelWin.show();
});

ipcMain.on("ai-panel-move", (event, pos) => {
  if (aiPanelAlive() && pos && isNum(pos.x) && isNum(pos.y)) setAiWinPos(pos.x, pos.y);
});

ipcMain.on("ai-panel-close", () => {
  closeAiPanelWindow();
});
