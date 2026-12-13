import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { normalize, providers } from '../dist/feeds.js';
import { rssArticles } from '../dist/news.js';

const output=resolve(process.argv[2]||'dist/snapshots');
await mkdir(output,{recursive:true});
const results=await Promise.allSettled(providers.map(async provider=>{
  const response=await fetch(provider.url,{
    signal:AbortSignal.timeout(14000),
    headers:{'User-Agent':'ProjectGodview/0.2 (headline links and public agency feeds)','Accept':provider.format==='rss'?'application/rss+xml, application/xml':'application/json, application/geo+json'}
  });
  if(!response.ok) throw Error('HTTP '+response.status+' ('+provider.id+')');
  const raw=provider.format==='rss'?rssArticles(await response.text()):await response.json();
  const events=normalize(provider,raw);
  const snapshot={at:Date.now(),events};
  await writeFile(resolve(output,provider.id+'.json'),JSON.stringify(snapshot));
  console.log(provider.id+': '+events.length+' events');
  return provider.id;
}));
const healthy=results.flatMap(result=>result.status==='fulfilled'?[result.value]:[]);
for(const failure of results.filter(result=>result.status==='rejected')) console.warn(String(failure.reason));
await writeFile(resolve(output,'index.json'),JSON.stringify({generatedAt:new Date().toISOString(),providers:healthy}));
if(!healthy.length) console.warn('No providers available during this snapshot run. The app can still check direct feeds.');
