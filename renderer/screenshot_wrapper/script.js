window.api.onScreenshotCapture(data => {
    document.querySelector("#bg").src = data;
})

const bg = document.querySelector("#bg");
const selection = document.querySelector("#selection");
const clickWrapper = document.querySelector("#clickWrapper");

//из index.html
const selectionPanel = document.querySelector("#selection-panel");

const minSizeX = 20;
const minSizeY = 20;

let isMouseDown = false;

let startX = 0;
let startY = 0;
let endX = 100;
let endY = 100;

function endSelection() {
    isMouseDown = false;
    let invertX = false;
    let invertY = false;
    if (startX > endX) {
        [startX, endX] = [endX, startX];
        invertX = true;
    }
    if (startY > endY) {
        [startY, endY] = [endY, startY];
        invertY = true;
    }
    if (endX - startX < minSizeX) {
        if (startX + minSizeX> bg.offsetWidth) {
            startX = bg.offsetWidth - minSizeX;
            endX = bg.offsetWidth;
        } else if (endX - minSizeX< 0) {
            startX = 0;
            endX = minSizeX;
        } else {
            if (invertX) startX = endX - minSizeX;
            else endX = startX + minSizeX;
        }
        selection.style.width = `${Math.abs(startX - endX)}px`;
        selection.style.left = `${startX}px`;
    }
    if (endY - startY < minSizeY) {
        if (startY + minSizeY > bg.offsetHeight) {
            startY = bg.offsetHeight - minSizeY;
            endY = bg.offsetHeight;
        } else if (endY - minSizeY < 0) {
            startY = 0;
            endY = minSizeY;
        } else {
            if (invertY) startY = endY - minSizeY;
            else endY = startY + minSizeY;
        }
        selection.style.height = `${Math.abs(startY - endY)}px`;
        selection.style.top = `${startY}px`;
    }
    selectionPanel.classList.remove("hidden");
    window.api.cutSelection(selectionRect());
}

function selectionRect() {
    return {
        x: Math.min(startX, endX),
        y: Math.min(startY, endY),
        width: Math.abs(endX - startX),
        height: Math.abs(endY - startY),
        viewW: bg.offsetWidth,
        viewH: bg.offsetHeight
    };
}

clickWrapper.addEventListener("mousedown", event => {
    
    cutBtn?.classList.remove("active");
    resetTextCopy();

    selectionPanel.classList.add("hidden");
    const x = Math.min(event.clientX, bg.offsetWidth);
    const y = Math.min(event.clientY, bg.offsetHeight);
    if (isMouseDown) {
        endX = x;
        endY = y;
        endSelection();
        return;
    }
    selection.style.left = `${x}px`;
    selection.style.top = `${y}px`;
    selection.style.width = "0px";
    selection.style.height = "0px";
    startX = x;
    startY = y;
    isMouseDown = true;
})

clickWrapper.addEventListener("mousemove", event => {
    if (!isMouseDown) return;
    const x = Math.min(event.clientX, bg.offsetWidth);
    const y = Math.min(event.clientY, bg.offsetHeight);
    selection.style.width = `${Math.abs(startX - x)}px`;
    selection.style.height = `${Math.abs(startY - y)}px`;
    selection.style.left = `${Math.min(x, startX)}px`;
    selection.style.top = `${Math.min(y, startY)}px`;
})

clickWrapper.addEventListener("mouseup", event => {
    const x = Math.min(event.clientX, bg.offsetWidth);
    const y = Math.min(event.clientY, bg.offsetHeight);
    endX = x;
    endY = y;
    endSelection();
})

const cutBtn = document.querySelector("#cut-btn");

cutBtn.addEventListener("click", async () => {
    const png = await window.api.cutSelection(selectionRect());
    if (!png) return;

    try {
        const blob = new Blob([png], { type: "image/png" });
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        cutBtn.classList.add("active");
    } catch (err) {
        console.error("Error width copy:", err);
    }
});

document.querySelector("#search-btn").addEventListener("click", () => {
    const GAP = 12;
    const SIDE_PANEL_W = 64;
    const PANEL_W = 320;
    const r = selection.getBoundingClientRect();
    const border = (window.outerWidth - window.innerWidth) / 2;
    const contentX = window.screenX + border;
    const contentY = window.screenY + (window.outerHeight - window.innerHeight - border);
    let x = contentX + r.right + GAP + SIDE_PANEL_W + GAP;
    if (x + PANEL_W > window.screen.width - GAP) x = contentX + r.left - GAP - PANEL_W;
    window.api.toggleAiPanel({ x, y: contentY + r.top });
});

//copytext
const textBtn = document.querySelector("#text-btn");
const textCard = document.querySelector("#text-card");
const textOutput = document.querySelector("#text-output");
const copyBtn = document.querySelector("#text-copy");
const statusBox = document.querySelector("#status");

const CHECK_ICON = '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>';

let textRequest = 0;
let statusTimer = null;
let closeTimer = null;

function showStatus(message, { loading = false, ok = false } = {}) {
    clearTimeout(statusTimer);
    statusBox.innerHTML = loading ? '<span class="dots"><i></i><i></i><i></i></span>' : ok ? CHECK_ICON : "";
    const label = document.createElement("span");
    label.textContent = message;
    statusBox.append(label);
    statusBox.className = ok ? "ok" : "";

    const b = textBtn.getBoundingClientRect();
    const panel = selectionPanel.getBoundingClientRect();
    let left = panel.right + 8;
    if (left + statusBox.offsetWidth > window.innerWidth) left = panel.left - statusBox.offsetWidth - 8;
    statusBox.style.left = `${Math.max(8, left)}px`;
    statusBox.style.top = `${b.top + (b.height - statusBox.offsetHeight) / 2}px`;

    if (!loading) statusTimer = setTimeout(hideStatus, ok ? 1500 : 4000);
}

function hideStatus() {
    clearTimeout(statusTimer);
    statusBox.className = "hidden";
}

function closeTextCard() {
    clearTimeout(closeTimer);
    textCard.classList.add("hidden");
    copyBtn.classList.remove("done");
}

function resetTextCopy() {
    textRequest++;
    textBtn.classList.remove("busy");
    closeTextCard();
    hideStatus();
}

function showTextCard(text) {
    textOutput.value = text;
    textCard.classList.remove("hidden");
    textOutput.scrollTop = 0;
    const r = selection.getBoundingClientRect();
    const GAP = 10;
    const panelBottom = selectionPanel.getBoundingClientRect().bottom;
    let top = Math.max(r.bottom, panelBottom) + GAP;
    if (top + textCard.offsetHeight > window.innerHeight) top = r.top - textCard.offsetHeight - GAP;
    const left = Math.min(r.left, window.innerWidth - textCard.offsetWidth - GAP);
    textCard.style.top = `${Math.max(GAP, top)}px`;
    textCard.style.left = `${Math.max(GAP, left)}px`;
}

textBtn.addEventListener("click", async () => {
    if (textBtn.classList.contains("busy")) return;
    const request = ++textRequest;
    textBtn.classList.add("busy");
    closeTextCard();
    showStatus("Reading text", { loading: true });

    try {
        const png = await window.api.cutSelection(selectionRect());
        const result = png ? await window.api.extractText() : null;
        if (request !== textRequest) return;

        if (!result) showStatus("Could not read this area");
        else if (result.error) showStatus(`${result.error.title}. ${result.error.text}`);
        else if (!result.text) showStatus("No text found");
        else if (result.preview) {
            hideStatus();
            showTextCard(result.text);
        } else {
            window.api.copyText(result.text);
            showStatus("Copied", { ok: true });
        }
    } catch (err) {
        console.error("Error in copying text:", err);
        if (request === textRequest) showStatus("Something went wrong");
    } finally {
        if (request === textRequest) textBtn.classList.remove("busy");
    }
});

copyBtn.addEventListener("click", () => {
    window.api.copyText(textOutput.value);
    copyBtn.classList.add("done");
    clearTimeout(closeTimer);
    closeTimer = setTimeout(closeTextCard, 800);
});

document.querySelector("#text-close").addEventListener("click", closeTextCard);

document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
//First, the card with the text closes, and then the window itself closes.
    if (textCard.classList.contains("hidden")) window.close();
    else closeTextCard();
});