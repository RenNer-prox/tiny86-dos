import {TinyDOS} from "./dos.js";
import {REGISTER_NAMES} from "./cpu.js";
const screen=document.querySelector("#screen"),form=document.querySelector("#command-form"),input=document.querySelector("#command");
let dos;
function renderRegisters(){const el=document.querySelector("#registers");el.innerHTML="";for(const n of REGISTER_NAMES){const d=document.createElement("div");d.className="reg";const b=document.createElement("b"),s=document.createElement("span");b.textContent=dos.cpu.get(n).toString(16).toUpperCase().padStart(4,"0");s.textContent=n;d.append(b,s);el.append(d);}}
function output(text){if(text==="\x1b[CLEAR]"){screen.textContent="";return;}screen.textContent+=text;screen.scrollTop=screen.scrollHeight;renderRegisters();}
function start(){dos=new TinyDOS({output});document.querySelector("#ram-total").textContent="1 MiB";document.querySelector("#ram-used").textContent=dos.used+" B";document.querySelector("#machine-state").textContent="RUNNING";renderRegisters();}
form.addEventListener("submit",e=>{e.preventDefault();const cmd=input.value;screen.textContent+=""+cmd+"\n";input.value="";try{dos.command(cmd);}catch(err){screen.textContent+="ERROR: "+err.message+"\n";dos.prompt();}renderRegisters();});
document.querySelector("#reset").addEventListener("click",()=>{screen.textContent="";start();input.focus();});
start();input.focus();