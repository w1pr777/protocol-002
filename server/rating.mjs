export function awards(state){
 if(state.phase!=='done'||state.cancelled)return [];
 const rows=Object.entries(state.players).sort(([a,x],[b,y])=>y.hp-x.hp||(y.outRound||0)-(x.outRound||0)||a.localeCompare(b));
 return rows.map(([uid,p],i)=>{const place=i+1,kills=p.kills||0;return {uid,nick:p.name,win:p.hp>0,place,kills,players:rows.length,rp:[100,60,30,10,10,-10,-10,-30,-30,-30][i]+10*kills,xp:50+50*kills+(place<=3?100:0)+(p.hp>0?250:0)+10*Math.max(0,(p.outRound||state.round-1)-1)}});
}
export function applyAward(profile,matchId,award){
 const p=profile||{rp:1000,xp:0,history:{}};
 if(Object.hasOwn(p.history||{},matchId))return undefined;
 const rp=Math.max(0,p.rp+award.rp);
 const {uid,...details}=award;
 return {rp,nick:award.nick||p.nick||'Оператор',xp:p.xp+award.xp,history:{...p.history,[matchId]:{...details,rp:rp-p.rp,totalRP:rp}}};
}

export function leaderboard(profiles,uid){
 const all=Object.entries(profiles||{}).filter(([,p])=>p&&Number.isSafeInteger(p.rp)&&p.rp>=0&&Object.keys(p.history||{}).length>0).map(([id,p])=>{const history=Object.values(p.history);return {id,nick:typeof p.nick==='string'?p.nick.slice(0,24):'Оператор',rp:p.rp,matches:history.length,wins:history.filter(a=>a.win===true).length,kills:history.reduce((n,a)=>n+(Number.isSafeInteger(a.kills)&&a.kills>=0?a.kills:0),0)};}).sort((a,b)=>b.rp-a.rp||a.id.localeCompare(b.id));
 const rows=all.map(({id,...p},i)=>({...p,position:i+1,self:id===uid}));
 return {experimental:true,total:rows.length,rows:rows.slice(0,100),personal:rows.find(p=>p.self)||null};
}
