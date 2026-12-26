const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  hideOverlay: () => ipcRenderer.send('hide-overlay'),
  
  // manual window drag
  dragStart: pos => ipcRenderer.send("drag-start", pos),
  dragMove: pos => ipcRenderer.send("drag-move", pos),
  dragEnd: () => ipcRenderer.send("drag-end"),
  onShown: (callback) => ipcRenderer.on('overlay-shown', callback),

  // screenshot
  makeScreenshot: () => ipcRenderer.send("make-screenshot"),
  onScreenshotCapture: callback => ipcRenderer.on("screenshot-capture", (event, data) => callback(data)),
  cutSelection: rect => ipcRenderer.invoke("cut-selection", rect),
  extractText: () => ipcRenderer.invoke("extract-text"),
  copyText: text => ipcRenderer.send("copy-text", text),

  // chat
  newChat: () => ipcRenderer.send("new-chat"),
  sendMessageToAI: data => ipcRenderer.send("send-message-to-ai", data),
  onReplyFromAI: callback => ipcRenderer.on("reply-from-ai", (event, data) => callback(data)),
  loadChatHistory: () => ipcRenderer.invoke("load-chat-history"),
  saveChatHistory: data => ipcRenderer.send("save-chat-history", data),
  setChatContext: messages => ipcRenderer.send("set-chat-context", messages),
  generateChatTitle: data => ipcRenderer.invoke("generate-chat-title", data),
  
  //onReplyFromAI: callback => ipcRenderer.on("reply-from-ai", (event, data) => callback(data)),
  onReplyChunk: callback => ipcRenderer.on("reply-chunk", (event, data) => callback(data)),
  onReplyEnd: callback => ipcRenderer.on("reply-end", (event, data) => callback(data)),
  onReplyError: callback => ipcRenderer.on("reply-error", (event, data) => callback(data)),

  // окошки ошибок
  noticeAction: id => ipcRenderer.send("notice-action", id),
  onOpenSettings: callback => ipcRenderer.on("open-settings-panel", () => callback()),

  // AI panel
  toggleAiPanel: pos => ipcRenderer.send("toggle-ai-panel", pos),
  aiPanelClose: () => ipcRenderer.send("ai-panel-close"),
  getSelectionImage: () => ipcRenderer.invoke("get-selection-image"),

  // settings
  getSettings: () => ipcRenderer.invoke("get-settings"),
  saveSettings: patch => ipcRenderer.send("save-settings", patch),

  // hotkeys
  setHotkey: (key, accelerator) => ipcRenderer.invoke("set-hotkey", { key, accelerator }),
  suspendHotkeys: () => ipcRenderer.send("suspend-hotkeys"),
  resumeHotkeys: () => ipcRenderer.send("resume-hotkeys")
});



