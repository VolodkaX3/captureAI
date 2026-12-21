import { formatMarkdown } from "./markdown.js";
import { createChatHistory } from "./history.js";
import "./settings.js";
import { initNotices, showNotice } from "./notice.js";
initNotices(document.getElementById("panel"));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    window.api.hideOverlay();
  }
});

document.getElementById('btn-close').addEventListener('click', () => {
  window.api.hideOverlay();
});


document.querySelector("#btn-shot").addEventListener("click", event => window.api.makeScreenshot());

function togglePanel(panel, open, close) {
  const isOpen = !panel.classList.contains("hidden") && !panel.classList.contains("closing");
  if (isOpen) close();
  else open();
}

//=====================================================================
//--------------------SETTINGS------------------------------------------
// Settings button — opens/closes the settings panel with animation
const settingsPanel = document.getElementById('settings-panel');

function openSettings() {
  settingsPanel.classList.remove('hidden', 'closing');
  settingsPanel.classList.add('opening');
}

function closeSettings() {
  settingsPanel.classList.remove('opening');
  settingsPanel.classList.add('closing');
}

// After the closing animation ends, actually hide the panel
settingsPanel.addEventListener('animationend', (e) => {
  if (e.animationName === 'settings-close') {
    settingsPanel.classList.add('hidden');
    settingsPanel.classList.remove('closing');
  }
});

document.getElementById("btn-settings").addEventListener("click", () => togglePanel(settingsPanel, openSettings, closeSettings));
document.getElementById('btn-settings-close').addEventListener('click', closeSettings);
window.api.onOpenSettings(() => {
  if (settingsPanel.classList.contains("hidden") || settingsPanel.classList.contains("closing")) openSettings();
});

// Чтобы подключить новую кнопку:
// document.getElementById('btn-yourid').addEventListener('click', () => { ... });

// Info button — opens/closes the info panel with the same animation as settings
const infoPanel = document.getElementById('info-panel'); 

function openInfo() {
  infoPanel.classList.remove('hidden', 'closing');
  infoPanel.classList.add('opening');
}

function closeInfo() {
  infoPanel.classList.remove('opening');
  infoPanel.classList.add('closing');
}

infoPanel.addEventListener('animationend', (e) => {
  if (e.animationName === 'settings-close') {
    infoPanel.classList.add('hidden');
    infoPanel.classList.remove('closing');
  }
});

document.getElementById("btn-info").addEventListener("click", () => togglePanel(infoPanel, openInfo, closeInfo));
document.getElementById('btn-info-close').addEventListener('click', closeInfo);

//-------------------------------------------------------------------------------
const chatPanel = document.getElementById('chat-panel');

function openChat(){
  chatPanel.classList.remove("hidden", "closing");
  chatPanel.classList.add("opening");
}

function closeChat(){
  chatPanel.classList.remove("opening");
  chatPanel.classList.add("closing");
  chatStore?.close(); // close the history panel together with the chat
}

chatPanel.addEventListener("animationend", (e) => {
  if (e.animationName === "settings-close") {
    chatPanel.classList.add("hidden");
    chatPanel.classList.remove("closing");
  }
});

document.getElementById("btn-chat").addEventListener("click", () => togglePanel(chatPanel, openChat, closeChat));
document.getElementById("btn-chat-close").addEventListener("click", closeChat);

const chatMessages = document.getElementById("chat-messages");
const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-input");

const chatEmptyState = document.getElementById('chat-empty-state');

//message animation speed comes from the settings panel
function speedMessages() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--speed-messages")) || 1;
}

function appendToChat(node) {
  chatMessages.appendChild(node);
  node.animate(
    [
      { opacity: 0, transform: "translateY(8px) scale(.96)" },
      { opacity: 1, transform: "none" }
    ],
    { duration: 220 / speedMessages(), easing: "ease-out" }
  );
  return node;
}

//Сохранённая история чата (history.js)
let chatLog = [];
let chatStore = null;

function saveChatLog() {
  chatStore?.save();
}

function renderMessage(text, role) {
  chatEmptyState.style.display = 'none';

  const bubble = document.createElement('div');
  bubble.className = `chat-msg ${role}`;
  bubble.dataset.role = role === 'user' ? 'you' : 'ai';

  if (role === 'ai') {
    bubble.innerHTML = formatMarkdown(text);
  } else {
    bubble.textContent = text;
  }

  appendToChat(bubble);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return bubble;
}

chatMessages.addEventListener("click", async e => {
  const btn = e.target.closest(".code-copy");
  if (!btn) return;
  const code = btn.closest(".code-block").querySelector("code").textContent;
  try {
    await navigator.clipboard.writeText(code);
    btn.textContent = "Copied";
    setTimeout(() => (btn.textContent = "Copy"), 1200);
  } catch (err) {
    console.error("Не удалось скопировать:", err);
  }
});

function addChatMessage(text, role) {
  const bubble = renderMessage(text, role);
  chatLog.push({ role, text, ts: Date.now() });
  saveChatLog();
  return bubble;
}

let typingBubble = null;
const chatSendBtn = chatForm.querySelector(".chat-send-btn");

function isBusy() {
  return Boolean(typingBubble || streamBubble);
}

function updateSendBtn() {
  chatSendBtn.disabled = isBusy();
}

function showTypingIndicator() {
  chatEmptyState.style.display = 'none';
  const bubble = document.createElement('div');
  bubble.className = 'chat-msg ai loading';
  bubble.dataset.role = 'ai';
  bubble.innerHTML = '<div class="typing-dots"><span></span><span></span><span></span></div>';
  appendToChat(bubble);
  typingBubble = bubble;

  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// прикрепление фото
const attachFile = document.getElementById("attach-file");
const attachPreview = document.getElementById("attach-preview");
const attachThumb = document.getElementById("attach-thumb");
const MAX_IMAGE_SIZE = 4 * 1024 * 1024;
let attachedImage = null; // data URL

function clearAttach() {
  attachedImage = null;
  attachFile.value = "";
  attachThumb.removeAttribute("src");
  attachPreview.hidden = true;
}

document.getElementById("btn-attach").addEventListener("click", () => attachFile.click());
document.getElementById("attach-remove").addEventListener("click", clearAttach);

attachFile.addEventListener("change", () => {
  const file = attachFile.files[0];
  if (!file) return;
  if (file.size > MAX_IMAGE_SIZE) {
    clearAttach();
    showNotice({ type: "error", title: "Photo is too large", text: "Choose an image smaller than 4 MB." });
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    attachedImage = reader.result;
    attachThumb.src = attachedImage;
    attachPreview.hidden = false;
    chatInput.focus();
  };
  reader.readAsDataURL(file);
});

document.getElementById("btn-chat-shot").addEventListener("click", () => window.api.makeScreenshot());

document.getElementById("btn-new-chat").addEventListener("click", () => {
  if (typingBubble || streamBubble) return;
  chatStore?.newChat();
});

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (isBusy()) return;
  const image = attachedImage;
  const text = chatInput.value.trim() || (image ? "What's in this photo?" : "");
  if (!text) return;

  const bubble = addChatMessage(text, 'user');
  if (image) {
    const img = document.createElement("img");
    img.src = image;
    bubble.prepend(img);
  }

  chatInput.value = '';
  clearAttach();
  showTypingIndicator();
  updateSendBtn();
  window.api.sendMessageToAI({ text, image });
});

// текст дописывается по мере прихода
let streamBubble = null;
let streamText = "";
let streamLogEntry = null; // запись в chatLog которая обновляеться

window.api.onReplyChunk(chunk => {
  if (!streamBubble) {
    if (typingBubble) {
      //тот же элемент без пересоздания
      streamBubble = typingBubble;
      streamBubble.classList.remove('loading');
      streamBubble.innerHTML = '';
      typingBubble = null;
    } else {
      streamBubble = renderMessage("", "ai");
    }
    streamText = "";
    streamLogEntry = { role: "ai", text: "", ts: Date.now() };
    chatLog.push(streamLogEntry);
  }
  streamText += chunk;
  streamBubble.innerHTML = formatMarkdown(streamText);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  streamLogEntry.text = streamText;
  saveChatLog();
});

let replyFailed = false;

window.api.onReplyError(info => {
  replyFailed = true;
  if (typingBubble) {
    typingBubble.remove();
    typingBubble = null;
  }
  showNotice(info);
});

window.api.onReplyEnd(tail => {
  if (typingBubble) {
    typingBubble.classList.remove('loading');
    typingBubble.innerHTML = '';
    streamBubble = typingBubble;
    typingBubble = null;
  }
  if (tail) {
    if (streamBubble) {
      streamText += tail;
      streamBubble.innerHTML = formatMarkdown(streamText);
      if (!streamLogEntry) { streamLogEntry = { role: "ai", text: "", ts: Date.now() }; chatLog.push(streamLogEntry); }
      streamLogEntry.text = streamText;
    } else {
      addChatMessage(tail, "ai");
    }
  }
  saveChatLog();
  streamBubble = null;
  streamText = "";
  streamLogEntry = null;
  chatStore?.replyDone(!tail && !replyFailed); //название чата не генерирует после ошибки
  replyFailed = false;
  updateSendBtn();
});

// показать выбранный чат из истории
function showChat(messages) {
  chatLog = messages;
  chatMessages.replaceChildren();
  chatEmptyState.style.display = "";
  clearAttach();
  for (const entry of chatLog) {
    if (entry && typeof entry.text === "string" && (entry.role === "user" || entry.role === "ai")) {
      renderMessage(entry.text, entry.role);
    }
  }
}

chatStore = await createChatHistory({
  onOpen: showChat,
  isBusy: () => Boolean(typingBubble || streamBubble)
});

(() => {
  const chatPanel = document.getElementById("chat-panel");
  let dragging = false;

  chatPanel.addEventListener("mousedown", e => {
    if (e.button !== 0) return;
    if (e.target.closest("button, input, textarea, a, .chat-form")) return;
    if (e.target.closest(".chat-msg") && !e.altKey) return;
    dragging = true;
    window.api.dragStart({ x: e.screenX, y: e.screenY });
    e.preventDefault();
  });

  window.addEventListener("mousemove", e => {
    if (dragging) window.api.dragMove({ x: e.screenX, y: e.screenY });
  });

  window.addEventListener("mouseup", () => {
    if (!dragging) return;
    dragging = false;
    window.api.dragEnd();
  });
})();