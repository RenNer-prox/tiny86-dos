// Tiny86: original, deliberately small x86-64 execution core.
// Register-only instruction subset; this is a foundation, not a PC emulator.
export const REG64 = Object.freeze([
  "rax","rcx","rdx","rbx","rsp","rbp","rsi","rdi",
  "r8","r9","r10","r11","r12","r13","r14","r15"
]);
const MASK64 = (1n << 64n) - 1n;
const SIGN64 = 1n << 63n;

export class X64CPU {
  constructor({ memorySize = 1024 * 1024 } = {}) {
    if (!Number.isInteger(memorySize) || memorySize < 4096) throw new RangeError("memorySize must be an integer of at least 4096 bytes");
    this.memory = new Uint8Array(memorySize);
    this.r = Object.fromEntries(REG64.map(name => [name, 0n]));
    this.rip = 0n;
    this.rflags = 2n;
    this.halted = false;
    this.instructions = 0;
  }

  load(bytes, address = 0) {
    const data = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
    if (!Number.isInteger(address) || address < 0 || address + data.length > this.memory.length) throw new RangeError("program does not fit in memory");
    this.memory.set(data, address);
    this.rip = BigInt(address);
    this.halted = false;
    return this;
  }

  fetch8() {
    const p = Number(this.rip);
    if (p < 0 || p >= this.memory.length) throw new RangeError(`instruction fetch outside memory at 0x${this.rip.toString(16)}`);
    this.rip = (this.rip + 1n) & MASK64;
    return this.memory[p];
  }

  fetchUnsigned(bytes) {
    let value = 0n;
    for (let i = 0; i < bytes; i++) value |= BigInt(this.fetch8()) << BigInt(i * 8);
    return value;
  }

  fetchSigned(bytes) {
    const value = this.fetchUnsigned(bytes);
    const bits = BigInt(bytes * 8);
    const sign = 1n << (bits - 1n);
    return value & sign ? value - (1n << bits) : value;
  }

  setResultFlags(value) {
    const v = value & MASK64;
    this.rflags = (this.rflags & ~((1n << 6n) | (1n << 7n))) | 2n;
    if (v === 0n) this.rflags |= 1n << 6n;
    if (v & SIGN64) this.rflags |= 1n << 7n;
    return v;
  }

  step() {
    if (this.halted) return { halted: true, rip: this.rip };
    const start = this.rip;
    let rex = 0;
    let opcode = this.fetch8();
    if (opcode >= 0x40 && opcode <= 0x4f) {
      rex = opcode;
      opcode = this.fetch8();
    }
    const w = !!(rex & 8);
    const b = (rex & 1) ? 8 : 0;
    const r = (rex & 4) ? 8 : 0;

    if (opcode === 0x90) {
      // NOP
    } else if (opcode >= 0xb8 && opcode <= 0xbf && w) {
      const reg = REG64[(opcode - 0xb8) + b];
      this.r[reg] = this.fetchUnsigned(8);
    } else if (opcode === 0x05 && w) {
      const rhs = this.fetchSigned(4);
      const lhs = this.r.rax;
      const full = lhs + rhs;
      this.r.rax = this.setResultFlags(full);
      if (full > MASK64) this.rflags |= 1n;
      if ((~(lhs ^ rhs) & (lhs ^ this.r.rax) & SIGN64) !== 0n) this.rflags |= 1n << 11n;
    } else if ((opcode === 0x31 || opcode === 0x33) && w) {
      const modrm = this.fetch8();
      if ((modrm >> 6) !== 3) throw new Error("memory addressing is not implemented yet");
      const reg = REG64[((modrm >> 3) & 7) + r];
      const rm = REG64[(modrm & 7) + b];
      if (opcode === 0x31) this.r[rm] = this.setResultFlags(this.r[rm] ^ this.r[reg]);
      else this.r[reg] = this.setResultFlags(this.r[reg] ^ this.r[rm]);
    } else if (opcode === 0x81 && w) {
      const modrm = this.fetch8();
      if ((modrm >> 6) !== 3 || ((modrm >> 3) & 7) !== 0) throw new Error("only ADD r64, imm32 is implemented for opcode 81");
      const reg = REG64[(modrm & 7) + b];
      const rhs = this.fetchSigned(4);
      const lhs = this.r[reg];
      const full = lhs + rhs;
      this.r[reg] = this.setResultFlags(full);
      if (full > MASK64) this.rflags |= 1n;
      if ((~(lhs ^ rhs) & (lhs ^ this.r[reg]) & SIGN64) !== 0n) this.rflags |= 1n << 11n;
    } else if (opcode === 0xeb) {
      this.rip = (this.rip + this.fetchSigned(1)) & MASK64;
    } else if (opcode === 0xf4) {
      this.halted = true;
    } else if (opcode === 0xcc) {
      throw new Error(`INT3 breakpoint at 0x${start.toString(16)}`);
    } else {
      throw new Error(`unsupported instruction 0x${opcode.toString(16)} at 0x${start.toString(16)} (REX=0x${rex.toString(16)})`);
    }

    this.instructions++;
    return { halted: this.halted, rip: this.rip, instruction: this.instructions };
  }

  run({ maxInstructions = 100000 } = {}) {
    if (!Number.isSafeInteger(maxInstructions) || maxInstructions < 1) throw new RangeError("maxInstructions must be a positive safe integer");
    let executed = 0;
    while (!this.halted && executed < maxInstructions) {
      this.step();
      executed++;
    }
    return { halted: this.halted, executed, rip: this.rip, limitReached: !this.halted && executed === maxInstructions };
  }
}
