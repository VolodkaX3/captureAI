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
  for (const btn of toggles) {
    const value = saved[btn.dataset.key];
    if (typeof value === "boolean") setToggle(btn, value);
  }
}

init(); 