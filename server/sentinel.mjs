export function createSentinel({clock=Date.now,limit=60,windowMs=60000,maxKeys=5000}={}){
 const buckets=new Map();
 function allow(key){const now=clock();for(const [k,b] of buckets)if(b.until<=now)buckets.delete(k);let b=buckets.get(key);if(!b){if(buckets.size>=maxKeys)return false;b={count:0,until:now+windowMs};buckets.set(key,b);}return ++b.count<=limit;}
 return {allow};
}
export function validEnvelope(body,kind){
 if(!body||typeof body!=='object'||Array.isArray(body))return false;
 const allowed=kind==='match'?['action','matchId','move']:['action','nick'];
 if(Object.keys(body).some(k=>!allowed.includes(k)))return false;
 if(kind==='match'){
 if(typeof body.matchId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(body.matchId)||!['status','move'].includes(body.action))return false;
 if(body.action==='status')return body.move===undefined;
 const m=body.move;return !!m&&typeof m==='object'&&!Array.isArray(m)&&Object.keys(m).every(k=>['round','actions'].includes(k))&&Number.isSafeInteger(m.round)&&m.round>0&&Array.isArray(m.actions)&&m.actions.length>=1&&m.actions.length<=2&&m.actions.every(a=>typeof a==='string'&&a.length<=140);
 }
 return ['join','status','ready','leave'].includes(body.action)&&(body.nick===undefined||typeof body.nick==='string'&&body.nick.length<=24);
}
