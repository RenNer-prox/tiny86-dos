// Tiny86: original 16-bit real-mode CPU interpreter. This is a documented subset, not a complete 8086.
export class Memory {
  constructor(size = 1024 * 1024) { this.bytes = new Uint8Array(size); }
  read8(a) { return this.bytes[a % this.bytes.length]; }
  write8(a,v) { this.bytes[a % this.bytes.length] = v & 255; }
  read16(a) { return this.read8(a) | (this.read8(a+1) << 8); }
  write16(a,v) { this.write8(a,v); this.write8(a+1,v >>> 8); }
  load(a,data) { for(let i=0;i<data.length;i++) this.write8(a+i,data[i]); }
}
const names=["AX","CX","DX","BX","SP","BP","SI","DI"];
export class CPU8086 {
  constructor(memory = new Memory()) { this.memory=memory; this.reset(); }
  reset() { this.r=new Uint16Array(8); this.s={CS:0,DS:0,ES:0,SS:0}; this.ip=0x100; this.flags=0x0200; this.halted=false; this.instructions=0; }
  get(name){const n=name.toUpperCase();if(names.includes(n))return this.r[names.indexOf(n)];if(n==="IP")return this.ip;if(n==="FLAGS")return this.flags;if(this.s[n]!==undefined)return this.s[n];throw Error("Unknown register "+name);}
  set(name,v){const n=name.toUpperCase();if(names.includes(n))this.r[names.indexOf(n)]=v&65535;else if(n==="IP")this.ip=v&65535;else if(n==="FLAGS")this.flags=v&65535;else if(this.s[n]!==undefined)this.s[n]=v&65535;else throw Error("Unknown register "+name);}
  fetch8(){const v=this.memory.read8((this.s.CS<<4)+this.ip);this.ip=(this.ip+1)&65535;return v;}
  fetch16(){const lo=this.fetch8();return lo|(this.fetch8()<<8);}
  interrupt(n){if(n===0x20){this.halted=true;return;}if(n===0x21){const ah=this.r[0]>>>8;if(ah===0x09){let a=(this.s.DS<<4)+this.r[2],out="",guard=0,c;while(guard++<65536&&(c=this.memory.read8(a++))!==36)out+=String.fromCharCode(c);this.onText?.(out);}else if(ah===0x02)this.onText?.(String.fromCharCode(this.r[2]&255));else if(ah===0x4c)this.halted=true;else throw Error("Unsupported DOS interrupt 21h function "+ah.toString(16));return;}throw Error("Unsupported interrupt "+n.toString(16)+"h");}
  step(){if(this.halted)return;const op=this.fetch8();this.instructions++;
    if(op>=0xB8&&op<=0xBF){this.r[op-0xB8]=this.fetch16();return;}
    if(op>=0xB0&&op<=0xB7){const n=op-0xB0,ri=n&3,high=n>=4,old=this.r[ri];this.r[ri]=high?((old&255)|(this.fetch8()<<8)):((old&65280)|this.fetch8());return;}
    if(op>=0x40&&op<=0x47){const i=op-0x40;this.r[i]=(this.r[i]+1)&65535;return;}
    if(op>=0x48&&op<=0x4F){const i=op-0x48;this.r[i]=(this.r[i]-1)&65535;return;}
    if(op===0x90)return;
    if(op===0xCD){this.interrupt(this.fetch8());return;}
    if(op===0xC3){this.ip=this.memory.read16((this.s.SS<<4)+this.r[4]);this.r[4]=(this.r[4]+2)&65535;return;}
    if(op===0xEB){const d=this.fetch8();this.ip=(this.ip+(d<128?d:d-256))&65535;return;}
    if(op===0xF4){this.halted=true;return;}
    if(op===0x31||op===0x29||op===0x89||op===0x8B){const m=this.fetch8();if((m&0xC0)!==0xC0)throw Error("Only register-to-register ModR/M is implemented");const reg=(m>>3)&7,rm=m&7;if(op===0x31)this.r[rm]^=this.r[reg];else if(op===0x29)this.r[rm]=(this.r[rm]-this.r[reg])&65535;else if(op===0x89)this.r[rm]=this.r[reg];else this.r[reg]=this.r[rm];return;}
    throw Error("Unsupported opcode "+op.toString(16).padStart(2,"0")+"h at "+((this.ip-1)&65535).toString(16));
  }
  run(limit=100000){let count=0;while(!this.halted&&count<limit){this.step();count++;}if(!this.halted)throw Error("Instruction limit reached");return count;}
}
export const REGISTER_NAMES=[...names,"IP","CS","DS","ES","SS","FLAGS"];