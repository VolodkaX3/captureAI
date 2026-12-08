const stub = letter => "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">` +
  `<rect x="1" y="1" width="18" height="18" rx="5" fill="none" stroke="#9b98d9" stroke-dasharray="3 2"/>` +
  `<text x="10" y="14" font-size="11" font-family="sans-serif" text-anchor="middle" fill="#9b98d9">${letter}</text></svg>`
);

// превращает SVG-код в картинку которую понимает <img src>
const svg = markup => "data:image/svg+xml," + encodeURIComponent(markup);

const ICONS = {
  history: svg(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#474486" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 15.5v1.7l1 .625"/><path d="M8.512 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v1.516"/><circle cx="17" cy="17" r="5"/></svg>`),
  pin: svg(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#9b98d9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-pin preview-icon"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`),
  more: svg(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#9b98d9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-ellipsis preview-icon"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>`),
  delete: svg(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#9b98d9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-trash preview-icon"><path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`),
  rename: svg(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#9b98d9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-pencil-line preview-icon"><path d="M13 21h8"/><path d="m15 5 4 4"/><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/></svg>`),
  archive: svg(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#9b98d9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-archive preview-icon"><rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>`)
};

const MAX_MESSAGES = 60;   // сколько сообщений хранить в одном чате
const MAX_PULL = 70;       // насколько px тянется конец списка

export async function createChatHistory({ onOpen, isBusy }) {
  const $ = id => document.getElementById(id);
  const panel = $("history-panel");
  const body = $("history-body");
  const scroller = $("history-scroll");
  const list = $("history-list");
  const label = $("history-label");
  const archiveToggle = $("history-archived");
  const menu = $("history-menu");
  const toggleBtn = $("btn-history");

  toggleBtn.querySelector("img").src = ICONS.history;
  menu.querySelectorAll("button").forEach(b => b.querySelector("img").src = ICONS[b.dataset.action]);

  // ---------- data ----------
  let chats = [];
  let activeId = null;
  try {
    const data = await window.api.loadChatHistory();
    chats = data.chats || [];
    activeId = data.activeId;
    if (!data.manualOrder) chats.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    console.warn("Cannot load chat history:", err);
  }

  const emptyChat = () => ({
    id: crypto.randomUUID(), title: "", titleSource: null,
    pinned: false, archived: false, updatedAt: Date.now(), messages: []
  });
  let current = chats.find(c => c.id === activeId) || emptyChat();

  let saveTimer = null;
  function writeNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    window.api.saveChatHistory({
      activeId: current.id,
      manualOrder: true,
      chats: chats.map(c => ({ ...c, messages: c.messages.slice(-MAX_MESSAGES) }))
    });
  }
  // при стриминге ответа не пишется файл на каждый кусок
  function persist() {
    if (!saveTimer) saveTimer = setTimeout(writeNow, 300);
  }
  window.addEventListener("beforeunload", writeNow);

  // временное название из первого сообщения
  function tempTitle(text) {
    const clean = text.replace(/\s+/g, " ").trim();
    return clean.length > 28 ? clean.slice(0, 28).trim() + "…" : clean || "New chat";
  }

  // вызываеться из overlay.js после каждого изменения сообщений
  function save() {
    if (!current.messages.length) return;
    const isNew = !chats.includes(current);
    if (isNew) chats.unshift(current);
    if (!current.titleSource) {
      const first = current.messages.find(m => m.role === "user");
      current.title = tempTitle(first ? first.text : "");
      current.titleSource = "temp";
    }
    const last = current.messages[current.messages.length - 1];
    current.updatedAt = last.ts;
    if (isNew) render();
    persist();
  }

  // ИИ придумывает название после первого удачного ответа
  async function replyDone(ok) {
    render();
    const chat = current;
    if (!ok || chat.titleSource !== "temp") return;
    const user = chat.messages.find(m => m.role === "user");
    const reply = chat.messages.find(m => m.role === "ai");
    if (!user || !reply) return;
    const title = await window.api.generateChatTitle({ user: user.text, reply: reply.text });
    if (!title || chat.titleSource !== "temp" || !chats.includes(chat)) return;
    chat.title = title;
    chat.titleSource = "ai";
    render();
    persist();
  }

  function activate(chat) {
    current = chat;
    onOpen(current.messages);
    window.api.setChatContext(current.messages.map(({ role, text }) => ({ role, text })));
    render();
    persist();
  }

  function newChat() {
    if (current.messages.length) activate(emptyChat());
    else activate(current);
  }

  // ---------- list ----------
  let showArchived = false;
  let renamingId = null;

  function iconButton(name, title, onClick) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `history-icon ${name}`;
    btn.title = title;
    const img = document.createElement("img");
    img.src = ICONS[name];
    img.alt = title;
    btn.append(img);
    btn.addEventListener("click", e => { e.stopPropagation(); onClick(btn); });
    return btn;
  }

  function renameField(chat) {
    const input = document.createElement("input");
    input.className = "history-rename";
    input.value = chat.title;
    input.maxLength = 60;
    let done = false;
    const finish = apply => {
      if (done) return;
      done = true;
      renamingId = null;
      const value = input.value.trim();
      if (apply && value && value !== chat.title) {
        chat.title = value;
        chat.titleSource = "user";
        persist();
      }
      render();
    };
    input.addEventListener("click", e => e.stopPropagation());
    input.addEventListener("keydown", e => {
      e.stopPropagation();
      if (e.key === "Enter") finish(true);
      if (e.key === "Escape") finish(false);
    });
    input.addEventListener("blur", () => finish(true));
    return input;
  }
  
  let suppressClick = false;

  function startDrag(e, item) {
    if (e.button !== 0 || e.target.closest("button, input")) return;
    const items = [...list.children];
    const from = items.indexOf(item);
    const rowH = item.offsetHeight;
    const group = items.map((el, i) => el.classList.contains("pinned") === item.classList.contains("pinned") ? i : -1).filter(i => i >= 0);
    const lo = group[0];
    const hi = group[group.length - 1];
    const startY = e.clientY;
    const startScroll = scroller.scrollTop;
    let dragging = false;
    let to = from;
    item.setPointerCapture(e.pointerId);

    function onMove(ev) {
      const dy = ev.clientY - startY + (scroller.scrollTop - startScroll);
      if (!dragging) {
        if (Math.abs(dy) < 5) return;
        dragging = true;
        closeMenu();
        list.classList.add("sorting");
        item.classList.add("dragging");
      }
      const clamped = Math.max((lo - from) * rowH, Math.min((hi - from) * rowH, dy));
      item.style.transform = `translateY(${clamped}px)`;
      to = Math.max(lo, Math.min(hi, from + Math.round(clamped / rowH)));
      items.forEach((el, i) => {
        if (el === item) return;
        let shift = 0;
        if (from < to && i > from && i <= to) shift = -rowH;
        if (from > to && i >= to && i < from) shift = rowH;
        el.style.transform = shift ? `translateY(${shift}px)` : "";
      });
    }

    function onEnd() {
      item.removeEventListener("pointermove", onMove);
      item.removeEventListener("pointerup", onEnd);
      item.removeEventListener("pointercancel", onEnd);
      if (!dragging) return;
      suppressClick = true;
      setTimeout(() => (suppressClick = false), 0);
      if (to !== from) {
        const ids = items.map(el => el.dataset.id);
        ids.splice(to, 0, ids.splice(from, 1)[0]);
        const byId = new Map(chats.map(c => [c.id, c]));
        const slots = chats.map((c, i) => i).filter(i => chats[i].archived === showArchived);
        slots.forEach((slot, k) => (chats[slot] = byId.get(ids[k])));
        persist();
      }
      list.classList.remove("sorting");
      render();
    }

    item.addEventListener("pointermove", onMove);
    item.addEventListener("pointerup", onEnd);
    item.addEventListener("pointercancel", onEnd);
  }

  function row(chat) {
    const item = document.createElement("li");
    item.className = "history-item";
    item.classList.toggle("active", chat === current);
    item.classList.toggle("pinned", chat.pinned);
    item.dataset.id = chat.id;

    if (chat.id === renamingId) {
      item.append(renameField(chat));
      return item;
    }

    const title = document.createElement("span");
    title.className = "history-title";
    title.textContent = chat.title;
    title.title = chat.title;

    item.append(
      title,
      iconButton("pin", chat.pinned ? "Unpin" : "Pin", () => {
        chat.pinned = !chat.pinned;
        closeMenu();
        render();
        persist();
      }),
      iconButton("more", "More", btn => openMenu(chat, btn))
    );
    item.addEventListener("click", () => {
      if (suppressClick) return;
      closeMenu();
      if (!isBusy() && chat !== current) activate(chat);
    });
    item.addEventListener("pointerdown", e => startDrag(e, item));
    return item;
  }

  function render() {
    // не пересоздается список пока юзер печатает новое название
    if (list.querySelector(".history-rename") && renamingId) return;

    const archivedCount = chats.filter(c => c.archived).length;
    if (!archivedCount) showArchived = false;

    const visible = chats
      .filter(c => c.archived === showArchived)
      .sort((a, b) => b.pinned - a.pinned);

    label.textContent = showArchived ? "Archived" : "Recent";
    archiveToggle.hidden = !archivedCount;
    archiveToggle.textContent = showArchived ? "← Back to recent" : `Archived (${archivedCount})`;
    list.replaceChildren(...visible.map(row));

    const input = list.querySelector(".history-rename");
    if (input) { input.focus(); input.select(); }
  }

  archiveToggle.addEventListener("click", () => {
    showArchived = !showArchived;
    closeMenu();
    render();
  });

  // ---------- three dots menu ----------
  let menuChat = null;
  const deleteBtn = menu.querySelector('[data-action="delete"]');
  const archiveBtn = menu.querySelector('[data-action="archive"]');

  function closeMenu() {
    menu.hidden = true;
    menuChat = null;
    deleteBtn.classList.remove("confirm");
    deleteBtn.title = "Delete";
  }

  function openMenu(chat, anchor) {
    if (menuChat === chat) return closeMenu();
    closeMenu();
    menuChat = chat;
    archiveBtn.title = chat.archived ? "Unarchive" : "Archive";
    menu.hidden = false;
    const a = anchor.getBoundingClientRect();
    const top = Math.min(a.top - 6, window.innerHeight - menu.offsetHeight - 4);
    menu.style.left = `${a.right + 6}px`;
    menu.style.top = `${Math.max(4, top)}px`;
  }

  menu.addEventListener("click", e => {
    const btn = e.target.closest("button");
    if (!btn || !menuChat) return;
    e.stopPropagation();
    const chat = menuChat;
    const action = btn.dataset.action;
    // нельзя убрать чат в который сейчас пишеться ответ
    const locked = chat === current && isBusy();

    if (action === "rename") {
      renamingId = chat.id;
      closeMenu();
      render();
    } else if (action === "archive") {
      if (locked) return closeMenu();
      chat.archived = !chat.archived;
      chat.pinned = false;
      closeMenu();
      if (chat.archived && chat === current) activate(emptyChat());
      else { render(); persist(); }
    } else if (action === "delete") {
      if (locked) return closeMenu();
      // первый клик подсвечивает красным второй удаляет
      if (!btn.classList.contains("confirm")) {
        btn.classList.add("confirm");
        btn.title = "Click again to delete";
        return;
      }
      chats = chats.filter(c => c !== chat);
      closeMenu();
      if (chat === current) activate(emptyChat());
      else { render(); persist(); }
    }
  });

  document.addEventListener("click", closeMenu);
  scroller.addEventListener("scroll", closeMenu);

  // ---------- rubber band at the end ----------
  let pull = 0;
  let releaseTimer = null;
  let wasAtEnd = true;

  const atEnd = () => scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;

  function setPull(value, smooth) {
    pull = Math.max(0, Math.min(MAX_PULL, value));
    body.classList.toggle("springing", smooth);
    body.style.setProperty("--pull", `${pull}px`);
    body.style.setProperty("--reveal", Math.min(1, pull / (MAX_PULL * 0.6)));
  }

  function releaseLater(ms) {
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(() => setPull(0, true), ms);
  }

  scroller.addEventListener("wheel", e => {
    const down = e.deltaY > 0;
    if (!(pull > 0 || (down && atEnd()))) return;
    e.preventDefault();
    closeMenu();
    // чем сильнее оттянуто тем туже тянется
    const resistance = down ? 0.45 * (1 - pull / (MAX_PULL * 1.15)) : 0.5;
    setPull(pull + e.deltaY * resistance, false);
    releaseLater(450);
  }, { passive: false });

  // если дотащил до конца мышкой за скроллбар
  scroller.addEventListener("scroll", () => {
    const end = atEnd();
    if (end && !wasAtEnd && pull === 0) {
      setPull(MAX_PULL * 0.6, true);
      releaseLater(600);
    }
    wasAtEnd = end;
  });

  // ---------- open / close panel ----------
  let isOpen = false;

  function open() {
    isOpen = true;
    panel.classList.remove("hidden", "closing");
    panel.classList.add("opening");
    render();
    wasAtEnd = atEnd();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    closeMenu();
    panel.classList.remove("opening");
    panel.classList.add("closing");
  }

  panel.addEventListener("animationend", e => {
    if (e.animationName !== "settings-close") return;
    panel.classList.add("hidden");
    panel.classList.remove("closing");
  });

  toggleBtn.addEventListener("click", () => (isOpen ? close() : open()));

  activate(current);

  return { save, newChat, replyDone, close };
}