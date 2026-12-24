import { airHubs, compactAircraft } from '../dist/traffic.js';

export const aircraftAgent='ProjectGodview/2.0 (+https://github.com/mnag5635-web/project-godview)';

// One 250 nautical-mile circle from adsb.lol, reduced to the fields the globe draws.
export async function fetchHub(index){
  const hub=airHubs[index];
  if(!hub) return null;
  const response=await fetch('https://api.adsb.lol/v2/point/'+hub[0]+'/'+hub[1]+'/250',{
    signal:AbortSignal.timeout(9000),redirect:'error',headers:{Accept:'application/json','User-Agent':aircraftAgent}
  });
  if(!response.ok){const error=Error('HTTP '+response.status);error.status=response.status;throw error;}
  return compactAircraft(await response.json());
}
export function hubIndex(path){
  const match=/^\/api\/aircraft\/(\d{1,3})$/.exec(path);
  return match&&Number(match[1])<airHubs.length?Number(match[1]):null;
}
