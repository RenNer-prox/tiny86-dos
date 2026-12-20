import test from "node:test";
import assert from "node:assert/strict";
import {Memory,CPU8086} from "../src/cpu.js";
test("memory reads and writes little-endian words",()=>{const m=new Memory(32);m.write16(4,0xBEEF);assert.equal(m.read8(4),0xEF);assert.equal(m.read16(4),0xBEEF);});
test("CPU executes immediate moves and register increment",()=>{const m=new Memory(1024);m.load(0x100,[0xB8,0x34,0x12,0x40,0xF4]);const c=new CPU8086(m);assert.equal(c.run(),3);assert.equal(c.r[0],0x1235);assert.equal(c.halted,true);});
test("CPU handles DOS print-string interrupt",()=>{const m=new Memory(1024);m.load(0x100,[0xBA,0x09,0x01,0xB4,0x09,0xCD,0x21,0xCD,0x20,72,73,36]);const c=new CPU8086(m);let out="";c.onText=s=>out+=s;c.run();assert.equal(out,"HI");});
test("unsupported opcodes fail visibly",()=>{const m=new Memory(1024);m.load(0x100,[0x0F]);const c=new CPU8086(m);assert.throws(()=>c.step(),/Unsupported opcode/);});