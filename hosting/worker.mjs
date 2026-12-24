import { rssArticles } from '../dist/news.js';
import { providers } from '../dist/feeds.js';
import { fetchQuery, queryIndex } from './aircraft.mjs';

const prefix='/api/feeds/';
const feeds=new Map(providers.map(provider=>[provider.id,provider]));
const upstreamHeaders={
  Accept:'application/geo+json, application/json',
  'User-Agent':'ProjectGodview/0.1 (source-linked public event dashboard)'
};

function json(data,status=200,extra={}) {
  return Response.json(data,{
    status, headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}
  });
}

// The GitHub Pages site reads this Worker from another origin. Everything here is public data.
const shared={'Access-Control-Allow-Origin':'*'};

async function aircraft(url,index,ctx){
  const cache=globalThis.caches?.default, key=new Request(url.origin+url.pathname);
  const hit=await cache?.match(key).catch(()=>undefined);
  if(hit) return hit;
  let rows;
  try{rows=await fetchQuery(index);}catch{return json({error:'Aircraft feed unavailable'},502,shared);}
  const result=json({rows},200,{...shared,'Cache-Control':'public, max-age=60, s-maxage=240'});
  if(cache) ctx.waitUntil(cache.put(key,result.clone()).catch(()=>{}));
  return result;
}

async function proxyFeed(url, upstream, ctx) {
  const cache=globalThis.caches?.default;
  const cacheKey=new Request(url.origin+url.pathname);
  const hit=await cache?.match(cacheKey).catch(()=>undefined);
  if(hit) return hit;
  let response;
  try {
    response=await fetch(upstream.url,{
      headers:upstream.format==='rss'?{...upstreamHeaders,Accept:'application/rss+xml, application/xml'}:upstreamHeaders,
      redirect:'error',
      signal:AbortSignal.timeout(9000)
    });
  } catch {
    return json({error:'Upstream feed unreachable'},502);
  }
  const contentType=response.headers.get('content-type')||'';
  const isJson=/(?:\/json|\+json)(?:\s*;|$)/i.test(contentType);
  const isRawCatalog=upstream.id==='cisa'&&/^text\/plain(?:\s*;|$)/i.test(contentType);
  if(!response.ok||(!isJson&&!isRawCatalog&&upstream.format!=='rss')){
    return json({error:'Upstream feed unavailable'},502);
  }
  let body=response.body;
  if(upstream.format==='rss'){
    try{body=JSON.stringify(rssArticles(await response.text()));}
    catch{return json({error:'Publisher RSS feed unavailable'},502);}
  }
  const result=new Response(body,{
    headers:{
      'Content-Type':'application/json; charset=utf-8',
      'Cache-Control':'public, max-age=60, s-maxage=300',
      'X-Content-Type-Options':'nosniff',
      ...shared
    }
  });
  if(cache) ctx.waitUntil(cache.put(cacheKey,result.clone()).catch(()=>{}));
  return result;
}

export default {
  async fetch(request,env,ctx) {
    const url=new URL(request.url);
    if(!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if(request.method!=='GET') return json({error:'Method not allowed'},405,{Allow:'GET'});
    if(url.pathname==='/api/version'){
      return json({app:'project-godview',version:env.VERSION_METADATA?.id??null});
    }
    if(url.pathname.startsWith('/api/aircraft/')){
      const index=queryIndex(url.pathname);
      return index==null?json({error:'Unknown query'},404):aircraft(url,index,ctx);
    }
    const upstream=url.pathname.startsWith(prefix)?feeds.get(url.pathname.slice(prefix.length)):null;
    return upstream?proxyFeed(url,upstream,ctx):json({error:'Unknown endpoint'},404);
  }
};