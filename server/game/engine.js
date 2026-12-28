const ROLES = require("./roles");
const byId = Object.fromEntries(ROLES.map(r=>[r.id,r]));
const shuffle = a => { const x=[...a]; for(let i=x.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[x[i],x[j]]=[x[j],x[i]];} return x; };
function distribution(count, enabled=[]) {
  if(count<5||count>20) throw Error("A game needs 5–20 players.");
  const mafiaCount = Math.max(1, Math.floor((count-1)/4));
  const pool = ["godfather","mafioso","consigliere","consort","janitor","blackmailer","framer"];
  const chosenMafia = shuffle(pool).slice(0,mafiaCount);
  if(!chosenMafia.includes("godfather")) chosenMafia[0]="godfather";
  const town = ["doctor","detective","sheriff","bodyguard","villager","villager","villager","mayor","veteran","medium","tracker","lookout","escort","vigilante"];
  const neutralPool = ["jester","survivor","executioner","arsonist","serial_killer","amnesiac","witch"];
  const chosen=[];
  const extra = shuffle(enabled.filter(id=>byId[id] && !["villager"].includes(id)));
  const neutralSlots = count>=8 ? 1 : 0;
  chosen.push(...chosenMafia);
  if(neutralSlots && extra.some(id=>byId[id].team==="Neutral")) chosen.push(extra.find(id=>byId[id].team==="Neutral"));
  while(chosen.length<count) {
    const next=town.shift() || "villager";
    chosen.push(next);
  }
  // Keep exact player count; extra enabled roles replace ordinary villagers only.
  for(const id of extra) {
    if(chosen.includes(id)) continue;
    const i=chosen.lastIndexOf("villager");
    if(i>=0) chosen[i]=id;
  }
  return shuffle(chosen.slice(0,count));
}
function publicState(room, viewerId) {
  const p=room.players.get(viewerId);
  return {
    code:room.code, hostId:room.hostId, status:room.status, phase:room.phase, phaseEndsAt:room.phaseEndsAt,
    settings:room.settings,
    players:[...room.players.values()].map(x=>({id:x.id,name:x.name,avatar:x.avatar,ready:x.ready,alive:x.alive,connected:x.connected,role:room.status==="finished"?x.role:null,host:x.id===room.hostId})),
    me:p?{id:p.id,role:p.role?byId[p.role]:null,alive:p.alive}:null,
    events:room.events.slice(-30),
    votes:room.phase==="vote"?{count:Object.keys(room.votes).length,total:[...room.players.values()].filter(x=>x.alive).length}:null,
    result:room.result||null
  };
}
function makeRoom(code, host, settings={}) {
 return {code,hostId:host.id,status:"lobby",phase:"lobby",phaseEndsAt:null,players:new Map([[host.id,{...host,ready:true,alive:true,connected:true,role:null}]]),settings:{private:false,password:null,daySeconds:60,nightSeconds:35,discussionSeconds:60,voteSeconds:30,enabledRoles:[],...settings},events:[],actions:[],votes:{},night:0,startedAt:null,result:null};
}
function assignRoles(room) {
 const players=[...room.players.values()], assigned=distribution(players.length,room.settings.enabledRoles);
 players.forEach((p,i)=>{p.role=assigned[i];p.alive=true;p.ready=false;});
 room.status="playing"; room.phase="night"; room.night=1; room.startedAt=Date.now(); room.phaseEndsAt=Date.now()+room.settings.nightSeconds*1000; room.actions=[]; room.votes={};
}
function winCheck(room) {
 const alive=[...room.players.values()].filter(p=>p.alive), mafia=alive.filter(p=>byId[p.role]?.team==="Mafia").length;
 const hostile=alive.filter(p=>["arsonist","serial_killer"].includes(p.role)).length;
 const town=alive.filter(p=>byId[p.role]?.team==="Village").length;
 if(!alive.length) return "Draw";
 if(mafia===0 && hostile===0) return "Village";
 if(mafia>0 && mafia>=town+hostile) return "Mafia";
 if(mafia===0 && hostile>0 && town===0) return "Neutral";
 return null;
}
function resolveNight(room) {
 const alive=[...room.players.values()].filter(p=>p.alive), actions=room.actions;
 const blocked=new Set(actions.filter(a=>["consort","escort"].includes(a.actorRole)).map(a=>a.target));
 const valid=actions.filter(a=>!blocked.has(a.actorId));
 const protectedIds=new Set(valid.filter(a=>["doctor","bodyguard","survivor"].includes(a.actorRole)).map(a=>a.target));
 const kills=[];
 const mafia=valid.filter(a=>byId[a.actorRole]?.team==="Mafia" && ["godfather","mafioso"].includes(a.actorRole)).sort((a,b)=>a.actorRole==="godfather"?-1:1)[0];
 if(mafia) kills.push(mafia.target);
 for(const a of valid) if(["serial_killer","vigilante"].includes(a.actorRole)) kills.push(a.target);
 for(const id of new Set(kills)) if(!protectedIds.has(id)){const target=room.players.get(id);if(target?.alive)target.alive=false;}
 const results=[...room.players.values()].filter(p=>!p.alive && p.role).map(p=>({id:p.id,name:p.name,role:p.role}));
 room.events.push({type:"night",text:results.length?`Night ${room.night}: ${results.map(x=>x.name).join(", ")} were eliminated.`:`Night ${room.night}: No one was eliminated.`,results});
 return results;
}
function finish(room,winner) {
 room.status="finished"; room.phase="result"; room.phaseEndsAt=null;
 room.result={winner,startedAt:room.startedAt,endedAt:Date.now(),durationMs:Date.now()-room.startedAt,players:[...room.players.values()].map(p=>({id:p.id,name:p.name,role:p.role,alive:p.alive})),votes:room.totalVotes||0};
}
module.exports={ROLES,byId,makeRoom,publicState,assignRoles,resolveNight,winCheck,finish};
