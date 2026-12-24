import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { normalize, providers } from '../dist/feeds.js';
import { rssArticles } from '../dist/news.js';
import { airHubs } from '../dist/traffic.js';
import { fetchHub, aircraftAgent } from './aircraft.mjs';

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


// Aircraft: sweep the busy airspace one circle at a time, and stop as soon as the feed asks us to.
async function collectAircraft(){
  const rows=new Map(),finish=Date.now()+240000;let misses=0,answered=0;
  for(let turn=0;turn<airHubs.length&&misses<5&&Date.now()<finish;turn++){
    // Step around the world, so a sweep that is cut short still covers every continent.
    const index=turn*41%airHubs.length;
    try{for(const row of await fetchHub(index)){const held=rows.get(row[0]);if(!held||held[11]<row[11]) rows.set(row[0],row);}answered++;misses=0;}
    catch(error){misses++;if(error.status===429) await new Promise(done=>setTimeout(done,12000));}
    await new Promise(done=>setTimeout(done,1100));
  }
  if(!rows.size) throw Error('no aircraft positions');
  await writeFile(resolve(output,'aircraft.json'),JSON.stringify({at:Date.now(),rows:[...rows.values()]}));
  console.log('aircraft: '+rows.size+' positions from '+answered+' of '+airHubs.length+' areas');
}
// Orbits: a fallback for visitors whose browser cannot reach CelesTrak.
async function collectOrbits(){
  const response=await fetch('https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv',{signal:AbortSignal.timeout(30000),headers:{'User-Agent':aircraftAgent}});
  const text=await response.text();
  if(!response.ok||!text.startsWith('OBJECT_NAME')) throw Error('HTTP '+response.status);
  await writeFile(resolve(output,'satellites.csv'),text);
  console.log('satellites: '+(text.trim().split('\n').length-1)+' orbits');
}
for(const [name,run] of [['aircraft',collectAircraft],['satellites',collectOrbits]]) await run().catch(error=>console.warn(name+': '+error.message));
