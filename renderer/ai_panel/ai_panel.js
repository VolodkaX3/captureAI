import { formatMarkdown } from "../markdown.js";

const additionalBtn = document.getElementById("additional-btn");
const additionalMenu = document.getElementById("additional-menu");
const downloadBtn = document.getElementById("download-btn");

const menuItems = [
    { label: "Item One", checked: true },
    { label: "Item Two", checked: false },
    { label: "Item Three", checked: true },
    { label: "Item Four", checked: false },
    { label: "Item Five", checked: false },
    { label: "Item Six", checked: true },
    { label: "Item Seven", checked: false },
    { label: "Item Eight", checked: true },
    { label: "Item Nine", checked: true }
];

const CHECK_SVG =
    '<svg class="check" viewBox="0 0 24 24">' +
    '<path d="M4 12.5l5 5L20 6.5"></path>' +
    '</svg>';

function renderMenu() {
    additionalMenu.innerHTML = "";
    menuItems.forEach(item => {
        const el = document.createElement("div");
        el.className = "menu-item" + (item.checked ? " checked" : "");
        el.innerHTML = CHECK_SVG + '<span class="label"></span>';
        el.querySelector(".label").textContent = item.label;
        el.addEventListener("click", () => {
            item.checked = !item.checked;
            el.classList.toggle("checked", item.checked);
        });
        additionalMenu.appendChild(el);
    });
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
    if (!additionalMenu.hidden) setMenuOpen(false);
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

function addBubble(role) {
    const bubble = document.createElement("div");
    bubble.className = `chat-msg ${role}`;
    chatMessages.appendChild(bubble);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return bubble;
}

chatForm.addEventListener("submit", e => {
    e.preventDefault();
    if (replyBubble) return; // ждём конца прошлого ответа
    const image = attachedImage;
    const text = chatInput.value.trim() || (image ? "What's in this photo?" : "");
    if (!text) return;

    const bubble = addBubble("user");
    bubble.textContent = text;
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
    sendBtn.disabled = true;
    window.api.sendMessageToAI({ text, image });
});

function showReply(chunk) {
    if (!replyBubble) return;
    replyText += chunk;
    replyBubble.classList.remove("loading");
    replyBubble.innerHTML = formatMarkdown(replyText);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

window.api.onReplyChunk(showReply);

window.api.onReplyEnd(tail => {
    showReply(tail || "");
    replyBubble = null;
    sendBtn.disabled = false;
});

chatMessages.addEventListener("click", async e => {
    const btn = e.target.closest(".code-copy");
    if (!btn) return;
    await navigator.clipboard.writeText(btn.closest(".code-block").querySelector("code").textContent);
    btn.textContent = "Copied";
    setTimeout(() => (btn.textContent = "Copy"), 1200);
});