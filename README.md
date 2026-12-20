# Tiny86

An original browser-based x86 learning/emulation project. The DOS demo and the x86-64 engine are separate.

## x86-64 engine (early)

The hand-written JavaScript core is in `src/x86_64/cpu.js`. It currently implements a small subset:
- REX.W `MOV r64, imm64`
- REX.W `MOV r/m64, r64` and `MOV r64, r/m64`
- REX.W `XOR` register/memory forms
- REX.W `ADD RAX, imm32` and register/memory `ADD r/m64, imm32`
- register-direct `MOV r64, imm32` via C7
- 64-bit register addressing, SIB, and 8/32-bit displacements
- `NOP`, `JMP rel8`, `HLT`

Run tests with `npm test`.

**Not bootable yet:** no paging/MMU, privilege rings, descriptor tables, exceptions/interrupt controllers, firmware, PCI, storage controller, display hardware, or Linux boot path. It is not yet a complete x86-64 CPU or PC emulator, and the DOS screen is not Arch Linux. These systems must be built and tested before a real Arch ISO can boot locally in the browser.
