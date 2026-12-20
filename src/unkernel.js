const $ = (id) => document.getElementById(id);
const platform = $("platform"), linuxOptions = $("linux-options");
const distro = $("distro"), memory = $("memory"), memoryValue = $("memory-value");
const startButton = $("start"), stopButton = $("stop"), machineBox = $("machine-box");
const emptyState = $("empty-state"), statusText = $("status-text"), statusDot = $("status-dot");
const chip = $("machine-chip"), caption = $("machine-caption"), toast = $("toast");
const machinePanel = document.querySelector(".machine-panel"), exitGuest = $("exit-guest"), stopGuest = $("stop-guest"), fullscreenButton = $("enter-fullscreen");
let vm = null, macFrame = null, starting = false, toastTimer;
const encoder = new TextEncoder();
function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3600);
}
function status(state, label) {
  statusText.textContent = label;
  statusDot.style.background = state === "live" ? "var(--lime)" : state === "busy" ? "#e4b45c" : "#697587";
  statusDot.style.boxShadow = state === "live" ? "0 0 12px #c5f36688" : "none";
  chip.textContent = state === "live" ? "RUNNING" : state === "busy" ? "STARTING" : "OFFLINE";
  chip.classList.toggle("live", state === "live");
}
memory.addEventListener("input", () => memoryValue.textContent = Number(memory.value).toLocaleString() + " MiB");
function updatePlatform() {
  const isMac = platform.value === "mac";
  linuxOptions.hidden = isMac;
  document.body.classList.toggle("mac-mode", isMac);
  $("machine-hint").textContent = isMac ? "Classic Mac OS 7.1 runs in the embedded Infinite Mac emulator." : "Linux memory is a requested guest limit, not a guarantee. Actual limits depend on your browser and device.";
  startButton.innerHTML = isMac ? "▶ Boot Classic Mac OS <b>↗</b>" : "▶ Boot Linux <b>↗</b>";
}
platform.addEventListener("change", updatePlatform);
updatePlatform();
function compatible() {
  return typeof WebAssembly === "object" && typeof WebAssembly.Suspending === "function";
}
function renderDiagnostics() {
  const root = $("diagnostics");
  if (!root) return;
  const wasm = typeof WebAssembly === "object";
  const jspi = wasm && typeof WebAssembly.Suspending === "function";
  const secure = window.isSecureContext === true;
  const fullscreen = Boolean(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  const checks = [
    ["WebAssembly", wasm, wasm ? "Available" : "Not available in this browser"],
    ["JSPI", jspi, jspi ? "Available · Linux can start" : "Required for Linux · try a newer browser"],
    ["Secure context", secure, secure ? "Secure page context" : "Page is not a secure context"],
    ["Fullscreen API", fullscreen, fullscreen ? "Immersive view supported" : "Unavailable · guest stays in page"]
  ];
  root.replaceChildren(...checks.map(([name, ok, detail]) => {
    const item = document.createElement("div"); item.className = "diagnostic-item";
    const mark = document.createElement("span"); mark.className = `diagnostic-mark ${ok ? "good" : "bad"}`; mark.textContent = ok ? "✓" : "!";
    const copy = document.createElement("span");
    const title = document.createElement("b"); title.textContent = name;
    const description = document.createElement("small"); description.textContent = detail;
    copy.append(title, description); item.append(mark, copy); return item;
  }));
}
$("refresh-checks")?.addEventListener("click", renderDiagnostics);
renderDiagnostics();
async function enterFullscreen() {
  const target = document.documentElement;
  try {
    if (document.fullscreenElement) return true;
    if (target.requestFullscreen) {
      await target.requestFullscreen({ navigationUI: "hide" });
      return true;
    }
    if (target.webkitRequestFullscreen) {
      target.webkitRequestFullscreen();
      return true;
    }
  } catch (error) {
    notify("Browser blocked fullscreen. The Linux workspace will stay expanded in the page.");
  }
  return false;
}
function showGuest() {
  document.body.classList.add("guest-active");
  exitGuest.hidden = false;
  stopGuest.hidden = false;
  fullscreenButton.hidden = false;
  void enterFullscreen();
}
function leaveGuest() {
  document.body.classList.remove("guest-active");
  exitGuest.hidden = true;
  stopGuest.hidden = true;
  fullscreenButton.hidden = true;
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}
async function boot() {
  if (starting || vm || macFrame) return;
  if (platform.value === "mac") return bootClassicMac();
  showGuest();
  if (!compatible()) {
    leaveGuest();
    emptyState.style.display = "flex";
    emptyState.innerHTML = '<div class="empty-symbol">!</div><h4>Browser feature missing.</h4><p>Linux needs WebAssembly JSPI. Update your browser or try a supported desktop browser.</p><span class="empty-hint">JSPI NOT AVAILABLE</span>';
    status("off", "Unsupported browser");
    caption.textContent = "Linux requires WebAssembly JSPI";
    notify("This browser does not support the WebAssembly JSPI feature Unkernel needs.");
    return;
  }
  starting = true;
  startButton.disabled = true;
  distro.disabled = true;
  memory.disabled = true;
  status("busy", "Starting Linux…");
  caption.textContent = "Downloading kernel and starting guest…";
  emptyState.innerHTML = '<div class="empty-symbol">◌</div><h4>Starting your machine…</h4><p>The Linux guest is booting in this browser tab.</p><span class="empty-hint">FIRST BOOT MAY TAKE LONGER</span>';
  try {
    const { embed } = await import("https://unkernel.alsopss.com/sdk/v1/embed.mjs");
    vm = await embed(machineBox, {
      distro: distro.value,
      desktop: true,
      mem: Number(memory.value),
      cpus: 1,
      display: true,
      sound: true,
      net: true,
      timeoutMs: 300000
    });
    machineBox.classList.add("active");
    emptyState.style.display = "none";
    status("live", "Linux running");
    caption.textContent = (distro.options[distro.selectedIndex].text) + " · " + vm.info.memoryMiB + " MiB guest memory";
    notify("Linux desktop is ready.");
    stopButton.disabled = false;
  } catch (error) {
    vm = null;
    machineBox.classList.remove("active");
    leaveGuest();
    emptyState.style.display = "flex";
    emptyState.innerHTML = '<div class="empty-symbol">!</div><h4>Machine could not start.</h4><p>Check browser compatibility and reload to try again.</p><span class="empty-hint">BOOT FAILED</span>';
    status("off", "Boot failed");
    caption.textContent = "No active guest";
    notify(error?.message || "Unkernel failed to start.");
  } finally {
    starting = false;
    startButton.disabled = false;
    distro.disabled = false;
    memory.disabled = false;
  }
}
function bootClassicMac() {
  if (starting || vm || macFrame) return;
  starting = true;
  startButton.disabled = true;
  platform.disabled = true;
  showGuest();
  status("busy", "Starting classic Mac OS…");
  caption.textContent = "Starting Quadra 650 / System 7.1…";
  emptyState.style.display = "none";
  machineBox.replaceChildren();
  machineBox.classList.add("active");
  macFrame = document.createElement("iframe");
  macFrame.title = "Classic Macintosh running System 7.1";
  macFrame.allow = "cross-origin-isolated; fullscreen; autoplay";
  macFrame.referrerPolicy = "strict-origin-when-cross-origin";
  macFrame.src = "https://www.infinitemac.org/embed?disk=System+7.1&infinite_hd=true&machine=Quadra+650";
  macFrame.addEventListener("load", () => {
    if (!macFrame) return;
    status("live", "Classic Mac running");
    caption.textContent = "Classic Mac OS 7.1 · Quadra 650 · Infinite Mac emulator";
    stopButton.disabled = false;
    starting = false;
    startButton.disabled = false;
    platform.disabled = false;
    notify("Classic Mac OS is ready.");
  }, { once: true });
  machineBox.append(macFrame);
}

function stop() {
  if (macFrame) {
    macFrame.src = "about:blank";
    macFrame.remove();
    macFrame = null;
    machineBox.classList.remove("active");
    machineBox.replaceChildren();
    emptyState.style.display = "flex";
    emptyState.innerHTML = '<div class="empty-symbol">⌁</div><h4>Your machine is waiting.</h4><p>Choose an operating system, then boot your machine.</p><span class="empty-hint">THE GUEST DESKTOP WILL APPEAR HERE</span>';
    leaveGuest();
    status("off", "Not running");
    caption.textContent = "No active guest";
    stopButton.disabled = true;
    starting = false;
    notify("Classic Mac stopped.");
    return;
  }
  if (!vm) return;
  try { vm.destroy(); } catch (error) { console.error(error); }
  vm = null;
  leaveGuest();
  machineBox.classList.remove("active");
  machineBox.replaceChildren();
  emptyState.style.display = "flex";
  emptyState.innerHTML = '<div class="empty-symbol">⌁</div><h4>Your machine is waiting.</h4><p>Choose an operating system, then boot your machine.</p><span class="empty-hint">THE GUEST DESKTOP WILL APPEAR HERE</span>';
  status("off", "Not running");
  caption.textContent = "No active guest";
  stopButton.disabled = true;
  notify("Machine stopped.");
}
startButton.addEventListener("click", boot);
stopButton.addEventListener("click", stop);
exitGuest.addEventListener("click", leaveGuest);
fullscreenButton.addEventListener("click", () => { void enterFullscreen(); });
stopGuest.addEventListener("click", stop);
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && (vm || macFrame)) {
    document.body.classList.remove("guest-active");
    exitGuest.hidden = true;
    stopGuest.hidden = true;
    fullscreenButton.hidden = true;
  }
});
window.addEventListener("pagehide", () => { try { vm?.destroy(); } catch {} if (macFrame) macFrame.src = "about:blank"; });
