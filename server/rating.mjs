export function awards(state){
 if(state.phase!=='done')return [];
 const rows=Object.entries(state.players).sort(([a,x],[b,y])=>y.hp-x.hp||(y.outRound||0)-(x.outRound||0)||a.localeCompare(b));
 return rows.map(([uid,p],i)=>{const place=i+1,kills=p.kills||0;return {uid,place,kills,players:rows.length,rp:[100,60,30,10,10,-10,-10,-30,-30,-30][i]+10*kills,xp:50+50*kills+(place<=3?100:0)+(p.hp>0?250:0)+10*Math.max(0,(p.outRound||state.round-1)-1)}});
}
export function applyAward(profile,matchId,award){
 const p=profile||{rp:1000,xp:0,history:{}};
 if(Object.hasOwn(p.history||{},matchId))return undefined;
 const rp=Math.max(0,p.rp+award.rp);
 const {uid,...details}=award;
 return {rp,xp:p.xp+award.xp,history:{...p.history,[matchId]:{...details,rp:rp-p.rp,totalRP:rp}}};
}
