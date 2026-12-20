# Tiny86 DOS

A small, original 16-bit real-mode CPU interpreter and DOS-style command environment that runs in a browser.

## Run it

Open the GitHub Pages site, or run a local static server in this folder:

```sh
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

Run tests with:

```sh
npm test
```

## What is implemented

- 1 MiB addressable memory with byte and little-endian word access.
- 16-bit general, segment, instruction-pointer and flags registers.
- A deliberately limited instruction set: immediate register moves, byte moves to registers, register increment/decrement, NOP, register operations, short jump, RET, INT and HLT.
- DOS interrupt subset: INT 20h, and INT 21h functions 02h, 09h and 4Ch.
- Browser command shell with HELP, VER, DIR, TYPE, WRITE, DEL, ECHO, CLS, MEM, DATE, TIME and REBOOT.
- Browser-local virtual files.

## Scope

This is an educational emulator project, not a complete 8086, IBM PC hardware emulator, or Microsoft MS-DOS clone. It does not boot arbitrary disk images or run arbitrary DOS programs. Unsupported CPU instructions and interrupts report an error instead of silently pretending to work. No QEMU, DOSBox, or prebuilt emulator engine is used.
