# Tiny86 Linux Workspace

A browser-local Linux desktop interface powered by [Unkernel](https://github.com/pithings/unkernel).

## Run

Open the GitHub Pages site in a browser that supports WebAssembly JSPI. Choose Arch Linux ARM, Debian, or Alpine, set guest memory, and boot.

## Important architecture note

Unkernel runs a real Linux kernel compiled to WebAssembly. Its supported Linux user programs are **AArch64 / ARM64**, executed by its linked CPU emulator. This project is therefore not an x86-64 PC emulator and does not boot x86-64 Arch Linux or CachyOS.

## Runtime notes

- The machine runs in the visitor's browser; there is no remote desktop server.
- The current UI uses Unkernel's official embedded-machine API.
- Embedded sessions are temporary and reset when the page is reloaded.
- The interface requests one virtual CPU. Additional CPUs require cross-origin isolation headers.
- Guest memory is a requested allocation and remains subject to browser/device limits.
- Supported browsers need WebAssembly JSPI (Chrome/Edge 137+, Firefox 153+, Safari 27+ according to Unkernel's docs).

## Sources

- https://unkernel.alsopss.com/docs/
- https://unkernel.alsopss.com/developers/
- https://github.com/pithings/unkernel
