import {Memory,CPU8086} from "./cpu.js";
const encoder=new TextEncoder();
export class TinyDOS {
 constructor({output=()=>{},storage=globalThis.localStorage}={}){this.output=output;this.storage=storage;this.files=this.loadFiles();this.memory=new Memory();this.cpu=new CPU8086(this.memory);this.cpu.onText=t=>this.output(t);this.boot();}
 loadFiles(){try{return JSON.parse(this.storage?.getItem("tiny86-files")||"{}");}catch{return {};}}
 saveFiles(){try{this.storage?.setItem("tiny86-files",JSON.stringify(this.files));}catch{this.output("\nDisk write unavailable in this browser.\n");}}
 print(s=""){this.output(String(s));}
 boot(){this.memory=new Memory();this.cpu=new CPU8086(this.memory);this.cpu.onText=t=>this.print(t);this.cpu.s.CS=0;this.cpu.s.DS=0;this.cpu.s.SS=0;this.cpu.r[4]=0xFFFE;
  // COM-style boot program: MOV DX,0109h; MOV AH,09h; INT 21h; INT 20h; message...
  const program=[0xBA,0x09,0x01,0xB4,0x09,0xCD,0x21,0xCD,0x20,...encoder.encode("Tiny86 DOS booted. Type HELP for commands.\r\n$")];
  this.memory.load(0x100,program);this.cpu.r[0]=0;this.cpu.run();this.used=program.length;this.prompt();}
 prompt(){this.print("\nC:\\> ");}
 command(line){const [raw,...rest]=line.trim().split(/\s+/),cmd=(raw||"").toUpperCase(),arg=rest.join(" ");if(!cmd){this.prompt();return;}
  switch(cmd){
   case "HELP":this.print("\nCommands: HELP VER DIR TYPE WRITE DEL ECHO CLS MEM DATE TIME REBOOT\n");break;
   case "VER":this.print("\nTiny86 DOS 0.1 - original browser DOS environment\n");break;
   case "DIR":{const entries=Object.keys(this.files);this.print("\n Volume in drive C is TINY86\n");for(const f of entries)this.print(" "+f+"\n");this.print(" "+entries.length+" file(s)\n");break;}
   case "TYPE":{const v=this.files[arg.toUpperCase()];this.print(v===undefined?"\nFile not found.\n":"\n"+v+"\n");break;}
   case "WRITE":{const m=line.trim().match(/^WRITE\s+(\S+)\s+([\s\S]*)$/i);if(!m){this.print("\nUsage: WRITE FILE.TXT text\n");break;}this.files[m[1].toUpperCase()]=m[2];this.saveFiles();this.print("\nSaved "+m[1].toUpperCase()+"\n");break;}
   case "DEL":if(this.files[arg.toUpperCase()]!==undefined){delete this.files[arg.toUpperCase()];this.saveFiles();this.print("\nDeleted.\n");}else this.print("\nFile not found.\n");break;
   case "ECHO":this.print("\n"+arg+"\n");break;
   case "MEM":this.print("\n"+(this.memory.bytes.length/1024)+" KB total conventional address space\n");break;
   case "DATE":this.print("\n"+new Date().toLocaleDateString()+"\n");break;
   case "TIME":this.print("\n"+new Date().toLocaleTimeString()+"\n");break;
   case "CLS":this.output("\x1b[CLEAR]");break;
   case "REBOOT":this.print("\n");this.boot();return;
   default:this.print("\nBad command or file name: "+cmd+"\n");
  }this.prompt();
 }
}