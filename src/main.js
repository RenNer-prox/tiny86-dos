import { TinyDOS } from "./dos.js";
import { REGISTER_NAMES } from "./cpu.js";

const screen = document.querySelector("#screen");
const form = document.querySelector("#command-form");
const input = document.querySelector("#command");
let machine = null;

function renderRegisters() {
  const panel = document.querySelector("#registers");
  if (!panel || !machine?.cpu) return;
  panel.replaceChildren();

  for (const name of REGISTER_NAMES) {
    const value = machine.cpu.r[name];
    const item = document.createElement("div");
    item.className = "reg";

    const number = document.createElement("b");
    number.textContent = Number(value ?? 0).toString(16).toUpperCase().padStart(4, "0");

    const label = document.createElement("span");
    label.textContent = name;

    item.append(number, label);
    panel.append(item);
  }
}

function output(text) {
  if (!screen) return;
  if (text === "\x1b[CLEAR]") {
    screen.textContent = "";
  } else {
    screen.textContent += String(text);
  }
  screen.scrollTop = screen.scrollHeight;
  renderRegisters();
}

function start() {
  machine = new TinyDOS({ output });
  const total = document.querySelector("#ram-total");
  const used = document.querySelector("#ram-used");
  const state = document.querySelector("#machine-state");

  if (total) total.textContent = "1 MiB";
  if (used) used.textContent = (machine.used ?? 0) + " B";
  if (state) state.textContent = "RUNNING";

  renderRegisters();
  return machine;
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const commandLine = input.value;
  input.value = "";
  output(commandLine + "\n");

  try {
    const activeMachine = machine;
    if (!activeMachine || typeof activeMachine.command !== "function") {
      throw new Error("DOS command handler is not initialized. Press Reboot and try again.");
    }
    activeMachine.command(commandLine);
  } catch (error) {
    output("ERROR: " + (error?.message || String(error)) + "\n");
    machine?.prompt?.();
  }

  renderRegisters();
});

document.querySelector("#reset")?.addEventListener("click", () => {
  if (screen) screen.textContent = "";
  start();
  input.focus();
});

start();
input?.focus();
