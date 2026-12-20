# Tiny86

Original browser-based x86 learning/emulation project. The DOS demo and x86-64 engine are separate.

## x86-64 engine (early)
Hand-written JavaScript core: `src/x86_64/cpu.js`.
Current subset: 64-bit immediate MOV; register/RAM MOV and XOR; ADD immediate to RAX or r/m64; register-direct C7 MOV; ModRM/SIB addressing with base, index, scale, and displacements; NOP, short jump, HLT.

Run tests: `npm test`.

**Not bootable yet.** Missing: paging/MMU, privilege levels, descriptor tables, exceptions and interrupts, firmware, PCI, storage/display devices, and Linux boot support. This is not a complete x86-64 CPU or PC emulator. Arch Linux cannot boot until those systems are implemented and tested.
