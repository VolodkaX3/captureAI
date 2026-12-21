import { formatMarkdown } from "../markdown.js";
import { initNotices, showNotice } from "../notice.js";

initNotices(document.body);

const additionalBtn = document.getElementById("additional-btn");
const additionalMenu = document.getElementById("additional-menu");
const downloadBtn = document.getElementById("download-btn");

const OPTIONS_KEY = "aiPanelOptions";

const menuItems = [
    { label: "New chat", action: startNewChat },
    { key: "short", label: "Short answers", checked: false },
    { key: "steps", label: "Step by step", checked: false },
    { key: "simple", label: "Simple words", checked: false },
    { key: "codeOnly", label: "Code only", checked: false },
    { key: "myLang", label: "Reply in my language", checked: false },
    { key: "autoAttach", label: "Auto-attach selection", checked: false },
    { key: "autoCopy", label: "Auto-copy answer", checked: false },
    { key: "smart", label: "Smart model", checked: false }
];

const CONFLICTS = {
    short: ["steps"],
    steps: ["short", "codeOnly"],
    simple: ["codeOnly"],
    codeOnly: ["steps", "simple"]
};

const CHECK_SVG =
    '<svg class="check" viewBox="0 0 24 24">' +
    '<path d="M4 12.5l5 5L20 6.5"></path>' +
    '</svg>';

try {
    const saved = JSON.parse(localStorage.getItem(OPTIONS_KEY)) || {};
    menuItems.forEach(item => {
        if (item.key && typeof saved[item.key] === "boolean") item.checked = saved[item.key];
    });
} catch (err) {
    console.error("Could not load options:", err);
}

function getOptions() {
    return Object.fromEntries(menuItems.filter(i => i.key).map(i => [i.key, i.checked]));
}

function toggleOption(item) {
    item.checked = !item.checked;
    if (item.checked) {
        menuItems.forEach(other => {
            if (CONFLICTS[item.key]?.includes(other.key)) other.checked = false;
        });
    }
    try {
        localStorage.setItem(OPTIONS_KEY, JSON.stringify(getOptions()));
    } catch (err) {
        console.error("Could not save options:", err);
    }
    renderMenu();
    if (item.key === "autoAttach" && item.checked) applyAutoAttach();
}

function renderMenu() {
    additionalMenu.innerHTML = "";
    menuItems.forEach(item => {
        const el = document.createElement("div");
        el.className = "menu-item" + (item.checked ? " checked" : "");
        el.innerHTML = CHECK_SVG + '<span class="label"></span>';
        el.querySelector(".label").textContent = item.label;
        el.addEventListener("click", e => {
            e.stopPropagation();
            if (!item.action) return toggleOption(item);
            setMenuOpen(false);
            item.action();
        });
        additionalMenu.appendChild(el);
    });
}

function startNewChat() {
    if (replyBubble) return;
    window.api.newChat();
    chatMessages.innerHTML = "";
    chatInput.value = "";
    replyText = "";
    setAttach(null);
    applyAutoAttach();
}

async function applyAutoAttach() {
    if (!getOptions().autoAttach || attachedImage || chatMessages.children.length) return;
    const image = await window.api.getSelectionImage();
    if (image) setAttach(image);
}

function setMenuOpen(open) {
    additionalMenu.hidden = !open;
    additionalBtn.classList.toggle("open", open);
}

renderMenu();

additionalBtn.addEventListener("click", e => {
    e.stopPropagation();
    setMenuOpen(additionalMenu.hidden);
});

//клик мимо меню закрывает его
document.addEventListener("pointerdown", e => {
    if (additionalMenu.hidden) return;
    if (e.target.closest(".menu, #additional-btn")) return;
    setMenuOpen(false);
});

document.getElementById("close-btn").addEventListener("click", () => window.api.aiPanelClose());

// Esc закрывает меню, а потом панель
document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if (!quickMenu.hidden) setQuickMenuOpen(false);
    else if (!additionalMenu.hidden) setMenuOpen(false);
    else window.api.aiPanelClose();
});

// фото из выделения -> в поле ввода
const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-input");
const chatMessages = document.getElementById("chat-messages");
const sendBtn = chatForm.querySelector(".chat-send-btn");
const attachPreview = document.getElementById("attach-preview");
const attachThumb = document.getElementById("attach-thumb");
let attachedImage = null; // data URL

function setAttach(image) {
    attachedImage = image;
    if (image) attachThumb.src = image;
    else attachThumb.removeAttribute("src");
    attachPreview.hidden = !image;
}

downloadBtn.addEventListener("click", async () => {
    const image = await window.api.getSelectionImage();
    if (!image) return;
    setAttach(image);
    chatInput.focus();
});

document.getElementById("attach-remove").addEventListener("click", () => setAttach(null));

// чат
let replyBubble = null; // пузырь ответа, пока он печатается
let replyText = "";
let replyFailed = false;

function addBubble(role) {
    const bubble = document.createElement("div");
    bubble.className = `chat-msg ${role}`;
    chatMessages.appendChild(bubble);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return bubble;
}

function sendToAI(prompt, image, shownText = prompt) {
    const bubble = addBubble("user");
    bubble.textContent = shownText;
    if (image) {
        const img = document.createElement("img");
        img.src = image;
        bubble.prepend(img);
    }

    chatInput.value = "";
    setAttach(null);

    replyText = "";
    replyBubble = addBubble("ai loading");
    replyBubble.innerHTML = '<div class="typing-dots"><span></span><span></span><span></span></div>';
    setBusy(true);
    replyFailed = false;
    window.api.sendMessageToAI({ text: prompt, image, ...getOptions() });
}

chatForm.addEventListener("submit", e => {
    e.preventDefault();
    if (replyBubble) return;
    const image = attachedImage;
    const text = chatInput.value.trim() || (image ? "What's in this photo?" : "");
    if (!text) return;
    sendToAI(text, image);
});

const TRANSLATE_TO = "English";
const quickActions = [
    { label: "Explain",   icon: "", prompt: "Explain what is shown in this screenshot. Be clear and concise." },
    { label: "Translate", icon: "", prompt: `Extract all text from this screenshot and translate it into ${TRANSLATE_TO}. Keep the original structure.` },
    { label: "Summarize", icon: "", prompt: "Summarize the content of this screenshot in a few short bullet points." },
    { label: "Solve",     icon: "", prompt: "Solve the task or answer the question shown in this screenshot. Show brief steps, then the final answer." },
    { label: "Fix code",  icon: "", prompt: "Find bugs in the code shown in this screenshot. Briefly explain each problem and give the corrected code." }
];

const quickBtn = document.getElementById("quick-btn");
const quickMenu = document.getElementById("quick-menu");
let quickIndex = 0;

quickActions.forEach((action, i) => {
    const el = document.createElement("div");
    el.className = "menu-item quick-item";
    if (action.icon) {
        const img = document.createElement("img");
        img.src = action.icon;
        img.alt = "";
        el.appendChild(img);
    }
    const label = document.createElement("span");
    label.className = "label";
    label.textContent = action.label;
    el.appendChild(label);

    el.addEventListener("mouseenter", () => highlightQuick(i));
    el.addEventListener("click", () => {
        setQuickMenuOpen(false);
        runQuickAction(action);
    });
    quickMenu.appendChild(el);
});

function highlightQuick(i) {
    quickIndex = (i + quickActions.length) % quickActions.length;
    [...quickMenu.children].forEach((el, j) => el.classList.toggle("active", j === quickIndex));
}

function setQuickMenuOpen(open) {
    quickMenu.hidden = !open;
    quickBtn.classList.toggle("open", open);
    if (open) {
        setMenuOpen(false);
        highlightQuick(0);
    }
}

quickBtn.addEventListener("click", e => {
    e.stopPropagation();
    setQuickMenuOpen(quickMenu.hidden);
});

document.addEventListener("pointerdown", e => {
    if (quickMenu.hidden) return;
    if (e.target.closest("#quick-menu, #quick-btn")) return;
    setQuickMenuOpen(false);
});

document.addEventListener("keydown", e => {
    if (quickMenu.hidden) return;
    if (e.key === "ArrowDown") highlightQuick(quickIndex + 1);
    else if (e.key === "ArrowUp") highlightQuick(quickIndex - 1);
    else if (e.key === "Enter") {
        setQuickMenuOpen(false);
        runQuickAction(quickActions[quickIndex]);
    } else return;
    e.preventDefault();
});

async function runQuickAction(action) {
    if (replyBubble) return;
    const image = attachedImage || await window.api.getSelectionImage();
    if (!image) return;
    const note = chatInput.value.trim();
    const prompt = note ? `${action.prompt}\n\nAdditional instruction: ${note}` : action.prompt;
    sendToAI(prompt, image, note ? `${action.label}: ${note}` : action.label);
}

function setBusy(busy) {
    sendBtn.disabled = busy;
    quickBtn.disabled = busy;
    if (busy) setQuickMenuOpen(false);
}

function showReply(chunk) {
    if (!replyBubble) return;
    replyText += chunk;
    replyBubble.classList.remove("loading");
    replyBubble.innerHTML = formatMarkdown(replyText);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

window.api.onReplyChunk(showReply);
window.api.onReplyError(info => {
    replyFailed = true;
    if (replyBubble && !replyText) replyBubble.remove();
    showNotice(info);
});

window.api.onReplyEnd(tail => {
    showReply(tail || "");
    replyBubble = null;
    setBusy(false);
    if (getOptions().autoCopy && !replyFailed && replyText) {
        navigator.clipboard.writeText(replyText).catch(err => console.error("Could not copy:", err));
    }
});

chatMessages.addEventListener("click", async e => {
    const btn = e.target.closest(".code-copy");
    if (!btn) return;
    await navigator.clipboard.writeText(btn.closest(".code-block").querySelector("code").textContent);
    btn.textContent = "Copied";
    setTimeout(() => (btn.textContent = "Copy"), 1200);
});

applyAutoAttach();