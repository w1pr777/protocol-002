import {randomUUID} from 'node:crypto';
import {createMatch,validateMove,resolveRound} from './engine.mjs';
export function visibleState(s,uid){
 const own=s.players[uid],done=s.phase==='done';
 const players=Object.fromEntries(Object.entries(s.players).filter(([id,p])=>id===uid||done||s.phase==='battle'&&own.hp>0&&p.pos===own.pos).map(([id,p])=>[id,id===uid||done?p:(({ambush,...rest})=>rest)(p)]));
 return {host:s.host,phase:s.phase,matchId:s.matchId,round:s.round,weather:s.weather||'snow',radio:s.radio||[],zoneTarget:s.zoneTarget??12,supplies:s.supplies||{},deadline:s.deadline,players,totalCount:Object.keys(s.players).length,aliveCount:Object.values(s.players).filter(p=>p.hp>0).length,log:s.phase==='landing'?'Выбирайте высадку.':'Раунд обработан сервером.',feed:{[uid]:['РАУНД '+Math.max(1,s.round-1),'Раунд обработан сервером.']},kills:(s.kills||[]).filter(k=>k.by===uid||k.victim===uid).map(k=>({by:k.by,victim:k.victim,cause:k.cause}))};
}
export function createLobby({clock=Date.now,id=randomUUID}={}){
 let queue=null;const matches=new Map(),assignments=new Map();
 function advance(now=clock()){
  for(const [key,m] of matches)if(now-m.created>3600000&&m.state.phase==='done'){matches.delete(key);for(const uid of Object.keys(m.state.players))if(assignments.get(uid)===key)assignments.delete(uid);}
  for(const [key,m] of matches){let next=resolveRound(m.state,m.moves,now);if(next){m.missed=m.missed||{};for(const [uid,p] of Object.entries(next.players)){m.missed[uid]=m.moves[uid]?0:(m.missed[uid]||0)+1;if(p.hp>0&&m.missed[uid]>=3){p.hp=0;p.outRound=next.round-1;}}if(next.phase!=='done'&&Object.values(next.players).filter(p=>p.hp>0).length<=1)next.phase='done';if(next.phase==='done'&&Object.values(next.players).every(p=>p.hp<=0)&&Object.values(m.missed).every(n=>n>=3))next.cancelled=true;if(next.phase!=='done'&&next.round>60){next.phase='done';next.cancelled=true;for(const p of Object.values(next.players))if(p.hp>0){p.hp=0;p.outRound=next.round-1;}}}if(next){m.state=next;m.moves={};if(next.phase==='done')for(const uid of Object.keys(next.players))if(assignments.get(uid)===key)assignments.delete(uid);}}
  if(!queue)return;
  for(const [uid,p] of queue.players)if(now-p.seen>20000)queue.players.delete(uid);
  if(!queue.players.size){queue=null;return;}
  if(queue.phase==='search'){
   if(queue.players.size>=10||now>=queue.until&&queue.players.size>=4){queue.phase='ready';queue.until=now+20000;for(const p of queue.players.values())p.ready=false;}
   else if(now>=queue.until)queue.until=now+60000;
  }else if(queue.phase==='ready'){
   if(queue.players.size>=4&&[...queue.players.values()].every(p=>p.ready)){queue.phase='launch';queue.until=now+5000;}
   else if(now>=queue.until){for(const [uid,p] of queue.players)if(!p.ready)queue.players.delete(uid);if(!queue.players.size){queue=null;return;}queue.phase='search';queue.until=now+60000;}
  }else if(queue.phase==='launch'){
   if(queue.players.size<4){queue.phase='search';queue.until=now+60000;return;}
   if(now>=queue.until){const key=id(),state=createMatch(Object.fromEntries([...queue.players].map(([uid,p])=>[uid,p.nick])),key,now);matches.set(key,{state,created:now,moves:{}});for(const uid of queue.players.keys())assignments.set(uid,key);queue=null;}
  }
 }
 function view(uid,now){const key=assignments.get(uid);if(key)return {phase:'matched',matchId:key,serverTime:now};if(!queue?.players.has(uid))return {phase:'idle',serverTime:now};return {phase:queue.phase,id:queue.id,until:queue.until,serverTime:now,players:[...queue.players].map(([key,p])=>({nick:p.nick,ready:p.ready,self:key===uid}))};}
 function command(uid,action,nick){const now=clock();advance(now);
  if(action==='join'){if(assignments.has(uid))return view(uid,now);if(typeof nick!=='string'||!nick.trim()||nick.trim().length>24)throw Error('invalid_nick');if(!queue)queue={id:id(),phase:'search',until:now+60000,players:new Map()};if(!queue.players.has(uid)){if(queue.phase!=='search'||queue.players.size>=10)throw Error('queue_busy');queue.players.set(uid,{nick:nick.trim(),seen:now,ready:false});}}
  if(action==='leave'){queue?.players.delete(uid);}
  else if(queue?.players.has(uid)){const p=queue.players.get(uid);p.seen=now;if(action==='ready'){if(queue.phase!=='ready')throw Error('not_ready_phase');p.ready=true;}}
  else if(action==='ready')throw Error('not_in_queue');
  advance(now);return view(uid,now);
 }
 function match(uid,key,move){const now=clock();advance(now);const m=matches.get(key);if(!m||!Object.hasOwn(m.state.players,uid))throw Error('match_not_found');if(move!==undefined){if(move.round<m.state.round)return {state:visibleState(m.state,uid),sent:m.moves[uid]?.round||0,serverTime:now};if(!validateMove(m.state,uid,move))throw Error('invalid_move');if(Object.hasOwn(m.moves,uid)&&JSON.stringify(m.moves[uid].actions)!==JSON.stringify(move.actions))throw Error('move_locked');if(!Object.hasOwn(m.moves,uid))m.moves[uid]={round:move.round,actions:[...move.actions]};advance(now);}return {state:visibleState(m.state,uid),sent:m.moves[uid]?.round||0,serverTime:now};}
 return {command,advance,match,snapshot(){return {matches:[...matches],assignments:[...assignments]};},restore(s){for(const [k,v] of Object.values(s?.matches||{}).filter(Boolean))matches.set(k,{...v,moves:v.moves||{},missed:v.missed||{}});for(const [k,v] of Object.values(s?.assignments||{}).filter(Boolean))assignments.set(k,v);},getMatch(uid,key){const m=matches.get(key);return m&&Object.hasOwn(m.state.players,uid)?m.state:null;}};
}
