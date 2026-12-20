// Tiny86: original x86-64 execution core. This is an instructional subset,
// not a complete PC emulator. Unsupported encodings fail loudly.
export const REG64 = Object.freeze(["rax","rcx","rdx","rbx","rsp","rbp","rsi","rdi","r8","r9","r10","r11","r12","r13","r14","r15"]);
const MASK64 = (1n << 64n) - 1n;
const SIGN64 = 1n << 63n;
const FLAG_CF = 1n, FLAG_ZF = 1n << 6n, FLAG_SF = 1n << 7n, FLAG_OF = 1n << 11n;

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
    if (!Number.isSafeInteger(p) || p < 0 || p >= this.memory.length) throw new RangeError(`instruction fetch outside memory at 0x${this.rip.toString(16)}`);
    this.rip = (this.rip + 1n) & MASK64;
    return this.memory[p];
  }
  fetchUnsigned(bytes) {
    let value = 0n;
    for (let i = 0; i < bytes; i++) value |= BigInt(this.fetch8()) << BigInt(i * 8);
    return value;
  }
  fetchSigned(bytes) {
    const value = this.fetchUnsigned(bytes), bits = BigInt(bytes * 8), sign = 1n << (bits - 1n);
    return value & sign ? value - (1n << bits) : value;
  }
  readMemory(address, bytes) {
    const a = Number(address);
    if (!Number.isSafeInteger(a) || a < 0 || a + bytes > this.memory.length) throw new RangeError(`memory read outside RAM at 0x${address.toString(16)}`);
    let value = 0n;
    for (let i = 0; i < bytes; i++) value |= BigInt(this.memory[a + i]) << BigInt(i * 8);
    return value;
  }
  writeMemory(address, bytes, value) {
    const a = Number(address);
    if (!Number.isSafeInteger(a) || a < 0 || a + bytes > this.memory.length) throw new RangeError(`memory write outside RAM at 0x${address.toString(16)}`);
    for (let i = 0; i < bytes; i++) this.memory[a + i] = Number((value >> BigInt(i * 8)) & 255n);
  }
  setResultFlags(value) {
    const v = value & MASK64;
    this.rflags = (this.rflags & ~(FLAG_ZF | FLAG_SF)) | 2n;
    if (v === 0n) this.rflags |= FLAG_ZF;
    if (v & SIGN64) this.rflags |= FLAG_SF;
    return v;
  }
  add64(left, right) {
    const full = left + right, result = this.setResultFlags(full);
    this.rflags &= ~(FLAG_CF | FLAG_OF);
    if (full > MASK64) this.rflags |= FLAG_CF;
    if ((~(left ^ right) & (left ^ result) & SIGN64) !== 0n) this.rflags |= FLAG_OF;
    return result;
  }

  // Decode ModRM + optional SIB into a register or a RAM address.
  decodeRM(rex) {
    const byte = this.fetch8(), mod = byte >> 6, regCode = ((byte >> 3) & 7) + ((rex & 4) ? 8 : 0);
    const rmCode = (byte & 7) + ((rex & 1) ? 8 : 0);
    const reg = REG64[regCode];
    if (mod === 3) return { reg, target: { kind: "reg", name: REG64[rmCode] } };

    let base = 0n, index = 0n, scale = 1n, usesBase = true;
    const lowRM = byte & 7;
    if (lowRM === 4) {
      const sib = this.fetch8(), scaleBits = sib >> 6, indexCode = ((sib >> 3) & 7) + ((rex & 2) ? 8 : 0);
      const baseLow = sib & 7, baseCode = baseLow + ((rex & 1) ? 8 : 0);
      scale = 1n << BigInt(scaleBits);
      if ((indexCode & 7) !== 4 || (rex & 2)) index = this.r[REG64[indexCode]] * scale;
      if (mod === 0 && baseLow === 5) usesBase = false;
      else base = this.r[REG64[baseCode]];
    } else if (mod === 0 && lowRM === 5) {
      // In 64-bit mode this encoding is RIP-relative.
      base = this.rip;
    } else base = this.r[REG64[rmCode]];

    let displacement = 0n;
    if (mod === 1) displacement = this.fetchSigned(1);
    else if (mod === 2 || (mod === 0 && ((lowRM === 5) || (lowRM === 4 && !usesBase)))) displacement = this.fetchSigned(4);
    return { reg, target: { kind: "mem", address: (base + index + displacement) & MASK64 } };
  }
  readTarget(target) { return target.kind === "reg" ? this.r[target.name] : this.readMemory(target.address, 8); }
  writeTarget(target, value) {
    const v = value & MASK64;
    if (target.kind === "reg") this.r[target.name] = v;
    else this.writeMemory(target.address, 8, v);
  }

  step() {
    if (this.halted) return { halted: true, rip: this.rip };
    const start = this.rip;
    let rex = 0, opcode = this.fetch8();
    if (opcode >= 0x40 && opcode <= 0x4f) { rex = opcode; opcode = this.fetch8(); }
    const w = !!(rex & 8), b = (rex & 1) ? 8 : 0;
    if (!w && ![0x90,0xeb,0xf4,0xcc].includes(opcode)) throw new Error("only 64-bit operand-size instructions are currently supported");

    if (opcode === 0x90) {
      // NOP
    } else if (opcode >= 0xb8 && opcode <= 0xbf && w) {
      this.r[REG64[(opcode - 0xb8) + b]] = this.fetchUnsigned(8);
    } else if (opcode === 0x05 && w) {
      this.r.rax = this.add64(this.r.rax, this.fetchSigned(4));
    } else if ([0x31,0x33,0x89,0x8b].includes(opcode) && w) {
      const { reg, target } = this.decodeRM(rex);
      if (opcode === 0x31) this.writeTarget(target, this.setResultFlags(this.readTarget(target) ^ this.r[reg]));
      else if (opcode === 0x33) this.r[reg] = this.setResultFlags(this.r[reg] ^ this.readTarget(target));
      else if (opcode === 0x89) this.writeTarget(target, this.r[reg]);
      else this.r[reg] = this.readTarget(target);
    } else if (opcode === 0x81 && w) {
      const { target, reg } = this.decodeRM(rex);
      if (((this.lastModRM >> 3) & 7) !== 0) throw new Error("only ADD r/m64, imm32 is implemented for opcode 81");
      this.writeTarget(target, this.add64(this.readTarget(target), this.fetchSigned(4)));
    } else if (opcode === 0xc7 && w) {
      const modrm = this.fetch8();
      if (((modrm >> 3) & 7) !== 0 || (modrm >> 6) !== 3) throw new Error("C7 currently supports register-direct MOV only");
      const target = { kind: "reg", name: REG64[(modrm & 7) + b] };
      this.writeTarget(target, this.fetchSigned(4));
    } else if (opcode === 0xeb) {
      this.rip = (this.rip + this.fetchSigned(1)) & MASK64;
    } else if (opcode === 0xf4) this.halted = true;
    else if (opcode === 0xcc) throw new Error(`INT3 breakpoint at 0x${start.toString(16)}`);
    else throw new Error(`unsupported instruction 0x${opcode.toString(16)} at 0x${start.toString(16)} (REX=0x${rex.toString(16)})`);
    this.instructions++;
    return { halted: this.halted, rip: this.rip, instruction: this.instructions };
  }

  run({ maxInstructions = 100000 } = {}) {
    if (!Number.isSafeInteger(maxInstructions) || maxInstructions < 1) throw new RangeError("maxInstructions must be a positive safe integer");
    let executed = 0;
    while (!this.halted && executed < maxInstructions) { this.step(); executed++; }
    return { halted: this.halted, executed, rip: this.rip, limitReached: !this.halted && executed === maxInstructions };
  }
}
