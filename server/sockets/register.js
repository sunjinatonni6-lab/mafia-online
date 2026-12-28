const {z}=require("zod");
const crypto=require("crypto");
const {makeRoom,publicState,assignRoles,resolveNight,winCheck,finish,byId}=require("../game/engine");
const rooms=new Map(), socketPlayers=new Map();
const nameSchema=z.string().trim().min(2).max(18).regex(/^[\p{L}\p{N}_ -]+$/u);
const sendError=(s,m)=>s.emit("error:message",m);
const code=()=>crypto.randomBytes(3).toString("hex").toUpperCase();
function roomFor(s){const ref=socketPlayers.get(s.id);return ref?rooms.get(ref.code):null;}
function playerFor(s){const r=roomFor(s);return r?.players.get(socketPlayers.get(s.id)?.id);}
function sync(io,r){for(const p of r.players.values()){const sock=[...io.sockets.sockets.values()].find(s=>s.id===p.socketId);if(sock)sock.emit("room:state",publicState(r,p.id));}}
function broadcast(io,r,event,data){io.to(r.code).emit(event,data);}
function addEvent(r,type,text){r.events.push({type,text,at:Date.now()});r.events=r.events.slice(-100);}
function transition(io,r,phase,seconds){r.phase=phase;r.phaseEndsAt=Date.now()+seconds*1000;broadcast(io,r,"phase:changed",{phase,phaseEndsAt:r.phaseEndsAt});sync(io,r);}
function endDay(io,r){const alive=[...r.players.values()].filter(p=>p.alive), counts={};for(const [voter,target] of Object.entries(r.votes)){const p=r.players.get(voter);if(p?.alive)counts[target]=(counts[target]||0)+(p.role==="mayor"&&p.revealed?2:1);}
 const sorted=Object.entries(counts).sort((a,b)=>b[1]-a[1]);let eliminated=null;
 if(sorted.length && (!sorted[1]||sorted[0][1]>sorted[1][1])){eliminated=r.players.get(sorted[0][0]);if(eliminated?.alive)eliminated.alive=false;}
 r.totalVotes=(r.totalVotes||0)+Object.keys(r.votes).length;addEvent(r,"vote",eliminated?`${eliminated.name} was voted out.`:"The vote ended in a tie. No one was eliminated.");
 if(eliminated?.role==="jester"){finish(r,"Jester");broadcast(io,r,"game:finished",r.result);sync(io,r);return;}
 const winner=winCheck(r);if(winner){finish(r,winner);broadcast(io,r,"game:finished",r.result);sync(io,r);return;}
 transition(io,r,"night",r.settings.nightSeconds);r.night++;r.actions=[];r.votes={};sync(io,r);
}
function timerLoop(io){setInterval(()=>{for(const r of rooms.values()){if(r.status!=="playing"||!r.phaseEndsAt||Date.now()<r.phaseEndsAt)continue;
 if(r.phase==="night"){const out=resolveNight(r);const winner=winCheck(r);if(winner){finish(r,winner);broadcast(io,r,"game:finished",r.result);}else{r.events.push({type:"night-result",text:out.length?`Eliminated: ${out.map(x=>x.name).join(", ")}`:"Nobody was eliminated."});transition(io,r,"discussion",r.settings.discussionSeconds);}}
 else if(r.phase==="discussion")transition(io,r,"vote",r.settings.voteSeconds);
 else if(r.phase==="vote")endDay(io,r);
 sync(io,r);
 }},500);}
function registerSockets(io){
 timerLoop(io);
 io.on("connection",socket=>{
  socket.on("profile:join",raw=>{
   const parsed=z.object({name:nameSchema,avatar:z.string().max(16).optional()}).safeParse(raw);
   if(!parsed.success)return sendError(socket,"Choose a 2–18 character username.");
   socket.data.player={id:crypto.randomUUID(),name:parsed.data.name,avatar:parsed.data.avatar||"🕵️",ready:false,alive:true,connected:true,role:null,socketId:socket.id};
   socket.emit("profile:ready",{id:socket.data.player.id,name:socket.data.player.name});
  });
  socket.on("room:create",raw=>{
   if(!socket.data.player)return sendError(socket,"Set a username first.");
   if(socketPlayers.has(socket.id))return sendError(socket,"Leave your current room first.");
   const parsed=z.object({private:z.boolean().default(false),password:z.string().max(32).optional(),daySeconds:z.number().int().min(20).max(180).default(60),nightSeconds:z.number().int().min(15).max(120).default(35),discussionSeconds:z.number().int().min(20).max(180).default(60),voteSeconds:z.number().int().min(15).max(90).default(30),enabledRoles:z.array(z.string()).max(20).default([])}).safeParse(raw||{});
   if(!parsed.success)return sendError(socket,"Invalid room settings.");
   const c=code(),r=makeRoom(c,socket.data.player,parsed.data);r.players.get(socket.data.player.id).socketId=socket.id;
   rooms.set(c,r);socketPlayers.set(socket.id,{code:c,id:socket.data.player.id});socket.join(c);socket.emit("room:created",{code:c});sync(io,r);
  });
  socket.on("room:join",raw=>{
   if(!socket.data.player)return sendError(socket,"Set a username first.");
   if(socketPlayers.has(socket.id))return sendError(socket,"Leave your current room first.");
   const p=z.object({code:z.string().length(6),password:z.string().max(32).optional()}).safeParse(raw);
   if(!p.success)return sendError(socket,"Enter a valid six-character room code.");
   const r=rooms.get(p.data.code.toUpperCase());
   if(!r)return sendError(socket,"Room not found.");
   if(r.status!=="lobby")return sendError(socket,"This match has already started.");
   if(r.players.size>=20)return sendError(socket,"Room is full.");
   if(r.settings.private&&r.settings.password!==p.data.password)return sendError(socket,"Incorrect room password.");
   const player={...socket.data.player,ready:false,alive:true,connected:true,socketId:socket.id};
   r.players.set(player.id,player);socketPlayers.set(socket.id,{code:r.code,id:player.id});socket.join(r.code);addEvent(r,"system",`${player.name} joined.`);sync(io,r);
  });
  socket.on("player:ready",value=>{const r=roomFor(socket),p=playerFor(socket);if(!r||r.status!=="lobby"||!p)return;p.ready=!!value;sync(io,r);});
  socket.on("game:start",()=>{
   const r=roomFor(socket),p=playerFor(socket);if(!r||!p||r.hostId!==p.id)return sendError(socket,"Only the host can start the game.");
   if(r.players.size<5)return sendError(socket,"At least 5 players are required.");
   if(r.players.size>20)return sendError(socket,"Maximum 20 players.");
   if([...r.players.values()].some(x=>!x.ready&&x.id!==r.hostId))return sendError(socket,"Wait until every player is ready.");
   assignRoles(r);addEvent(r,"system","The game has started.");sync(io,r);broadcast(io,r,"game:started",{phase:"night",phaseEndsAt:r.phaseEndsAt});
  });
  socket.on("room:leave",()=>leave(io,socket));
  socket.on("player:kick",targetId=>{const r=roomFor(socket),p=playerFor(socket);if(!r||!p||p.id!==r.hostId||r.status!=="lobby")return sendError(socket,"Host permission required in lobby.");const target=r.players.get(targetId);if(!target||target.id===p.id)return;const ts=[...io.sockets.sockets.values()].find(s=>s.id===target.socketId);if(ts){ts.leave(r.code);socketPlayers.delete(ts.id);ts.emit("room:kicked");}r.players.delete(targetId);sync(io,r);});
  socket.on("chat:send",raw=>{
   const r=roomFor(socket),p=playerFor(socket);if(!r||!p)return;
   const q=z.object({channel:z.enum(["public","mafia","dead"]),message:z.string().trim().min(1).max(500)}).safeParse(raw);if(!q.success)return sendError(socket,"Message must be 1–500 characters.");
   const mafia=byId[p.role]?.team==="Mafia";
   if(q.data.channel==="public"&&(!p.alive||r.phase==="night"))return sendError(socket,"Public chat is unavailable.");
   if(q.data.channel==="mafia"&&(!p.alive||!mafia))return sendError(socket,"Mafia chat is restricted to living Mafia.");
   if(q.data.channel==="dead"&&p.alive)return sendError(socket,"Dead chat is for eliminated players.");
   const msg={id:crypto.randomUUID(),name:p.name,message:q.data.message,channel:q.data.channel,at:Date.now()};
   const recipients=[...r.players.values()].filter(x=>q.data.channel==="public"?x.alive:q.data.channel==="dead"?!x.alive:x.alive&&byId[x.role]?.team==="Mafia");
   for(const target of recipients){const ts=[...io.sockets.sockets.values()].find(s=>s.id===target.socketId);ts?.emit("chat:message",msg);}
  });
  socket.on("night:action",raw=>{
   const r=roomFor(socket),p=playerFor(socket);if(!r||!p||r.phase!=="night"||!p.alive)return sendError(socket,"Night action unavailable.");
   const q=z.object({targetId:z.string().uuid()}).safeParse(raw);if(!q.success)return sendError(socket,"Invalid target.");
   const target=r.players.get(q.data.targetId);if(!target?.alive||target.id===p.id&&p.role!=="doctor")return sendError(socket,"Invalid target.");
   const actionable=["godfather","mafioso","consigliere","consort","janitor","blackmailer","framer","doctor","detective","bodyguard","sheriff","vigilante","veteran","medium","tracker","lookout","escort","serial_killer","arsonist","witch","survivor"];
   if(!actionable.includes(p.role))return sendError(socket,"Your role has no night action.");
   r.actions=r.actions.filter(a=>a.actorId!==p.id);r.actions.push({actorId:p.id,actorRole:p.role,target:q.data.targetId});
   socket.emit("night:submitted",{ok:true});});
  socket.on("vote:cast",raw=>{
   const r=roomFor(socket),p=playerFor(socket);if(!r||!p||r.phase!=="vote"||!p.alive)return sendError(socket,"Voting unavailable.");
   const q=z.object({targetId:z.string().uuid()}).safeParse(raw);if(!q.success)return sendError(socket,"Invalid vote.");
   const target=r.players.get(q.data.targetId);if(!target?.alive||target.id===p.id)return sendError(socket,"Choose a living player other than yourself.");
   r.votes[p.id]=target.id;socket.emit("vote:submitted",{ok:true});broadcast(io,r,"vote:progress",{count:Object.keys(r.votes).length,total:[...r.players.values()].filter(x=>x.alive).length});
  });
  socket.on("player:reveal-mayor",()=>{const r=roomFor(socket),p=playerFor(socket);if(r&&p?.role==="mayor"&&p.alive){p.revealed=true;sync(io,r);}});
  socket.on("disconnect",()=>{const r=roomFor(socket),p=playerFor(socket);if(r&&p){p.connected=false;p.socketId=null;sync(io,r);}socketPlayers.delete(socket.id);});
 });
}
function leave(io,socket){const r=roomFor(socket),p=playerFor(socket);if(!r||!p)return;socket.leave(r.code);socketPlayers.delete(socket.id);r.players.delete(p.id);if(r.hostId===p.id){const next=r.players.values().next().value;if(next)r.hostId=next.id;else rooms.delete(r.code);}if(r.players.size===0)rooms.delete(r.code);else sync(io,r);}
module.exports={registerSockets};
