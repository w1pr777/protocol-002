import http from 'node:http';
import {initializeApp, applicationDefault} from 'firebase-admin/app';
import {getDatabase} from 'firebase-admin/database';
import {getAuth} from 'firebase-admin/auth';
import {createLobby} from './lobby.mjs';
import {awards,applyAward,leaderboard} from './rating.mjs';
import {createSentinel,validEnvelope} from './sentinel.mjs';
import {createChessService} from './chess.mjs';
const lobby=createLobby();
const sentinel=createSentinel(),edge=createSentinel({limit:1200});
function audit(uid,code){console.warn(JSON.stringify({system:'SENTINEL',uid,code,at:Date.now()}));}

const projectId='protocol-002-cfae1';
const origins=new Set(['https://w1pr777.github.io','https://play.protocol002.ru']);
const app=initializeApp({credential:applicationDefault(),projectId,databaseURL:'https://protocol-002-cfae1-default-rtdb.europe-west1.firebasedatabase.app/'});
const auth=getAuth(app);
const chess=createChessService(getDatabase(app).ref('serverChessPrivate/v1'));
const store=getDatabase(app).ref('serverArenaPrivate/v1');
await store.once('value').then(s=>lobby.restore(s.val()));
const ratings=getDatabase(app).ref('serverRatingPrivate/experimental01');
let chain=Promise.resolve(),last=JSON.stringify(lobby.snapshot());
function serialized(fn){const job=chain.then(async()=>{const result=fn();const snap=lobby.snapshot(),json=JSON.stringify(snap);if(json!==last){await store.set(snap);last=json;}if(process.env.EXPERIMENTAL_RATING==='true'){for(const [key,m] of snap.matches){if(m.state.phase!=='done'||m.ratingSettled)continue;for(const a of awards(m.state))await ratings.child(a.uid).transaction(p=>applyAward(p,key,a));m.ratingSettled=true;}const settled=lobby.snapshot(),encoded=JSON.stringify(settled);if(encoded!==last){await store.set(settled);last=encoded;}}return result;});chain=job.catch(()=>{});return job;}
let ticking=false;setInterval(()=>{if(ticking)return;ticking=true;serialized(()=>lobby.advance()).catch(e=>console.error('Arena persistence failed',e.code||'error')).finally(()=>{ticking=false})},1000).unref();
const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Vary','Origin');
  if(origins.has(req.headers.origin))res.setHeader('Access-Control-Allow-Origin',req.headers.origin);
  const send=(status,data)=>{res.writeHead(status);res.end(JSON.stringify(data));};
  if(req.method==='OPTIONS'){if(!origins.has(req.headers.origin))return send(403,{error:'origin'});res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');return send(204,null);}
  if(!['GET','POST'].includes(req.method))return send(405,{error:'method'});
  const path=new URL(req.url,'http://localhost').pathname;
  if(req.method==='GET'&&(path==='/'||path==='/health'))return send(200,{service:'protocol002-command',version:'1.0.0',sentinel:true,experimentalRating:process.env.EXPERIMENTAL_RATING==='true',experimentalMatches:true,lobbyEnabled:true,status:'online',ratingEnabled:false,matchAuthority:false});
  const chessAction=path==='/v1/chess'&&req.method==='POST';
  const board=path==='/v1/leaderboard'&&req.method==='GET';
  const rating=path==='/v1/rating'&&req.method==='GET';
  const session=path==='/v1/session'&&req.method==='GET';
  const action=path==='/v1/lobby'&&req.method==='POST';
  const match=path==='/v1/match'&&req.method==='POST';
  if(!chessAction&&!board&&!rating&&!session&&!action&&!match)return send(404,{error:'not_found'});
  if(!edge.allow(req.socket.remoteAddress||'unknown')){res.setHeader('Retry-After','60');return send(429,{error:'rate_limited'});}
  if(req.headers.origin&&!origins.has(req.headers.origin))return send(403,{error:'origin'});
  const token=/^Bearer ([^ ]+)$/.exec(req.headers.authorization||'')?.[1];
  if(!token)return send(401,{error:'authentication_required'});
  let user;
  try{user=await auth.verifyIdToken(token,true);}catch(e){return send(401,{error:'authentication_failed'});}
  if(user.firebase?.sign_in_provider==='anonymous')return send(403,{error:'registered_account_required'});
  if(!sentinel.allow(user.uid)){res.setHeader('Retry-After','60');return send(429,{error:'rate_limited'});}
  if(board){try{return send(200,leaderboard((await ratings.once('value')).val(),user.uid));}catch(e){return send(503,{error:'leaderboard_unavailable'});}}
  if(rating){try{const p=(await ratings.child(user.uid).once('value')).val()||{rp:1000,xp:0,history:{}};return send(200,{experimental:true,rp:p.rp,xp:p.xp,history:Object.entries(p.history||{}).slice(-10).map(([matchId,a])=>({matchId,...a}))});}catch(e){return send(503,{error:'rating_unavailable'});}}
  if(session)return send(200,{authenticated:true,ratingEnabled:false,matchAuthority:false});
  try{
   let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>4096){return send(413,{error:'body_too_large'});}chunks.push(chunk);}
   const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(chessAction){try{return send(200,await chess(user.uid,body));}catch(e){return send(400,{error:['invalid_action','invalid_time','already_in_game','capacity','invalid_id','not_found','unavailable','forbidden','not_active','not_your_turn','invalid_move','move_limit'].includes(e.message)?e.message:'chess_unavailable'});}}
   if(!validEnvelope(body,match?'match':'lobby')){audit(user.uid,'invalid_envelope');return send(400,{error:'invalid_request'});}
   if(match){if(typeof body?.matchId!=='string'||!['status','move'].includes(body.action)||body.action==='move'&&!body.move)return send(400,{error:'invalid_request'});return send(200,await serialized(()=>lobby.match(user.uid,body.matchId,body.action==='move'?body.move:undefined)));}
   if(!['join','status','ready','leave'].includes(body?.action))return send(400,{error:'invalid_action'});
   return send(200,await serialized(()=>lobby.command(user.uid,body.action,body.nick)));
  }catch(e){if(['invalid_move','move_locked'].includes(e.message))audit(user.uid,e.message);return send(400,{error:['move_locked','invalid_nick','queue_busy','not_ready_phase','not_in_queue','match_not_found','invalid_move'].includes(e.message)?e.message:'invalid_request'});}
});
server.requestTimeout=10000;
server.headersTimeout=10000;
server.listen(Number(process.env.PORT||8080),'0.0.0.0');
