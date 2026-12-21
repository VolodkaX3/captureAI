// type: "error" - треугольник, "key" - сообщение, "outdated" - часы
const ICONS = {
  error: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`,
  key: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"/><path d="M12 15h.01"/><path d="M12 7v4"/></svg>`,
  outdated: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6v6l4 2"/><path d="M20 12v5"/><path d="M20 21h.01"/><path d="M21.25 8.2A10 10 0 1 0 16 21.16"/></svg>`
};

const ACTION_LABELS = {
  "open-settings": "Open Settings",
  "get-key": "Get a free key",
  "download": "Download"
};

const AUTO_HIDE_MS = 8000;

let root = null;
let current = null;
let hideTimer = null;

export function initNotices(container) {
  root = container;
}

function stopTimer() {
  clearTimeout(hideTimer);
  hideTimer = null;
}

function startTimer() {
  stopTimer();
  hideTimer = setTimeout(() => hideNotice(), AUTO_HIDE_MS);
}

export function hideNotice(instant = false) {
  stopTimer();
  const el = current;
  if (!el) return;
  current = null;
  if (instant) {
    el.remove();
    return;
  }
  el.classList.add("closing");
  el.addEventListener("animationend", () => el.remove(), { once: true });
  setTimeout(() => el.remove(), 600);
}

export function showNotice({ type = "error", title = "", text = "", actions = [] } = {}) {
  if (!root) return;
  hideNotice(true); //одновременно показывается только одно окошко

  const el = document.createElement("div");
  el.className = `notice ${ICONS[type] ? type : "error"}`;
  el.setAttribute("role", "alert");

  const icon = document.createElement("div");
  icon.className = "notice-icon";
  icon.innerHTML = ICONS[type] || ICONS.error; //константа выше, не пользовательский текст

  const body = document.createElement("div");
  body.className = "notice-body";

  const titleEl = document.createElement("div");
  titleEl.className = "notice-title";
  titleEl.textContent = title;
  body.append(titleEl);

  if (text) {
    const textEl = document.createElement("div");
    textEl.className = "notice-text";
    textEl.textContent = text;
    body.append(textEl);
  }

  const known = actions.filter(id => ACTION_LABELS[id]);
  if (known.length) {
    const row = document.createElement("div");
    row.className = "notice-actions";
    for (const id of known) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "notice-btn";
      btn.textContent = ACTION_LABELS[id];
      btn.addEventListener("click", () => {
        window.api.noticeAction(id);
        hideNotice();
      });
      row.append(btn);
    }
    body.append(row);
  }

  const close = document.createElement("button");
  close.type = "button";
  close.className = "notice-close";
  close.title = "Close";
  close.textContent = "✕";
  close.addEventListener("click", () => hideNotice());

  el.append(icon, body, close);
  root.append(el);
  current = el;

  //с кнопками окошко висит пока его не закроют, без кнопок исчезает само
  if (!known.length) {
    startTimer();
    el.addEventListener("mouseenter", stopTimer);
    el.addEventListener("mouseleave", startTimer);
  }
}