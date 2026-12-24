import { airQueries, compactAircraft } from '../dist/traffic.js';

export const aircraftAgent='ProjectGodview/2.1 (+https://github.com/mnag5635-web/project-godview)';

// One adsb.lol query, reduced to the fields the globe draws.
export async function fetchQuery(index){
  const query=airQueries[index];
  const response=await fetch('https://api.adsb.lol/v2/'+query,{
    signal:AbortSignal.timeout(12000),redirect:'error',headers:{Accept:'application/json','User-Agent':aircraftAgent}
  });
  if(!response.ok){const error=Error('HTTP '+response.status);error.status=response.status;throw error;}
  return compactAircraft(await response.json(),query==='mil');
}
export function queryIndex(path){
  const match=/^\/api\/aircraft\/(\d{1,3})$/.exec(path);
  return match&&Number(match[1])<airQueries.length?Number(match[1]):null;
}

// Keeps the whole sky in memory by asking one question at a time, busiest first, at a pace the feed accepts.
export function createSky({fetchRows=fetchQuery,wait=ms=>new Promise(done=>setTimeout(done,ms)),now=Date.now}={}){
  const planes=new Map(), asked=new Map();
  let gap=4500, running=false, lastGood=0;
  const every=index=>(index===0?60:index<=14?210:index<=40?420:airQueries[index].startsWith('type')?900:2700)*1000;
  const next=()=>{
    let best=0,score=-Infinity;
    for(let i=0;i<airQueries.length;i++){const due=(now()-(asked.get(i)??-1e12+i*1e9))/every(i);if(due>score){score=due;best=i;}}
    return best;
  };
  const merge=rows=>{for(const row of rows){const held=planes.get(row[0]);if(!held||held[11]<=row[11]){if(held?.[4]==='military') row[4]='military';planes.set(row[0],row);}}};
  async function step(){
    const index=next();asked.set(index,now());
    try{merge(await fetchRows(index));lastGood=now();gap=Math.max(4000,gap*.97);return true;}
    catch(error){if(error.status===429){gap=Math.min(12000,gap*1.25);await wait(15000);}asked.set(index,now()-every(index)*.6);return false;}
  }
  return {
    step,next,merge,
    async start(){if(running) return;running=true;while(running){await step();await wait(gap);}},
    stop(){running=false;},
    rows(){const limit=now()/1000-1200;for(const [hex,row] of planes) if(row[11]<limit) planes.delete(hex);return [...planes.values()];},
    get at(){return lastGood;}
  };
}
