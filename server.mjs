import { rssArticles } from './dist/news.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { providers } from './dist/feeds.js';
import { fetchHub, hubIndex } from './hosting/aircraft.mjs';

const root=fileURLToPath(new URL('./dist',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.csv':'text/csv; charset=utf-8','.webp':'image/webp','.woff2':'font/woff2'};
const sources=new Map(providers.map(source=>[source.id,source]));
const caches=new Map();
const hubs=new Map();
const pending=new Map();

async function requestFeed(source){
  const existing=caches.get(source.id);
  if(existing && Date.now()-existing.at<300000) return existing.body;
  if(pending.has(source.id)) return pending.get(source.id);
  const request=(async()=>{
    const upstream=await fetch(source.url,{signal:AbortSignal.timeout(10000),redirect:'error',headers:{'User-Agent':'ProjectGodview/0.1 (source-linked public event dashboard)','Accept':source.format==='rss'?'application/rss+xml, application/xml':'application/geo+json, application/json'}});
    if(!upstream.ok) throw Error('Upstream status '+upstream.status);
    const body=JSON.stringify(source.format==='rss'?rssArticles(await upstream.text()):await upstream.json());
    caches.set(source.id,{at:Date.now(),body});
    return body;
  })();
  pending.set(source.id,request);
  try{return await request;}finally{pending.delete(source.id);}
}

const server=createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'}).end();return;}
  const send=(status,type,body)=>res.writeHead(status,{'Content-Type':type}).end(req.method==='HEAD'?null:body);
  let path;
  try{path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}
  catch{send(400,'text/plain','Invalid URL');return;}
  if(path.startsWith('/api/feeds/')){
    const source=sources.get(path.substring(11));
    if(!source){send(404,'application/json','{"error":"Unknown feed"}');return;}
    try{send(200,mime['.json'],await requestFeed(source));}
    catch{send(502,'application/json','{"error":"Upstream feed unavailable"}');}
    return;
  }
  if(path.startsWith('/api/aircraft/')){
    const index=hubIndex(path), held=hubs.get(index);
    if(index==null){send(404,'application/json','{"error":"Unknown area"}');return;}
    try{
      if(!held||Date.now()-held.at>60000) hubs.set(index,{at:Date.now(),body:JSON.stringify({rows:await fetchHub(index)})});
      send(200,mime['.json'],hubs.get(index).body);
    }catch{send(502,'application/json','{"error":"Aircraft feed unavailable"}');}
    return;
  }
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));
  if(!file.startsWith(root+sep)||!mime[extname(file)]){send(404,'text/plain','Not found');return;}
  try{send(200,mime[extname(file)],await readFile(file));}
  catch{send(404,'text/plain','Not found');}
});

const port=Number(process.env.PORT||4173);
server.listen(port,'127.0.0.1',()=>console.log('Godview http://127.0.0.1:'+server.address().port));