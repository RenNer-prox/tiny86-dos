# Tiny86

A browser-based x86 learning/emulation project. The existing DOS demo and the new CPU work are separate.

## x86-64 engine (early)

The original JavaScript core is in `src/x86_64/cpu.js`. It currently supports a small, explicit instruction subset:

- `REX.W MOV r64, imm64`
- `REX.W ADD RAX, imm32`
- `REX.W ADD r/m64, imm32` (register-direct form)
- `REX.W XOR` (register-direct form)
- `NOP`, `JMP rel8`, `HLT`

Run its tests with:

```sh
npm test
```

This is **not yet a complete x86-64 CPU or a bootable PC**. It does not currently implement memory operands, paging, privilege levels, exceptions/interrupts, firmware, PCI, storage, or a Linux boot path. The DOS interface is not Arch Linux. Those components must be implemented and tested before an official Arch ISO can boot locally in the browser.
