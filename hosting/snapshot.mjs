import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { normalize, providers } from '../dist/feeds.js';
import { rssArticles } from '../dist/news.js';
import { airQueries } from '../dist/traffic.js';
import { createSky, aircraftAgent } from './aircraft.mjs';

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


// Aircraft: ask for the busiest types worldwide first, at the feed's pace, for up to four minutes.
async function collectAircraft(){
  const finish=Date.now()+240000, sky=createSky();let answered=0,misses=0;
  while(Date.now()<finish&&misses<6&&answered<airQueries.length){
    if(await sky.step()){answered++;misses=0;}else misses++;
    await new Promise(done=>setTimeout(done,answered<8?900:4000));
  }
  const rows=sky.rows();
  if(!rows.length) throw Error('no aircraft positions');
  await writeFile(resolve(output,'aircraft.json'),JSON.stringify({at:Date.now(),rows}));
  console.log('aircraft: '+rows.length+' positions from '+answered+' worldwide queries');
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
