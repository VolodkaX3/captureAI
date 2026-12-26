const { GoogleGenAI, ThinkingLevel } = require('@google/genai');
const { app, BrowserWindow, globalShortcut, ipcMain, screen, Tray, nativeImage, Menu, shell, clipboard } = require("electron");
const path = require('path');
const fs = require("fs");
const screenshot = require("screenshot-desktop");
const sharp = require("sharp");

let overlayWindow = null;
let splashWindow = null;
let tray = null; // Переменная для tray
let API_KEY;

let ai;
const histories = new Map();
const models = [
  { name: "gemini-3.5-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL },
  { name: "gemini-3.6-flash", thinkingLevel: ThinkingLevel.MINIMAL }
];
const FIRST_CHUNK_TIMEOUT = 20000;
const MAX_HISTORY_MESSAGES = 12;
//Мною было добавлено даполнительную ии модель что бы в случае не сработки первой, дублировалось на вторую.
//getResponse getResponseWithRetray

//user settings (settings.json in the userData folder)
const DEFAULT_SETTINGS = {
  provider: "gemini",
  apiKey: "",
  speedWindow: 1,
  speedButtons: 1,
  speedMessages: 1,
  alwaysOnTop: true,
  textPreview: true,
  hotkeyShot: "CommandOrControl+Shift+S",
  hotkeyToggle: "CommandOrControl+Shift+Space"
};
let settings = { ...DEFAULT_SETTINGS };

function settingsPath() {
  return path.join(app.getPath("userData"), "settings.json");
}

function loadSettings() {
  try {
    const data = JSON.parse(fs.readFileSync(settingsPath(), "utf-8"));
    settings = { ...DEFAULT_SETTINGS, ...data };
  } catch (err) {
  }
}

function saveSettings() {
  try {
    fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2), "utf-8");
  } catch (err) {
    console.error(`Error in saving settings: ${err.message}`);
  }
}

function initAI() {
  let key = settings.apiKey;
  if (!key) {
    try {
      key = fs.readFileSync(path.join(__dirname, "api_key.txt"), "utf-8").trim();
    } catch (err) {
      console.error(`Error in reading api key file: ${err.message}`);
    }
  }
  if (!key) {
    ai = null;
    return;
  }
  API_KEY = key;
  ai = new GoogleGenAI({ apiKey: key });
  console.log("AI initialization successfully");
}

function loginOptions() {
  return { path: process.execPath, args: [app.getAppPath()] };
}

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
  const visibleW = 514;                 
  const winWidth = visibleW + 190;      // 190 = прозрачная зона под панель истории
  const winHeight = 380;

  let savedPos = null;
  try {
    const filePath = overlayWindowSettingsPath();
    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      //проверка что окно влезет
      if (typeof data.x === "number" && typeof data.y === "number" &&
          data.x >= -190 && data.y >= 0 && data.x <= width - 50 && data.y <= height - 50) {
        savedPos = data;
      }
    }
  } catch (err) {
    console.log(`Error in reading overlay window settings: ${err.message}`);
  }

  overlayWindow = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    x: savedPos ? savedPos.x : Math.round((width - visibleW) / 2) - 190,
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
  overlayWindow.setAlwaysOnTop(settings.alwaysOnTop, 'screen-saver');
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
    if (!overlayWindow) createOverlayWindow();
    overlayWindow.show();
  }, 3000);
}

//protection against a second program launch
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

app.on("second-instance", () => {
  if (!overlayWindow || !overlayWindow.isVisible()) toggleOverlay();
});

app.whenReady().then(() => {
  if (!gotLock) return;
  createSplashWindow();
  loadSettings();
  initAI();

  registerHotkeys();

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

// Ручное перетаскивание окна
let dragOffset = null;
let dragSize = null;

ipcMain.on("drag-start", (event, pos) => {
  if (!overlayWindow) return;
  const b = overlayWindow.getBounds();
  dragOffset = { x: pos.x - b.x, y: pos.y - b.y };
  dragSize = { width: b.width, height: b.height };
});

ipcMain.on("drag-move", (event, pos) => {
  if (!overlayWindow || !dragOffset) return;
  overlayWindow.setBounds({
    x: Math.round(pos.x - dragOffset.x),
    y: Math.round(pos.y - dragOffset.y),
    width: dragSize.width,
    height: dragSize.height
  });
});

ipcMain.on("drag-end", () => {
  dragOffset = null;
  dragSize = null;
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
  croppedImage = null;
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
function startScreenshot() {
  if (screenshotWin && !screenshotWin.isDestroyed()) {
    if (screenshotWin.isVisible()) screenshotWin.focus();
    return;
  }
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
    if (overlayWindow) overlayWindow.hide();
    await new Promise(r => setTimeout(r, 150));

    const capture = await desktopCapture();

    if (win.isDestroyed() || screenshotWin !== win) return;
    if (!capture) {
      win.destroy();
      screenshotWin = null;
      return;
    }

    workingImage = capture.img;
    croppedImage = null;
    win.show();
    win.focus();
    win.webContents.send("screenshot-capture", capture.htmlDataUrl);
  });

  screenshotWin.on("close", event => {
    updateScreenshotWinPosition();
    event.preventDefault();
  })
}

ipcMain.on("make-screenshot", startScreenshot);

// ---------- hotkeys ----------
const HOTKEY_ACTIONS = {
  hotkeyToggle: toggleOverlay,
  hotkeyShot: startScreenshot
};

function registerHotkey(key) {
  try {
    return globalShortcut.register(settings[key], () => HOTKEY_ACTIONS[key]());
  } catch (err) {
    console.error(`Error in registering hotkey: ${err.message}`);
    return false;
  }
}

function registerHotkeys() {
  globalShortcut.unregisterAll();
  for (const key of Object.keys(HOTKEY_ACTIONS)) {
    if (!registerHotkey(key)) console.error(`Hotkey is taken by another app: ${settings[key]}`);
  }
}

ipcMain.on("suspend-hotkeys", () => globalShortcut.unregisterAll());
ipcMain.on("resume-hotkeys", () => registerHotkeys());

ipcMain.handle("set-hotkey", (event, { key, accelerator }) => {
  if (!Object.hasOwn(HOTKEY_ACTIONS, key) || typeof accelerator !== "string") {
    registerHotkeys();
    return { ok: false, error: "Invalid shortcut" };
  }
  const duplicate = Object.keys(HOTKEY_ACTIONS).some(k => k !== key && settings[k] === accelerator);
  if (duplicate) {
    registerHotkeys();
    return { ok: false, error: "Already used by another action" };
  }

  const previous = settings[key];
  settings[key] = accelerator;
  globalShortcut.unregisterAll();
  const ok = registerHotkey(key);
  if (ok) saveSettings();
  else settings[key] = previous;
  registerHotkeys();
  return ok ? { ok: true } : { ok: false, error: "This shortcut is taken by another app" };
});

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
ipcMain.on("new-chat", event => {
  histories.delete(event.sender.id);
})
function chatHistoryPath() {
  return path.join(app.getPath("userData"), "chatHistory.json");
}

ipcMain.handle("load-chat-history", () => {
  const empty = { activeId: null, chats: [] };
  try {
    const filePath = chatHistoryPath();
    if (!fs.existsSync(filePath)) return empty;
    const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    if (Array.isArray(data)) {
      if (!data.length) return empty;
      const first = data.find(m => m.role === "user");
      const chat = {
        id: "imported", title: first ? first.text.slice(0, 28) : "Previous chat", titleSource: "temp",
        pinned: false, archived: false, updatedAt: data[data.length - 1].ts, messages: data
      };
      return { activeId: chat.id, chats: [chat] };
    }
    return Array.isArray(data.chats) ? data : empty;
  } catch (err) {
    console.error(`Error in reading chat history: ${err.message}`);
    return empty;
  }
});

ipcMain.on("save-chat-history", (event, data) => {
  if (!data || !Array.isArray(data.chats)) return;
  try {
    fs.writeFileSync(chatHistoryPath(), JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.error(`Error in saving chat history: ${err.message}`);
  }
});

// при переключении чата отдает ИИ память именно этого чата
ipcMain.on("set-chat-context", (event, messages) => {
  if (!Array.isArray(messages)) return;
  histories.set(event.sender.id, messages
    .filter(m => m && typeof m.text === "string" && m.text)
    .map(m => ({ role: m.role === "user" ? "user" : "model", parts: [{ text: m.text }] }))
    .slice(-MAX_HISTORY_MESSAGES));
});

ipcMain.handle("generate-chat-title", async (event, data) => {
  if (!ai || !data) return null;
  try {
    const res = await ai.models.generateContent({
      model: models[0].name, // lite модель, чтобы не тратить лимит основной
      contents:
        "Write a title for this conversation: 3 to 5 words, in English only, " +
        "no quotes, no punctuation at the end. Reply with the title only.\n\n" +
        `User: ${String(data.user).slice(0, 500)}\nAssistant: ${String(data.reply).slice(0, 500)}`,
      config: { thinkingConfig: { thinkingLevel: models[0].thinkingLevel } }
    });
    const title = (res.text || "").split("\n")[0].replace(/["'*#`]/g, "").replace(/[.!?:;,]+$/, "").trim();
    return title ? title.slice(0, 40) : null;
  } catch (err) {
    console.warn(`Error in generating chat title: ${err.message}`);
    return null;
  }
});

const NOTICES = {
  "no-key": {
    type: "key",
    title: "API key is missing",
    text: "Add your free Gemini API key in Settings to start chatting.",
    actions: ["open-settings", "get-key"]
  },
  "bad-key": {
    type: "key",
    title: "API key was rejected",
    text: "Google did not accept this key. Check that it is copied fully, without spaces.",
    actions: ["open-settings", "get-key"]
  },
  "rate-limit": {
    type: "error",
    title: "Free limit reached",
    text: "Too many requests. Wait a minute and try again. The daily free quota resets at midnight Pacific time.",
    actions: []
  },
  "overloaded": {
    type: "error",
    title: "Gemini is busy",
    text: "Google servers are overloaded right now. Try again in a few seconds.",
    actions: []
  },
  "timeout": {
    type: "error",
    title: "No response",
    text: "Gemini did not answer in time. Check your connection and try again.",
    actions: []
  },
  "network": {
    type: "error",
    title: "No internet connection",
    text: "Could not reach Google. Check your connection and try again.",
    actions: []
  },
  "blocked": {
    type: "error",
    title: "Answer was blocked",
    text: "Gemini refused to answer this request. Try rephrasing it or use another screenshot.",
    actions: []
  },
  "empty": {
    type: "error",
    title: "Empty answer",
    text: "Gemini returned nothing. Try again or rephrase your question.",
    actions: []
  },
  "bad-image": {
    type: "error",
    title: "Image problem",
    text: "This image could not be processed. Try another screenshot or photo.",
    actions: []
  },
  "connection-lost": {
    type: "error",
    title: "Connection lost",
    text: "The answer was cut off. Ask again to get the full reply.",
    actions: []
  },
  "unknown": {
    type: "error",
    title: "Something went wrong",
    text: "Unexpected error. Try again.",
    actions: []
  }
};

function noticeFor(code) {
  return { code, ...(NOTICES[code] || NOTICES.unknown) };
}

function classifyError(err) {
  const status = err && err.status;
  const text = `${(err && err.message) || ""} ${(err && err.cause && err.cause.code) || ""}`;

  if (err && err.code === "blocked") return noticeFor("blocked");
  if (err && err.code === "bad-image") return noticeFor("bad-image");
  if (err && err.timedOut) return noticeFor("timeout");
  if (status === 429) return noticeFor("rate-limit");
  if (status === 401 || status === 403 || /API_KEY_INVALID|API key not valid/i.test(text)) return noticeFor("bad-key");
  if (status >= 500) return noticeFor("overloaded");
  if (!status && /fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|network/i.test(text)) return noticeFor("network");
  if (err && err.message === "Empty reply") return noticeFor("empty");
  return noticeFor("unknown");
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function prepareImage(dataUrl) {
  const input = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  const output = await sharp(input)
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 85 })
    .toBuffer();
  return { inlineData: { mimeType: "image/jpeg", data: output.toString("base64") } };
}

async function getResponse(userMessage, modelCfg, onChunk, senderId) {
  
  const { text: prompt, image } = userMessage;
  const parts = [{ text: prompt }];
    if (image) {
    try {
      parts.push(await prepareImage(image));
    } catch (err) {
      console.error(`Error in preparing image: ${err.message}`);
      const e = new Error("Bad image");
      e.code = "bad-image";
      throw e;
    }
  }
  const userMsg = { role: "user", parts };
  const history = histories.get(senderId) || [];
  const past = image
    ? history.map(m => ({ ...m, parts: m.parts.filter(p => !p.inlineData) }))
    : history;

  const hints = [
    "Do not use LaTeX. Write formulas and arrows with plain Unicode characters.",
    "Never use emoji."
  ];
  if (userMessage.short) hints.push("Answer briefly, only the essentials.");
  if (userMessage.steps) hints.push("Explain the solution step by step.");
  if (userMessage.simple) hints.push("Use simple words and avoid complex terms.");
  if (userMessage.codeOnly) hints.push("For coding questions, reply with code only, without explanations.");
  if (userMessage.myLang) hints.push("Reply in the language of the user's message, not the language of the screenshot.");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FIRST_CHUNK_TIMEOUT);
  const startedAt = Date.now();
  let reply = "";

  try {
    const stream = await ai.models.generateContentStream({
      model: modelCfg.name,
      contents: [...past, userMsg],
      config: {
        thinkingConfig: { thinkingLevel: modelCfg.thinkingLevel },
        systemInstruction: hints.join(" ") || undefined,
        abortSignal: controller.signal
      }
    });
    for await (const chunk of stream) {
      if (chunk.promptFeedback?.blockReason) {
        const e = new Error("Blocked");
        e.code = "blocked";
        throw e;
      }
      const text = chunk.text;
      if (!text) continue;
      if (!reply) {
        clearTimeout(timer);
        console.log(`${modelCfg.name}: first chunk in ${Date.now() - startedAt} ms`);
      }
      reply += text;
      onChunk(text);
    }
  } catch (err) {
    if (controller.signal.aborted) err.timedOut = true;
    throw err;
  } finally {
    clearTimeout(timer);
  }

  if (!reply) throw new Error("Empty reply");
  histories.set(senderId, [...past, userMsg, { role: "model", parts: [{ text: reply }] }].slice(-MAX_HISTORY_MESSAGES));
  return reply;
}

async function getResponseWithRetray(maxAttemptsAI, data, onChunk, senderId) {
  if (!ai) return noticeFor("no-key");
  let started = false;
  let lastError = null;
  const emit = text => { started = true; onChunk(text); };

  const order = data.smart ? [...models].reverse() : models;
  for (const modelCfg of order) {
    for (let attempt = 1; attempt <= maxAttemptsAI; attempt++) {
      try {
        await getResponse(data, modelCfg, emit, senderId);
        return null;
      } catch (err) {
        console.warn(`${modelCfg.name}: ${err.status || err.message}, attempt ${attempt} from ${maxAttemptsAI}`);
        if (started) return noticeFor("connection-lost");
        lastError = err;
        const info = classifyError(err);
        if (info.code === "blocked" || info.code === "bad-key" || info.code === "bad-image") return info;
        if (err.status !== 500 && err.status !== 503) break;
        if (attempt < maxAttemptsAI) await sleep(500);
      }
    }
  }
  return classifyError(lastError);
}

ipcMain.on("send-message-to-ai", async (event, data) => {
  const maxAttemptsAI = 2;
  const send = (channel, payload) => {
    if (!event.sender.isDestroyed()) event.sender.send(channel, payload);
  };
  const failure = await getResponseWithRetray(maxAttemptsAI, data, text => send("reply-chunk", text), event.sender.id);
  if (failure) send("reply-error", failure);
  send("reply-end", null);
})
//!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!

//AI-PANELKA
const AI_PANEL_W = 320;
const AI_PANEL_H = 420;

let aiPanelWin = null;

function closeAiPanelWindow() {
  if (aiPanelWin && !aiPanelWin.isDestroyed()) {
    histories.delete(aiPanelWin.webContents.id); //id надо взять до destroy
    aiPanelWin.destroy();
  }
  aiPanelWin = null;
}

function createAiPanelWindow(x, y) {
  const b = screen.getPrimaryDisplay().workArea;
  const win = new BrowserWindow({
    width: AI_PANEL_W,
    height: AI_PANEL_H,
    x: Math.round(Math.max(b.x, Math.min(x, b.x + b.width - AI_PANEL_W))),
    y: Math.round(Math.max(b.y, Math.min(y, b.y + b.height - AI_PANEL_H))),
    frame: false,
    backgroundColor: "#00051b",
    resizable: false,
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
  win.loadFile(path.join(__dirname, "renderer", "ai_panel", "index.html"));
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => { if (aiPanelWin === win) aiPanelWin = null; });
}

const isNum = n => typeof n === "number" && Number.isFinite(n);

ipcMain.on("toggle-ai-panel", (event, pos) => {
  if (aiPanelWin && !aiPanelWin.isDestroyed()) {
    closeAiPanelWindow();
    return;
  }
  if (!pos || !isNum(pos.x) || !isNum(pos.y)) return;
  createAiPanelWindow(pos.x, pos.y);
});

ipcMain.on("ai-panel-close", () => {
  closeAiPanelWindow();
});

// выделенный кусок экрана для поля ввода панели
ipcMain.handle("get-selection-image", () =>
  croppedImage ? `data:image/png;base64,${croppedImage.toString("base64")}` : null
);

// ---------- settings panel ----------
ipcMain.handle("get-settings", () => ({
  ...settings,
  launchAtLogin: app.getLoginItemSettings(loginOptions()).openAtLogin
}));

ipcMain.on("save-settings", (event, patch) => {
  if (!patch || typeof patch !== "object") return;

  for (const key of ["speedWindow", "speedButtons", "speedMessages"]) {
    if (typeof patch[key] === "number" && Number.isFinite(patch[key])) {
      settings[key] = Math.min(2, Math.max(0.5, patch[key]));
    }
  }
  if (typeof patch.apiKey === "string") {
    settings.apiKey = patch.apiKey.trim().slice(0, 200);
    initAI(); // new key create the client again
  }
  if (typeof patch.alwaysOnTop === "boolean") {
    settings.alwaysOnTop = patch.alwaysOnTop;
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.setAlwaysOnTop(settings.alwaysOnTop, "screen-saver");
    }
  }
  if (typeof patch.textPreview === "boolean") settings.textPreview = patch.textPreview;
  if (typeof patch.launchAtLogin === "boolean") {
    app.setLoginItemSettings({ openAtLogin: patch.launchAtLogin, ...loginOptions() });
  }
  saveSettings();
});

//кнопки в окошках ошибок
ipcMain.on("notice-action", (event, id) => {
  if (id === "get-key") {
    shell.openExternal("https://aistudio.google.com/apikey");
  } else if (id === "open-settings") {
    if (!overlayWindow || overlayWindow.isDestroyed()) createOverlayWindow();
    if (!overlayWindow.isVisible()) overlayWindow.show();
    overlayWindow.focus();
    overlayWindow.webContents.send("open-settings-panel");
  }
});

//textcopy
const OCR_PROMPT =
  "Extract all text from this image exactly as written. Keep line breaks and indentation. " +
  "Do not translate, explain or add markdown. If there is no text, reply with nothing.";

ipcMain.handle("extract-text", async () => {
  if (!ai) return { error: noticeFor("no-key") };
  if (!croppedImage) return { error: noticeFor("bad-image") };

  const image = { inlineData: { mimeType: "image/png", data: croppedImage.toString("base64") } };
  let lastError = null;

  for (const modelCfg of models) {
    try {
      const res = await ai.models.generateContent({
        model: modelCfg.name,
        contents: [{ role: "user", parts: [{ text: OCR_PROMPT }, image] }],
        config: {
          thinkingConfig: { thinkingLevel: modelCfg.thinkingLevel },
          abortSignal: AbortSignal.timeout(FIRST_CHUNK_TIMEOUT)
        }
      });
      const text = (res.text || "").replace(/^```.*\n|\n?```$/g, "").trimEnd();
      return { text, preview: settings.textPreview };
    } catch (err) {
      console.warn(`${modelCfg.name}: text extraction failed: ${err.message}`);
      if (err.name === "TimeoutError" || err.name === "AbortError") err.timedOut = true;
      lastError = err;
      if (classifyError(err).code === "bad-key") break;
    }
  }
  return { error: classifyError(lastError) };
});

ipcMain.on("copy-text", (event, text) => {
  if (typeof text === "string") clipboard.writeText(text);
});