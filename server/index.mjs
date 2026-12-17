import http from 'node:http';
import {initializeApp, applicationDefault} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
const projectId='protocol-002-cfae1';
const origin='https://w1pr777.github.io';
const app=initializeApp({credential:applicationDefault(),projectId});
const auth=getAuth(app);
const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Vary','Origin');
  if(req.headers.origin===origin)res.setHeader('Access-Control-Allow-Origin',origin);
  const send=(status,data)=>{res.writeHead(status);res.end(JSON.stringify(data));};
  if(req.method==='OPTIONS'){if(req.headers.origin!==origin)return send(403,{error:'origin'});res.setHeader('Access-Control-Allow-Methods','GET, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Authorization');return send(204,null);}
  if(req.method!=='GET')return send(405,{error:'method'});
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/'||path==='/health')return send(200,{service:'protocol002-command',version:'0.7.5.1a',status:'online',ratingEnabled:false,matchAuthority:false});
  if(path!=='/v1/session')return send(404,{error:'not_found'});
  const token=/^Bearer ([^ ]+)$/.exec(req.headers.authorization||'')?.[1];
  if(!token)return send(401,{error:'authentication_required'});
  try{const user=await auth.verifyIdToken(token,true);if(user.firebase?.sign_in_provider==='anonymous')return send(403,{error:'registered_account_required'});return send(200,{authenticated:true,ratingEnabled:false,matchAuthority:false});}
  catch(e){return send(401,{error:'authentication_failed'});}
});
server.requestTimeout=10000;
server.headersTimeout=10000;
server.listen(Number(process.env.PORT||8080),'0.0.0.0');
