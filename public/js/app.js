import { initLobby } from "./lobby.js";
import { renderRoles } from "./roles.js";
import { showRules } from "./rules.js";
const socket=io({transports:["websocket","polling"]});
window.MAFIA={socket,player:null,room:null};
const $=s=>document.querySelector(s);
const modalRoot=$("#modalRoot");
function toast(message){const el=document.createElement("div");el.className="toast";el.textContent=message;$("#toastRoot").append(el);setTimeout(()=>el.remove(),3200);}
function modal(title,body,submitLabel,handler){modalRoot.innerHTML=`<div class="modal-backdrop"><div class="modal"><h2>${title}</h2>${body}<div class="modal-actions"><button class="secondary" id="cancelModal">Cancel</button><button class="primary" id="submitModal">${submitLabel}</button></div></div></div>`;$("#cancelModal").onclick=()=>modalRoot.innerHTML="";$("#submitModal").onclick=handler;modalRoot.querySelector(".modal-backdrop").onclick=e=>{if(e.target.classList.contains("modal-backdrop"))modalRoot.innerHTML="";};}
function usernameThen(next){if(MAFIA.player)return next();modal("Enter the city",`<p class="muted">Choose a display name to join the game.</p><label class="field"><span>USERNAME</span><input id="username" maxlength="18" minlength="2" placeholder="Your name" autocomplete="nickname"></label>`,"Continue",()=>{const name=$("#username").value.trim();if(name.length<2)return toast("Name must contain at least 2 characters.");socket.emit("profile:join",{name});window.afterProfile=next;});}
socket.on("profile:ready",p=>{MAFIA.player=p;$("#userPill").textContent=p.name.toUpperCase();modalRoot.innerHTML="";window.afterProfile?.();window.afterProfile=null;});
socket.on("error:message",toast);
socket.on("room:created",({code})=>toast(`Room ${code} created.`));
socket.on("room:kicked",()=>{MAFIA.room=null;toast("You were removed from the room.");location.reload();});
socket.on("room:state",state=>{MAFIA.room=state;initLobby(state);});
socket.on("chat:message",m=>window.addChatMessage?.(m));
socket.on("phase:changed",()=>{});
socket.on("game:finished",r=>toast(`${r.winner} wins!`));
socket.on("connect_error",()=>toast("Connection issue. Retrying…"));
$("#playBtn").onclick=()=>usernameThen(()=>showJoin());
$("#joinBtn").onclick=()=>usernameThen(()=>showJoin());
$("#createBtn").onclick=()=>usernameThen(()=>showCreate());
function showJoin(){modal("Join a room",`<p class="muted">Ask the host for their six-character room code.</p><label class="field"><span>ROOM CODE</span><input id="roomCode" maxlength="6" placeholder="ABC123" style="text-transform:uppercase"></label><label class="field"><span>PASSWORD (IF REQUIRED)</span><input id="roomPassword" type="password" maxlength="32" placeholder="Optional"></label>`,"Join room",()=>{socket.emit("room:join",{code:$("#roomCode").value.trim().toUpperCase(),password:$("#roomPassword").value});modalRoot.innerHTML="";});}
function showCreate(){modal("Create a room",`<p class="muted">Set up a private table for your group.</p><label class="field"><span>ROOM VISIBILITY</span><select id="visibility"><option value="true">Private room</option><option value="false">Public room</option></select></label><label class="field"><span>ROOM PASSWORD (OPTIONAL)</span><input id="createPassword" type="password" maxlength="32" placeholder="Optional"></label><label class="field"><span>NIGHT LENGTH</span><select id="nightLength"><option value="35">35 seconds</option><option value="45">45 seconds</option><option value="60">60 seconds</option></select></label>`,"Create room",()=>{socket.emit("room:create",{private:$("#visibility").value==="true",password:$("#createPassword").value||undefined,nightSeconds:Number($("#nightLength").value)});modalRoot.innerHTML="";});}
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{const v=b.dataset.view;if(v==="roles")renderRoles();else showRules();}));
$("#soundBtn").onclick=()=>toast("Sound settings will be available when audio assets are configured.");
