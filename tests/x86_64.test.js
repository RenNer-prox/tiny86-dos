import test from "node:test";
import assert from "node:assert/strict";
import { X64CPU } from "../src/x86_64/cpu.js";

test("MOV r64, imm64 and HLT execute", () => {
  const cpu = new X64CPU();
  cpu.load([0x48,0xb8,0x88,0x77,0x66,0x55,0x44,0x33,0x22,0x11,0xf4]);
  const result = cpu.run();
  assert.equal(cpu.r.rax, 0x1122334455667788n);
  assert.equal(result.halted, true);
  assert.equal(result.executed, 2);
});

test("REX.B selects extended register r8", () => {
  const cpu = new X64CPU();
  cpu.load([0x49,0xb8,1,0,0,0,0,0,0,0,0xf4]);
  cpu.run();
  assert.equal(cpu.r.r8, 1n);
});

test("ADD r64, imm32 updates result and zero flag", () => {
  const cpu = new X64CPU();
  cpu.r.rax = 41n;
  cpu.load([0x48,0x05,1,0,0,0,0xf4]);
  cpu.run();
  assert.equal(cpu.r.rax, 42n);
  assert.equal(cpu.rflags & (1n << 6n), 0n);
  cpu.r.rax = 0xffffffffffffffffn;
  cpu.load([0x48,0x05,1,0,0,0,0xf4]);
  cpu.run();
  assert.equal(cpu.r.rax, 0n);
  assert.notEqual(cpu.rflags & (1n << 6n), 0n);
});

test("XOR register, register clears a register", () => {
  const cpu = new X64CPU();
  cpu.r.rax = 0xabcdefn;
  cpu.load([0x48,0x31,0xc0,0xf4]);
  cpu.run();
  assert.equal(cpu.r.rax, 0n);
  assert.notEqual(cpu.rflags & (1n << 6n), 0n);
});

test("short relative jump skips bytes", () => {
  const cpu = new X64CPU();
  cpu.load([0xeb,0x08,0x48,0xb8,1,0,0,0,0,0,0,0xf4]);
  cpu.run();
  assert.equal(cpu.r.rax, 0n);
  assert.equal(cpu.halted, true);
});

test("execution limit stops an infinite short jump", () => {
  const cpu = new X64CPU();
  cpu.load([0xeb,0xfe]);
  const result = cpu.run({ maxInstructions: 5 });
  assert.equal(result.executed, 5);
  assert.equal(result.limitReached, true);
  assert.equal(cpu.halted, false);
});

test("invalid memory load and unsupported instruction fail clearly", () => {
  const cpu = new X64CPU();
  assert.throws(() => cpu.load([1,2], cpu.memory.length), /does not fit/);
  cpu.load([0x0f]);
  assert.throws(() => cpu.step(), /unsupported instruction/);
});
