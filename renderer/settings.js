const root = document.documentElement;
const panel = document.getElementById("settings-panel");

const sliders = [...panel.querySelectorAll(".s-slider")];
const toggles = [...panel.querySelectorAll(".s-toggle")];
const keyInput = document.getElementById("s-api-key");
const keyField = keyInput.closest(".s-field");
const eyeBtn = document.getElementById("s-api-eye");

// slider fill + the "1.0x" label
function paintSlider(slider) {
  const min = Number(slider.min);
  const max = Number(slider.max);
  const percent = ((Number(slider.value) - min) / (max - min)) * 100;
  slider.style.setProperty("--fill", `${percent}%`);
  slider.parentElement.querySelector(".s-val").textContent = `${Number(slider.value).toFixed(1)}×`;
}

function applySpeed(slider) {
  root.style.setProperty(`--speed-${slider.dataset.speed}`, slider.value);
}

function setToggle(btn, on) {
  btn.classList.toggle("on", on);
  btn.setAttribute("aria-checked", String(on));
}

function save(patch) {
  window.api.saveSettings(patch);
}

for (const slider of sliders) {
  slider.addEventListener("input", () => {
    paintSlider(slider);
    applySpeed(slider);
  });
  slider.addEventListener("change", () => save({ [slider.dataset.key]: Number(slider.value) }));
}

for (const btn of toggles) {
  btn.addEventListener("click", () => {
    const on = !btn.classList.contains("on");
    setToggle(btn, on);
    save({ [btn.dataset.key]: on });
  });
}

// the key is saved when the field loses focus or Enter is pressed
keyInput.addEventListener("change", () => {
  save({ apiKey: keyInput.value.trim() });
  keyField.classList.add("saved");
  setTimeout(() => keyField.classList.remove("saved"), 900);
});
keyInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") keyInput.blur();
  e.stopPropagation(); //escape inside the field must not hide the whole overlay!!!!!!!
});

eyeBtn.addEventListener("click", () => {
  const show = keyInput.type === "password";
  keyInput.type = show ? "text" : "password";
  eyeBtn.setAttribute("aria-pressed", String(show));
  eyeBtn.title = show ? "Hide key" : "Show key";
});

//hotkeys
const hotkeyBtns = [...panel.querySelectorAll(".s-hotkey")];
let recording = null;

const KEY_NAMES = {
  Space: "Space", Insert: "Insert", Delete: "Delete", Home: "Home", End: "End",
  PageUp: "PageUp", PageDown: "PageDown",
  ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right",
  Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\",
  Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Backquote: "`"
};

//раскладка не должна влиять
function keyName(code) {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return `num${code.slice(6)}`;
  if (/^F([1-9]|1\d|2[0-4])$/.test(code)) return code;
  return KEY_NAMES[code] || null;
}

function paintHotkey(btn) {
  btn.textContent = (btn.dataset.value || "").replace("CommandOrControl", "Ctrl").replaceAll("+", " + ");
}

function errorBox(btn) {
  return btn.closest(".s-row").nextElementSibling;
}

function showHotkeyError(btn, text) {
  const box = errorBox(btn);
  box.textContent = text;
  box.hidden = !text;
}

function finishRecording() {
  const btn = recording;
  recording = null;
  btn.classList.remove("recording");
  paintHotkey(btn);
  btn.blur();
}

function cancelRecording() {
  if (!recording) return;
  finishRecording();
  window.api.resumeHotkeys();
}

for (const btn of hotkeyBtns) {
  btn.addEventListener("click", () => {
    if (recording === btn) return;
    cancelRecording();
    recording = btn;
    btn.classList.add("recording");
    btn.textContent = "Press keys…";
    showHotkeyError(btn, "");
    window.api.suspendHotkeys();
  });

  btn.addEventListener("blur", () => {
    if (recording === btn) cancelRecording();
  });

  btn.addEventListener("keydown", async e => {
    if (recording !== btn) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code === "Escape") return cancelRecording();

    const key = keyName(e.code);
    if (!key) return;

    const isFunctionKey = /^F\d+$/.test(key);
    if (!e.ctrlKey && !e.altKey && !isFunctionKey) {
      showHotkeyError(btn, "Use Ctrl or Alt together with a key");
      return;
    }

    const accelerator = [
      e.ctrlKey && "CommandOrControl",
      e.altKey && "Alt",
      e.shiftKey && "Shift",
      key
    ].filter(Boolean).join("+");

    const previous = btn.dataset.value;
    btn.dataset.value = accelerator;
    showHotkeyError(btn, "");
    finishRecording();

    const result = await window.api.setHotkey(btn.dataset.key, accelerator);
    if (!result.ok) {
      btn.dataset.value = previous;
      paintHotkey(btn);
      showHotkeyError(btn, result.error);
    }
  });
}

async function init() {
  let saved = {};
  try {
    saved = await window.api.getSettings();
  } catch (err) {
    console.error("Could not load settings:", err);
  }
  keyInput.value = saved.apiKey || "";
  for (const slider of sliders) {
    const value = saved[slider.dataset.key];
    if (typeof value === "number") slider.value = value;
    paintSlider(slider);
    applySpeed(slider);
  }
  for (const btn of hotkeyBtns) {
    btn.dataset.value = saved[btn.dataset.key] || "";
    paintHotkey(btn);
  }
  for (const btn of toggles) {
    const value = saved[btn.dataset.key];
    if (typeof value === "boolean") setToggle(btn, value);
  }
}

init(); 