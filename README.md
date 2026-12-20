# Tiny86

Tiny86 is a browser-based retro-computing workspace. It brings two separate experiences into one responsive interface:

- **Linux · Unkernel** — boots a real Linux kernel and ARM64 guest userspace through WebAssembly in the browser. Choose Arch Linux ARM, Debian, or Alpine Linux and request a guest-memory limit.
- **Classic Mac OS 7.1** — embeds the Infinite Mac Quadra 650 emulator running System 7.1.

The interface is styled with a dark, Plasma-inspired desktop aesthetic and includes an immersive guest view, landscape/mobile layout, and browser capability checks.

## Try it

Open the [Tiny86 live site](https://renner-prox.github.io/tiny86-dos/). Choose an operating system and press **Boot**. For Linux, the browser must support WebAssembly JSPI. The readiness panel in the app checks the features it can detect.

## Important architecture notes

- The Unkernel guest is **ARM64**, not x86-64. Tiny86 does not currently boot a native x86-64 Linux guest.
- The memory slider is a requested guest-memory limit, not a promise that the browser or device can allocate it.
- Linux runs locally in the browser tab; it is not a remote desktop session. Browser and device resource limits still apply.
- Classic Mac OS is supplied by the embedded Infinite Mac service. It is a separate emulator, not part of Unkernel.
- Fullscreen depends on browser support and user-gesture rules. On mobile browsers that do not expose the standard fullscreen API, the guest remains expanded within the page.
- The current embedded Linux disk is session-based; do not assume files persist after stopping or reloading.

## Browser compatibility

Unkernel requires WebAssembly JSPI. Browser support changes over time, so use the in-app **Browser readiness** panel rather than relying only on a browser-name/version guess. The Mac emulator does not require JSPI.

## Credits

- [Unkernel](https://github.com/pithings/unkernel) and its [documentation](https://unkernel.alsopss.com/docs/)
- [Infinite Mac](https://infinitemac.org/) for the Classic Mac OS emulator experience

## Development

This is a static site. The main files are:

- `index.html` — interface and OS selector
- `style.css` — responsive styling and immersive view
- `src/unkernel.js` — boot, stop, fullscreen, and browser diagnostics

No build step is required for the frontend. The Linux runtime SDK is loaded from Unkernel when Linux is started.
