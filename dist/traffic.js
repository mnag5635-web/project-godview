import { json2satrec, propagate, gstime } from './vendor/satellite.js';
import { VectorTile, PbfReader } from './vendor/mvt.js';
import { relay } from './config.js';

const rad=Math.PI/180;
const EARTH=6371;

/* ---------- Ships ---------- */

export const shipKinds={
  cargo:'Cargo',tanker:'Tanker',passenger:'Passenger',fishing:'Fishing',service:'Tug and service',
  leisure:'Sail and leisure',fast:'High-speed craft',official:'Military, police and rescue',other:'Other'
};
export function shipKind(code){
  const n=Number(code);
  if(n===30) return 'fishing';
  if(n===36||n===37) return 'leisure';
  if([35,51,55].includes(n)) return 'official';
  if([31,32,33,34,50,52,53,54].includes(n)) return 'service';
  if(n>=40&&n<=49) return 'fast';
  if(n>=60&&n<=69) return 'passenger';
  if(n>=70&&n<=79) return 'cargo';
  if(n>=80&&n<=89) return 'tanker';
  return 'other';
}
const navStatus={0:'Under way',1:'At anchor',2:'Not under command',3:'Restricted manoeuvrability',4:'Constrained by draught',5:'Moored',6:'Aground',7:'Fishing',8:'Under sail'};

export function shipFrom(properties,coords,now=Date.now()){
  const p=properties, sog=Number(p.sog);
  const speed=Number.isFinite(sog)&&sog<80?sog:0;
  const course=[p.hdg,p.heading,p.cog].map(Number).find(v=>Number.isFinite(v)&&v>=0&&v<360)??0;
  const cog=Number.isFinite(Number(p.cog))&&p.cog<360?Number(p.cog):course;
  return {id:'ship:'+p.mmsi,layer:'ships',mmsi:p.mmsi,name:String(p.name||'').trim()||'Vessel '+p.mmsi,named:Boolean(p.name),
    kind:shipKind(p.type),flag:/^[A-Z]{2}$/.test(p.flag||'')?p.flag:null,speed,course,heading:course,velocity:speed*.000514444,track:cog,
    status:navStatus[p.nav_status]||null,length:p.length>0&&p.length<=460?Number(p.length):null,beam:p.beam>0&&p.beam<=75?Number(p.beam):null,
    imo:Number(p.imo)>1000000?Number(p.imo):null,destination:String(p.destination||'').replace(/[@]+/g,'').trim()||null,eta:p.eta||null,draught:Number(p.draught)||null,
    lon:coords[0],lat:coords[1],alt:0,at:now-(Number(p.age_s)||0)*1000};
}

export function decodeShipTile(buffer,x,y,z,now=Date.now()){
  if(!buffer.byteLength) return [];
  const layer=new VectorTile(new PbfReader(new Uint8Array(buffer))).layers.vessels;
  const ships=[];
  for(let i=0;i<(layer?.length||0);i++){
    const feature=layer.feature(i);
    if(feature.properties.kind!=='vessel'||!feature.properties.mmsi) continue;
    const point=feature.toGeoJSON(x,y,z).geometry.coordinates;
    if(Array.isArray(point)&&Number.isFinite(point[0])) ships.push(shipFrom(feature.properties,point,now));
  }
  return ships;
}

const pool=async(jobs,size,run)=>{
  const queue=[...jobs];
  await Promise.all(Array.from({length:size},async()=>{while(queue.length) await run(queue.shift());}));
};

export async function loadShips(z,tiles,receive){
  let good=0,bad=0;
  await pool(tiles,8,async([x,y])=>{
    try{
      const response=await fetch(`https://ais.openwaters.io/v1/vessels/tiles/${z}/${x}/${y}`,{signal:AbortSignal.timeout(15000)});
      if(!response.ok&&response.status!==204) throw Error('HTTP '+response.status);
      receive(decodeShipTile(await response.arrayBuffer(),x,y,z));good++;
    }catch{bad++;}
  });
  if(!good) throw Error('Ship positions unavailable');
  return {good,bad};
}
export const worldTiles=z=>Array.from({length:4**z},(_,i)=>[i%2**z,Math.floor(i/2**z)]);
export function tilesAround(lon,lat,z,reach=1){
  const n=2**z, x=Math.floor((lon+180)/360*n);
  const r=Math.max(-85,Math.min(85,lat))*rad;
  const y=Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n);
  const list=[];
  for(let dx=-reach;dx<=reach;dx++) for(let dy=-reach;dy<=reach;dy++) if(y+dy>=0&&y+dy<n) list.push([((x+dx)%n+n)%n,y+dy]);
  return list;
}
export async function shipTrack(mmsi){
  const response=await fetch('https://ais.openwaters.io/v1/vessels/'+mmsi+'/track',{signal:AbortSignal.timeout(10000)});
  if(!response.ok) throw Error('No track');
  const data=await response.json();
  return data.geometry?.type==='LineString'?data.geometry.coordinates.map(p=>[p[0],p[1]]):[];
}

/* ---------- Aircraft ---------- */

export const planeKinds={airliner:'Airliner',cargo:'Cargo airline',business:'Business jet',light:'Light aircraft',heli:'Helicopter',military:'Military',other:'Other'};
const cargoCall=/^(?:FDX|UPS|GTI|CLX|GEC|BOX|CKS|ABW|DHK|DHL|BCS|ABX|PAC|NCA|CAO|TAY|MPH|SQC|CKK|SOO|WGN|KYE|AJT|QAC|MSX)\d/;
const businessType=/^(?:GL[EF5-7]|GLEX|GA[5-8]C|C25|C5[0-9]|C6[58]|C700|C750|CL[36]|E5[05]P|E545|E550|F2TH|F900|FA[1-8]|LJ|H25|PC24|HDJT|BE40|PRM1|ASTR|G150|G280|C510)/;
const heliType=/^(?:EC|AS[35]|A1[0-9]{2}|B06|B4[0-9]{2}|R22|R44|R66|S76|S92|H[1-6][0-9]|UH|H47|H53|H60|H64|MI|KA|BK17|AW|EH10|NH90|B505|B212)/;
const lightType=/^(?:C1[0-9]{2}|C2[0-1]\d|P28|PA|SR2|DA[2-6]|BE[2-6]|M20|RV|DV2|GLID|ULAC|C72|C82|AA5|TB|DR4|AT[35]|S22)/;
export function planeKind(a){
  if(Number(a.dbFlags)&1) return 'military';
  const type=String(a.t||''), call=String(a.flight||'').trim();
  if(a.category==='A7'||heliType.test(type)) return 'heli';
  if(cargoCall.test(call)) return 'cargo';
  if(businessType.test(type)) return 'business';
  if(lightType.test(type)||a.category==='A1'||/^B[1-4]$/.test(a.category||'')) return 'light';
  if(/^(?:A3\d{0,2}|A[23]\dN|A19N|B[37]\d|B[67]|BCS|E1[3-9]|E2[9]|E7|CRJ|AT[47]|DH8|MD|SU9|C919|AJ27|F70|F100|RJ)/.test(type)||/^A[3-5]$/.test(a.category||'')) return 'airliner';
  return 'other';
}

// adsb.lol answers one aircraft type for the whole world at a time, so a few dozen requests cover almost every flight.
export const airTypes='B738 A320 A321 A21N B38M A20N A319 B77W E75L A333 B789 A359 B737 B739 B788 A332 E190 CRJ9 B39M B763 E195 BCS3 AT76 B77L CRJ7 B772 A339 C172 A388 A35K E170 E75S E290 E295 BCS1 DH8D CRJ2 E145 B744 B748 B752 B78X MD11 AT75 AT45 C208 PC12 BE20 B350 SR22 C56X CL35 CL60 GLF4 GLF5 GLF6 GLEX GL7T E55P C68A C25B F2TH FA7X F900 LJ45 H25B P28A C182 SR20 DA40 DA42 B734 B733 B762 B764 A306 A310 A343 A346 SU95 C919 E135 SF34 SW4 B190 JS41 EC35 EC45 A139 AS50 B407 B06 R44 H60 S76 S92 C17 C130 C30J K35R A400 P8 A124 A3ST A337 BLCF E3TF U2 Q4 B52 A19N PC24 TBM9 PC21'.split(' ');

// 250 nautical-mile circles that catch whatever the type list misses.
export const airHubs=[
  [51,-1],[49,6],[53,12],[47,14],[44,4],[40,-4],[42,13],[56,-4],[59,12],[64,20],[60,26],[52,22],[46,25],[39,23],[39,33],[54,31],[55,39],[37,-8],[64,-19],[33,-7],[35,8],
  [41,-74],[43,-79],[38,-80],[33,-84],[28,-81],[36,-89],[42,-88],[45,-94],[39,-96],[31,-92],[31,-98],[34,-106],[40,-106],[46,-107],[34,-113],[35,-119],[41,-118],[46,-120],[51,-114],[50,-100],[47,-68],[61,-150],[21,-157],
  [21,-101],[26,-108],[19,-90],[14,-87],[19,-71],[9,-79],[6,-74],[10,-66],[-1,-79],[-12,-77],[-16,-66],[-33,-71],[-34,-59],[-24,-47],[-20,-43],[-13,-39],[-5,-36],[-16,-48],[-30,-53],[-3,-60],
  [30,31],[32,36],[25,46],[25,55],[21,40],[32,52],[34,45],[15,45],[9,39],[-1,37],[-7,39],[0,32],[6,4],[10,8],[5,-1],[14,-16],[-26,28],[-33,20],[-18,31],[-9,14],[-20,57],
  [42,45],[42,70],[52,75],[56,61],[55,83],[53,104],[44,132],
  [28,77],[23,73],[18,74],[13,78],[17,80],[22,88],[26,93],[31,73],[25,67],[7,80],[27,85],[20,96],
  [14,101],[8,99],[3,102],[-6,107],[-8,115],[-5,120],[1,104],[16,107],[10,106],[14,121],[8,124],[22,114],[25,121],[30,121],[36,118],[40,116],[30,114],[30,104],[25,102],[34,109],[43,125],[43,87],
  [37,127],[35,137],[34,131],[43,142],[26,128],
  [-33,150],[-37,145],[-27,152],[-19,146],[-35,138],[-32,116],[-13,131],[-37,175],[-43,172],[-18,178],[13,145],[-9,147]
];

export const airQueries=['mil',...airTypes.map(type=>'type/'+type),...airHubs.map(([lat,lon])=>`point/${lat}/${lon}/250`)];

export const airlines={AAL:'American Airlines',DAL:'Delta Air Lines',UAL:'United Airlines',SWA:'Southwest Airlines',JBU:'JetBlue',ASA:'Alaska Airlines',NKS:'Spirit Airlines',FFT:'Frontier Airlines',HAL:'Hawaiian Airlines',AAY:'Allegiant Air',SKW:'SkyWest Airlines',RPA:'Republic Airways',ENY:'Envoy Air',EDV:'Endeavor Air',JIA:'PSA Airlines',PDT:'Piedmont Airlines',ACA:'Air Canada',WJA:'WestJet',JZA:'Jazz Aviation',ROU:'Air Canada Rouge',AMX:'Aeroméxico',VOI:'Volaris',VIV:'Viva',
  BAW:'British Airways',EZY:'easyJet',EJU:'easyJet Europe',RYR:'Ryanair',WZZ:'Wizz Air',DLH:'Lufthansa',EWG:'Eurowings',AFR:'Air France',KLM:'KLM',IBE:'Iberia',VLG:'Vueling',TAP:'TAP Air Portugal',SAS:'SAS',FIN:'Finnair',NOZ:'Norwegian',SWR:'Swiss',AUA:'Austrian Airlines',BEL:'Brussels Airlines',LOT:'LOT Polish Airlines',AEE:'Aegean Airlines',THY:'Turkish Airlines',PGT:'Pegasus Airlines',AFL:'Aeroflot',ITY:'ITA Airways',EIN:'Aer Lingus',ICE:'Icelandair',VIR:'Virgin Atlantic',TOM:'TUI Airways',EXS:'Jet2',CFG:'Condor',TRA:'Transavia',
  UAE:'Emirates',QTR:'Qatar Airways',ETD:'Etihad Airways',FDB:'flydubai',ABY:'Air Arabia',SVA:'Saudia',KNE:'flynas',KAC:'Kuwait Airways',GFA:'Gulf Air',OMA:'Oman Air',RJA:'Royal Jordanian',ELY:'El Al',MEA:'Middle East Airlines',MSR:'EgyptAir',ETH:'Ethiopian Airlines',KQA:'Kenya Airways',RAM:'Royal Air Maroc',SAA:'South African Airways',
  AIC:'Air India',IGO:'IndiGo',AXB:'Air India Express',SEJ:'SpiceJet',AKJ:'Akasa Air',ALK:'SriLankan Airlines',PIA:'Pakistan International Airlines',BBC:'Biman Bangladesh',SIA:'Singapore Airlines',TGW:'Scoot',MAS:'Malaysia Airlines',AXM:'AirAsia',THA:'Thai Airways',HVN:'Vietnam Airlines',VJC:'VietJet Air',GIA:'Garuda Indonesia',LNI:'Lion Air',PAL:'Philippine Airlines',CEB:'Cebu Pacific',CPA:'Cathay Pacific',CCA:'Air China',CES:'China Eastern',CSN:'China Southern',CHH:'Hainan Airlines',CSC:'Sichuan Airlines',CXA:'Xiamen Airlines',CSZ:'Shenzhen Airlines',CQH:'Spring Airlines',CAL:'China Airlines',EVA:'EVA Air',JAL:'Japan Airlines',ANA:'All Nippon Airways',KAL:'Korean Air',AAR:'Asiana Airlines',JJA:'Jeju Air',
  QFA:'Qantas',JST:'Jetstar',VOZ:'Virgin Australia',ANZ:'Air New Zealand',TAM:'LATAM Brasil',LAN:'LATAM',GLO:'GOL',AZU:'Azul',AVA:'Avianca',CMP:'Copa Airlines',ARG:'Aerolíneas Argentinas',
  FDX:'FedEx',UPS:'UPS',GTI:'Atlas Air',CLX:'Cargolux',GEC:'Lufthansa Cargo',BOX:'AeroLogic',CKS:'Kalitta Air',ABX:'ABX Air',DHK:'DHL Air',BCS:'DHL',PAC:'Polar Air Cargo',NCA:'Nippon Cargo',EJA:'NetJets',NJE:'NetJets Europe',LXJ:'Flexjet',
  RCH:'US Air Mobility Command',CNV:'US Navy transport',RRR:'Royal Air Force',CFC:'Canadian Forces',GAF:'German Air Force',FAF:'French Air Force',CTM:'French Air Force',IAM:'Italian Air Force',NAF:'Royal Netherlands Air Force',ASY:'Royal Australian Air Force',NATO:'NATO',IFC:'Indian Air Force',PLF:'Polish Air Force'};
export const operatorOf=plane=>{const code=/^([A-Z]{3,4})\d/.exec(plane.call||'')?.[1];return airlines[code]||(code?.length===3?airlines[code.slice(0,3)]:null)||null;};
const famous=[[/^A388$/,'Airbus A380 superjumbo'],[/^B74/,'Boeing 747'],[/^A124$/,'Antonov An-124'],[/^(?:A3ST|A337)$/,'Airbus Beluga'],[/^BLCF$/,'Boeing Dreamlifter'],[/^(?:E4|E4B|VC25)$/,'US presidential and command jets'],[/^U2$/,'U-2 spy plane'],[/^(?:B52|B1|B2)$/,'Heavy bombers'],[/^Q[49]$/,'Large military drones'],[/^(?:E3|E7|P8|R135|E6|E2)/,'Surveillance and command'],[/^(?:K35|K46|MRTT|KC)/,'Aerial tankers'],[/^(?:C17|C5M?|A400)$/,'Heavy military transport'],[/^(?:F\d|EUFI|RFAL|GR4|A10|HAWK)/,'Fighters and fast jets']];
export const famousKind=plane=>/^AF[12]$|^SAM\d|^VENUS|^EXEC1F/.test(plane.call||'')?'US presidential and command jets':/^(?:ADFDF8|ADFDF9)$/i.test(plane.hex)?'US presidential and command jets':famous.find(([rule])=>rule.test(plane.type||''))?.[1]||null;

const short=(v,n=3)=>Number.isFinite(Number(v))?Number(Number(v).toFixed(n)):null;
// Compact rows keep a worldwide snapshot small enough to serve as a static file.
export function compactAircraft(raw,military=false,now=Date.now()){
  const base=Number(raw.now)>1e12?Number(raw.now):Number(raw.now)>1e9?raw.now*1000:now;
  return (raw.ac||raw.aircraft||[]).filter(a=>a.hex&&Number.isFinite(a.lat)&&Number.isFinite(a.lon)&&a.alt_baro!=='ground')
    .map(a=>[a.hex.replace('~',''),String(a.flight||'').trim(),a.r||'',a.t||'',military?'military':planeKind(a),short(a.lat),short(a.lon),
      short(a.alt_baro??a.alt_geom,0)??0,short(a.gs,0)??0,short(a.track??a.true_heading??0,0)??0,a.squawk||'',Math.round((base-(Number(a.seen_pos)||0)*1000)/1000)]);
}
export function planeFrom(row){
  const [hex,call,reg,type,kind,lat,lon,feet,knots,track,squawk,at]=row;
  return {id:'plane:'+hex,layer:'aircraft',hex,name:call||reg||hex.toUpperCase(),call,reg,type,kind,lat,lon,feet,alt:Math.max(0,feet*.0003048),
    speed:knots,velocity:knots*.000514444,track,heading:track,squawk,at:at*1000};
}
async function json(url,timeout=12000){
  const response=await fetch(url,{signal:AbortSignal.timeout(timeout),cache:'no-cache'});
  if(!response.ok||!response.headers.get('content-type')?.includes('json')) throw Error('HTTP '+response.status);
  return response.json();
}
export async function loadAircraftSnapshot(){
  const data=await json('snapshots/aircraft.json',9000);
  if(!Array.isArray(data.rows)||!Number.isFinite(data.at)) throw Error('Unexpected aircraft format');
  return data;
}
const hasRelay=()=>Boolean(relay)||(/^https?:$/.test(location.protocol)&&!location.hostname.endsWith('.github.io'));
const relayPath=path=>(relay?relay.replace(/\/$/,'')+'/':'')+'api/aircraft'+path;
// A running sweeper answers with the whole sky. The stateless Worker answers one query at a time.
export const aircraftRelay=()=>hasRelay()?{all:()=>json(relayPath('')),one:async index=>(await json(relayPath('/'+index))).rows}:null;
export async function flightRoute(call){
  if(!/^[A-Z0-9]{3,9}$/i.test(call||'')) return null;
  const data=await json('https://api.adsbdb.com/v0/callsign/'+encodeURIComponent(call),8000);
  const route=data.response?.flightroute;
  if(!route?.origin||!route?.destination) return null;
  const port=p=>({name:p.name,city:p.municipality,code:p.iata_code||p.icao_code,country:p.country_name,coords:[Number(p.longitude),Number(p.latitude)]});
  return {airline:route.airline?.name||null,from:port(route.origin),to:port(route.destination)};
}

/* ---------- Satellites ---------- */

export const satKinds={station:'Space station',starlink:'Starlink',broadband:'Other broadband',navigation:'Navigation',weather:'Weather',earth:'Earth observation',comms:'Communications',science:'Science',military:'Military and reconnaissance',other:'Other'};
export const orbitKinds={leo:'Low orbit, under 2,000 km',meo:'Medium orbit',geo:'Geostationary belt',heo:'Elliptical'};
const satRules=[
  ['station',/^(?:ISS|CSS|TIANHE|WENTIAN|MENGTIAN|SHENZHOU|SOYUZ|TIANZHOU|PROGRESS|CREW DRAGON|DRAGON|CYGNUS|HAVEN|AXIOM)\b/],
  ['starlink',/^STARLINK/],
  ['broadband',/^(?:ONEWEB|KUIPER|LEO-|AMAZON|QIANFAN|HULIANWANG|GUOWANG|SATNET|O3B|TIANQI)/],
  ['navigation',/^(?:NAVSTAR|GPS|GSAT0|GALILEO|BEIDOU|GLONASS|QZS|IRNSS|NVS-|COSMOS \d+ \[GLONASS|COSMOS \d+ \(\d{3}K?\))/],
  ['weather',/^(?:NOAA|GOES|METEOSAT|METEOR|METOP|FENGYUN|HIMAWARI|DMSP|SUOMI|JPSS|INSAT-3D|ELEKTRO|GEO-KOMPSAT|MTG|TOMORROW|LEMUR|ARKTIKA)/],
  ['science',/^(?:HST|HUBBLE|TESS|SWIFT|FERMI|CXO|XMM|SWARM|CHEOPS|IXPE|NUSTAR|XRISM|EINSTEIN|ASTROSAT|HXMT|CSES|ICESAT|GRACE|AQUA|TERRA|AURA|CALIPSO|CLOUDSAT|OCO|SMAP|PACE)/],
  ['military',/^(?:YAOGAN|USA |NROL|COSMOS|LUCH|SBIRS|AEHF|WGS|MUOS|CSO|SHIYAN|TJS|OFEQ|LACROSSE|MILSTAR|UFO|HELIOS|SAR-LUPE|SARAH)/],
  ['earth',/^(?:LANDSAT|SENTINEL|FLOCK|DOVE|SKYSAT|PELICAN|TANAGER|WORLDVIEW|GEOEYE|PLEIADES|SPOT|ICEYE|CAPELLA|UMBRA|JILIN|GAOFEN|SUPERVIEW|SATELLOGIC|NUSAT|CARTOSAT|RESOURCESAT|RISAT|OCEANSAT|KOMPSAT|ALOS|RADARSAT|RCM|COSMO-SKYMED|TERRASAR|TANDEM|HAWK|BLACKSKY|GLOBAL-|HUANJING|ZIYUAN|EOS-)/],
  ['comms',/^(?:IRIDIUM|GLOBALSTAR|ORBCOMM|INTELSAT|SES|ASTRA|EUTELSAT|HOTBIRD|GALAXY|TELSTAR|DIRECTV|ECHOSTAR|VIASAT|INMARSAT|THURAYA|GSAT|INSAT|ARABSAT|BADR|NILESAT|TURKSAT|YAMAL|EXPRESS|CHINASAT|APSTAR|ASIASAT|ANIK|NIMIQ|SKYNET|TDRS|JCSAT|SUPERBIRD|KOREASAT|MEASAT|THAICOM|STAR ONE|AMAZONAS|HISPASAT|SIRIUS|XM-|AMC|YAHSAT|OPTUS|NBN|BLUEWALKER|BLUEBIRD|SPACEBEE|SWARM|ASTROCAST|KINEIS|RASCOM|AMOS|HYLAS)/]
];
export const satKind=name=>satRules.find(([,rule])=>rule.test(name))?.[0]??'other';

export function parseElements(csv){
  const lines=csv.trim().split(/\r?\n/), head=lines.shift().split(',');
  if(!head.includes('MEAN_MOTION')) throw Error('Unexpected orbit format');
  return lines.map(line=>{const cells=line.split(',');return Object.fromEntries(head.map((name,i)=>[name,cells[i]]));});
}
const numeric=['MEAN_MOTION','ECCENTRICITY','INCLINATION','RA_OF_ASC_NODE','ARG_OF_PERICENTER','MEAN_ANOMALY','EPHEMERIS_TYPE','NORAD_CAT_ID','ELEMENT_SET_NO','REV_AT_EPOCH','BSTAR','MEAN_MOTION_DOT','MEAN_MOTION_DDOT'];
export function satelliteFrom(element){
  const omm={...element};
  for(const field of numeric) omm[field]=Number(omm[field]);
  const record=json2satrec(omm);
  if(!record||record.error) return null;
  const minutes=1440/omm.MEAN_MOTION;
  const axis=Math.cbrt(398600.4418*(minutes*60/(2*Math.PI))**2);
  const perigee=axis*(1-omm.ECCENTRICITY)-EARTH, apogee=axis*(1+omm.ECCENTRICITY)-EARTH;
  const orbit=omm.ECCENTRICITY>.2?'heo':apogee<2000?'leo':perigee>34000&&apogee<38000?'geo':'meo';
  const year=/^\d{4}/.exec(omm.OBJECT_ID||'')?.[0]||null;
  const name=String(omm.OBJECT_NAME).trim();
  return {id:'sat:'+omm.NORAD_CAT_ID,layer:'satellites',norad:omm.NORAD_CAT_ID,name,kind:satKind(name),orbit,year,intl:omm.OBJECT_ID,
    minutes,perigee,apogee,inclination:omm.INCLINATION,epoch:Date.parse(omm.EPOCH+(/Z$/.test(omm.EPOCH)?'':'Z')),record};
}
// Earth-fixed kilometres, or null once an orbit has decayed.
export function satellitePosition(sat,date,frozen){
  const state=propagate(sat.record,date);
  const p=state?.position;
  if(!p||!Number.isFinite(p.x)) return null;
  const angle=gstime(frozen||date), c=Math.cos(angle), s=Math.sin(angle);
  return [p.x*c+p.y*s,p.y*c-p.x*s,p.z];
}
export function ecefToGeo([x,y,z]){
  const r=Math.hypot(x,y,z);
  return {lon:Math.atan2(y,x)/rad,lat:Math.asin(z/r)/rad,alt:r-EARTH};
}
export async function loadElements(){
  const url='https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv';
  const store=await globalThis.caches?.open('godview-orbits').catch(()=>null);
  const saved=await store?.match(url).catch(()=>null);
  const at=Number(saved?.headers.get('x-saved-at')||0);
  // CelesTrak updates these every few hours and asks clients not to download them more often.
  if(saved&&Date.now()-at<4*3600000) return {at,text:await saved.text()};
  for(const source of [url,'snapshots/satellites.csv']){
    try{
      const response=await fetch(source,{signal:AbortSignal.timeout(30000)});
      if(!response.ok) continue;
      const text=await response.text();
      if(!text.startsWith('OBJECT_NAME')) continue;
      const now=Date.now();
      await store?.put(url,new Response(text,{headers:{'x-saved-at':String(now),'content-type':'text/csv'}})).catch(()=>{});
      return {at:now,text};
    }catch{}
  }
  if(saved) return {at,text:await saved.text()};
  throw Error('Orbit data unavailable');
}

/* ---------- Launches and space weather ---------- */

export function launchFrom(item){
  const lon=Number(item.pad?.longitude), lat=Number(item.pad?.latitude);
  if(!item.id||!Number.isFinite(Date.parse(item.net))) return null;
  const image=typeof item.image==='string'?item.image:item.image?.thumbnail_url||item.image?.image_url;
  return {id:'launch:'+item.id,layer:'launches',title:item.name,time:new Date(item.net).toISOString(),coords:Number.isFinite(lon)&&Number.isFinite(lat)?[lon,lat]:null,
    place:[item.pad?.name,item.pad?.location?.name].filter(Boolean).join(', '),provider:item.launch_service_provider?.name||'Unknown',status:item.status?.name||'Unconfirmed',
    rocket:item.rocket?.configuration?.full_name||item.rocket?.configuration?.name||null,description:item.mission?.description||'',image:image||null,
    url:item.slug?'https://spacelaunchnow.me/launch/'+encodeURIComponent(item.slug):null,precise:!/month|quarter|year|half/i.test(item.net_precision?.name||'')};
}
export async function loadLaunches(){
  const key='godview-launches-v1';
  try{const saved=JSON.parse(localStorage.getItem(key));if(Date.now()-saved.at<1800000) return saved;}catch{}
  const data=await json('https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=30&mode=normal');
  const saved={at:Date.now(),items:data.results.map(launchFrom).filter(Boolean)};
  try{localStorage.setItem(key,JSON.stringify(saved));}catch{}
  return saved;
}
export async function loadAurora(){
  const data=await json('https://services.swpc.noaa.gov/json/ovation_aurora_latest.json');
  return {at:Date.parse(data['Forecast Time']),grid:data.coordinates};
}
export const cloudImage=day=>'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=VIIRS_NOAA20_CorrectedReflectance_TrueColor&SRS=EPSG:4326&BBOX=-180,-90,180,90&WIDTH=2048&HEIGHT=1024&FORMAT=image/jpeg&TIME='+day;
