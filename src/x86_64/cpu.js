// Tiny86: original x86-64 execution core. Deliberately limited; not a full PC emulator.
export const REG64 = Object.freeze(["rax","rcx","rdx","rbx","rsp","rbp","rsi","rdi","r8","r9","r10","r11","r12","r13","r14","r15"]);
const MASK64=(1n<<64n)-1n, SIGN64=1n<<63n, CF=1n, ZF=1n<<6n, SF=1n<<7n, OF=1n<<11n;
export class X64CPU {
  constructor({memorySize=1024*1024}={}) {
    if(!Number.isInteger(memorySize)||memorySize<4096) throw new RangeError("memorySize must be an integer of at least 4096 bytes");
    this.memory=new Uint8Array(memorySize); this.r=Object.fromEntries(REG64.map(n=>[n,0n]));
    this.rip=0n; this.rflags=2n; this.halted=false; this.instructions=0;
  }
  load(bytes,address=0) {
    const data=bytes instanceof Uint8Array?bytes:Uint8Array.from(bytes);
    if(!Number.isInteger(address)||address<0||address+data.length>this.memory.length) throw new RangeError("program does not fit in memory");
    this.memory.set(data,address); this.rip=BigInt(address); this.halted=false; return this;
  }
  fetch8(){const p=Number(this.rip);if(!Number.isSafeInteger(p)||p<0||p>=this.memory.length)throw new RangeError(`instruction fetch outside memory at 0x${this.rip.toString(16)}`);this.rip=(this.rip+1n)&MASK64;return this.memory[p];}
  fetchUnsigned(n){let v=0n;for(let i=0;i<n;i++)v|=BigInt(this.fetch8())<<BigInt(i*8);return v;}
  fetchSigned(n){const v=this.fetchUnsigned(n),bits=BigInt(n*8),s=1n<<(bits-1n);return v&s?v-(1n<<bits):v;}
  readMemory(address,n){const a=Number(address);if(!Number.isSafeInteger(a)||a<0||a+n>this.memory.length)throw new RangeError(`memory read outside RAM at 0x${address.toString(16)}`);let v=0n;for(let i=0;i<n;i++)v|=BigInt(this.memory[a+i])<<BigInt(i*8);return v;}
  writeMemory(address,n,value){const a=Number(address);if(!Number.isSafeInteger(a)||a<0||a+n>this.memory.length)throw new RangeError(`memory write outside RAM at 0x${address.toString(16)}`);for(let i=0;i<n;i++)this.memory[a+i]=Number((value>>BigInt(i*8))&255n);}
  setResultFlags(value){const v=value&MASK64;this.rflags=(this.rflags&~(ZF|SF))|2n;if(v===0n)this.rflags|=ZF;if(v&SIGN64)this.rflags|=SF;return v;}
  add64(a,b){const full=a+b,result=this.setResultFlags(full);this.rflags&=~(CF|OF);if(full>MASK64)this.rflags|=CF;if((~(a^b)&(a^result)&SIGN64)!==0n)this.rflags|=OF;return result;}
  decodeRM(rex){
    const m=this.fetch8(),mod=m>>6,group=(m>>3)&7,reg=REG64[group+((rex&4)?8:0)],rmLow=m&7,rm=rmLow+((rex&1)?8:0);
    if(mod===3)return {reg,group,target:{kind:"reg",name:REG64[rm]}};
    let base=0n,index=0n,scale=1n,hasBase=true,ripRelative=false;
    if(rmLow===4){
      const sib=this.fetch8(),sc=sib>>6,idx=((sib>>3)&7)+((rex&2)?8:0),baseLow=sib&7,baseReg=baseLow+((rex&1)?8:0);
      scale=1n<<BigInt(sc);if((idx&7)!==4||(rex&2))index=this.r[REG64[idx]]*scale;
      if(mod===0&&baseLow===5)hasBase=false;else base=this.r[REG64[baseReg]];
    }else if(mod===0&&rmLow===5){base=this.rip;ripRelative=true;}else base=this.r[REG64[rm]];
    let disp=0n;if(mod===1)disp=this.fetchSigned(1);else if(mod===2||(mod===0&&((rmLow===5)||(rmLow===4&&!hasBase))))disp=this.fetchSigned(4);
    if(ripRelative)base=this.rip;
    return {reg,group,target:{kind:"mem",address:(base+index+disp)&MASK64}};
  }
  readTarget(t){return t.kind==="reg"?this.r[t.name]:this.readMemory(t.address,8);}
  writeTarget(t,v){v&=MASK64;if(t.kind==="reg")this.r[t.name]=v;else this.writeMemory(t.address,8,v);}
  step(){
    if(this.halted)return {halted:true,rip:this.rip};
    const start=this.rip;let rex=0,op=this.fetch8();if(op>=0x40&&op<=0x4f){rex=op;op=this.fetch8();}
    const w=!!(rex&8),b=(rex&1)?8:0;
    if(!w&&![0x90,0xeb,0xf4,0xcc].includes(op))throw new Error("only 64-bit operand-size instructions are currently supported");
    if(op===0x90){}
    else if(op>=0xb8&&op<=0xbf&&w)this.r[REG64[(op-0xb8)+b]]=this.fetchUnsigned(8);
    else if(op===0x05&&w)this.r.rax=this.add64(this.r.rax,this.fetchSigned(4));
    else if([0x31,0x33,0x89,0x8b].includes(op)&&w){
      const {reg,target}=this.decodeRM(rex);
      if(op===0x31)this.writeTarget(target,this.setResultFlags(this.readTarget(target)^this.r[reg]));
      else if(op===0x33)this.r[reg]=this.setResultFlags(this.r[reg]^this.readTarget(target));
      else if(op===0x89)this.writeTarget(target,this.r[reg]);else this.r[reg]=this.readTarget(target);
    }else if(op===0x81&&w){
      const {group,target}=this.decodeRM(rex);if(group!==0)throw new Error("opcode 81 currently supports ADD only");
      this.writeTarget(target,this.add64(this.readTarget(target),this.fetchSigned(4)));
    }else if(op===0xc7&&w){
      const m=this.fetch8();if(((m>>3)&7)!==0||(m>>6)!==3)throw new Error("C7 currently supports register-direct MOV only");
      this.r[REG64[(m&7)+b]]=this.fetchSigned(4)&MASK64;
    }else if(op===0xeb)this.rip=(this.rip+this.fetchSigned(1))&MASK64;
    else if(op===0xf4)this.halted=true;
    else if(op===0xcc)throw new Error(`INT3 breakpoint at 0x${start.toString(16)}`);
    else throw new Error(`unsupported instruction 0x${op.toString(16)} at 0x${start.toString(16)} (REX=0x${rex.toString(16)})`);
    this.instructions++;return {halted:this.halted,rip:this.rip,instruction:this.instructions};
  }
  run({maxInstructions=100000}={}){if(!Number.isSafeInteger(maxInstructions)||maxInstructions<1)throw new RangeError("maxInstructions must be a positive safe integer");let executed=0;while(!this.halted&&executed<maxInstructions){this.step();executed++;}return {halted:this.halted,executed,rip:this.rip,limitReached:!this.halted&&executed===maxInstructions};}
}
