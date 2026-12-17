import {Chess} from 'chess.js';
import {randomBytes} from 'node:crypto';
const fail=x=>{throw Error(x)};
const clockOptions=[1,3,5,10,15];
export function chessCommand(root,uid,b,now=Date.now(),id=randomBytes(6).toString('hex')){
 root ||= {};root.games ||= {};root.players ||= {};root.queue ||= {};
 const games=root.games,players=root.players,queue=root.queue;
 const profile=u=>players[u] ||= {elo:1200,wins:0,losses:0,draws:0,history:{}};
 const active=()=>Object.values(games).find(g=>!g.result&&(g.w===uid||g.b===uid));
 const engine=g=>{const c=new Chess();for(const m of g.moves||[])c.move(m);return c};
 function finish(g,result,reason){if(g.result)return;g.result=result;g.reason=reason;g.ended=now;if(!g.b)return;
 const a=profile(g.w),z=profile(g.b),score=result==='w'?1:result==='b'?0:0.5,delta=g.rated===false?0:Math.round(32*(score-1/(1+10**((z.elo-a.elo)/400))));
 for(const [p,s,d] of [[a,score,delta],[z,1-score,-delta]]){p.elo+=d;p[s===1?'wins':s===0?'losses':'draws']++;p.history||={};p.history[g.id]={result:s,delta:d,at:now,elo:p.elo,moves:g.moves||[],rated:g.rated!==false};for(const k of Object.keys(p.history).slice(0,-30))delete p.history[k]}}
 function tick(g){if(g.result||!g.b)return;const c=engine(g),t=c.turn();if(now-g.at>=g[t+'ms'])finish(g,t==='w'?'b':'w','timeout')}
 function make(minutes){if(!clockOptions.includes(minutes))fail('invalid_time');if(active())fail('already_in_game');if(Object.keys(games).length>=500)fail('capacity');const g={id,w:uid,minutes,wms:minutes*60000,bms:minutes*60000,at:now,created:now,rated:b.rated!==false};games[id]=g;return g}
 for(const [k,g] of Object.entries(games)){if(!g.b&&!g.result&&now-g.created>600000)finish(g,'draw','expired');if(g.result&&now-g.ended>86400000)delete games[k]}
 for(const [u,q] of Object.entries(queue))if(now-q.at>30000)delete queue[u];
 let g;
 if(b.action==='profile')return {root,value:{profile:profile(uid)}};
 if(b.action==='leave_queue'){delete queue[uid];return {root,value:{}}}
 if(b.action==='create'){delete queue[uid];g=make(b.minutes)}
 else if(b.action==='queue'){g=active();if(!g){if(!clockOptions.includes(b.minutes))fail('invalid_time');const other=Object.keys(queue).find(u=>u!==uid&&queue[u].minutes===b.minutes&&(queue[u].rated!==false)===(b.rated!==false)&&!Object.values(games).some(x=>!x.result&&(x.w===u||x.b===u)));if(other){g=make(b.minutes);g.b=other;delete queue[other];delete queue[uid]}else{queue[uid]={minutes:b.minutes,at:now,rated:b.rated!==false};return {root,value:{waiting:true}}}}}
 else if(b.action==='resume'){g=active();if(!g)return {root,value:{}}}
 else {if(typeof b.id!=='string'||!/^[a-f0-9]{12}$/.test(b.id))fail('invalid_id');g=games[b.id];if(!g)fail('not_found');
 if(b.action==='join'){if(g.w!==uid&&g.b!==uid){if(g.b||g.result||active())fail('unavailable');g.b=uid;g.at=now;delete queue[uid]}}
 else if(b.action!=='watch'&&g.w!==uid&&g.b!==uid)fail('forbidden');
 }
 tick(g);
 if(b.action==='draw'&&!g.result&&g.b){const color=g.w===uid?'w':'b';if(g.drawOffer&&g.drawOffer!==color)finish(g,'draw','agreement');else g.drawOffer=color;}
 if(b.action==='move'){if(g.result||!g.b)fail('not_active');const c=engine(g),t=c.turn();if(g[t]!==uid)fail('not_your_turn');if(!b.move||typeof b.move.from!=='string'||typeof b.move.to!=='string'||!(/^[a-h][1-8]$/).test(b.move.from)||!(/^[a-h][1-8]$/).test(b.move.to)||b.move.promotion&&!['q','r','b','n'].includes(b.move.promotion))fail('invalid_move');if((g.moves||[]).length>=600)fail('move_limit');let m;try{m=c.move({from:b.move.from,to:b.move.to,promotion:b.move.promotion})}catch{fail('invalid_move')}g[t+'ms']-=Math.max(0,now-g.at);g.at=now;delete g.drawOffer;(g.moves||=[]).push(m.san);if(c.isCheckmate())finish(g,t,'mate');else if(c.isDraw())finish(g,'draw','draw');else if(g.moves.length>=600)finish(g,'draw','limit')}
 if(b.action==='resign'&&!g.result)finish(g,g.b?(g.w===uid?'b':'w'):'draw','resign');
 const c=engine(g),t=c.turn(),view={id:g.id,color:g.w===uid?'w':g.b===uid?'b':null,started:!!g.b,moves:g.moves||[],result:g.result||null,reason:g.reason||null,wms:Math.max(0,g.wms-(!g.result&&g.b&&t==='w'?now-g.at:0)),bms:Math.max(0,g.bms-(!g.result&&g.b&&t==='b'?now-g.at:0)),minutes:g.minutes,rated:g.rated!==false,drawOffer:g.drawOffer||null};
 return {root,value:{game:view,profile:profile(uid)}};
}
export function createChessService(ref){return async(uid,b)=>{if(!b||!['profile','create','queue','leave_queue','resume','join','watch','status','move','resign','draw'].includes(b.action))fail('invalid_action');let value,error;const now=Date.now(),id=randomBytes(6).toString('hex');const tx=await ref.transaction(root=>{try{const r=chessCommand(structuredClone(root),uid,b,now,id);value=r.value;error=null;return r.root}catch(e){error=e;return root||{initialized:true}}});if(error)throw error;if(!tx.committed)throw Error('unavailable');return value}}
