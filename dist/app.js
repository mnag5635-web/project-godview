import { cases, categories } from './cases.js';
import { fetchProvider, fetchSnapshot, providers, readCached, safeUrl } from './feeds.js';
import { createPlanet, arcBetween, distanceKm, heading, orbitRadius, place, sunPoint, unplace } from './planet.js';
import {
  shipKinds,planeKinds,satKinds,orbitKinds,loadShips,worldTiles,tilesAround,shipTrack,shipFrom,airQueries,operatorOf,famousKind,planeFrom,loadAircraftSnapshot,aircraftRelay,flightRoute,
  parseElements,satelliteFrom,satellitePosition,ecefToGeo,loadElements,loadLaunches,loadAurora,cloudImage
} from './traffic.js';
import { photoFor } from './photos.js';
import { cruiseLines, cruiseByMmsi, cruiseFrom, fleet as cruiseFleet, loadCruises } from './fleet.js';

const EMBED=globalThis.GODVIEW_ASSETS||{};
const $=id=>document.getElementById(id);
function node(tag,props={},...children){
  const element=document.createElement(tag);
  for(const [key,value] of Object.entries(props)){
    if(value==null||value===false) continue;
    if(key==='class') element.className=value;
    else if(key==='colour') element.style.setProperty('--c',value);
    else if(key.startsWith('on')) element.addEventListener(key.slice(2),value);
    else element.setAttribute(key,value===true?'':value);
  }
  element.append(...children.filter(child=>child!=null&&child!==false));
  return element;
}
const button=(props,...children)=>node('button',{type:'button',...props},...children);
const svg=path=>{const holder=document.createElement('template');holder.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+path+'</svg>';return holder.content.firstChild;};
const number=new Intl.NumberFormat('en');
const compactNumber=n=>n<10000?number.format(n):(n/1000).toFixed(1)+'k';
const regions=new Intl.DisplayNames(['en'],{type:'region'});
const regionName=code=>{try{return regions.of(code);}catch{return code;}};
const stamp=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const dayStamp=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',year:'numeric',month:'short',day:'numeric'});
const when=value=>String(value).length===10?dayStamp.format(new Date(value)):stamp.format(new Date(value))+' UTC';
function ago(ms){
  const minutes=Math.round((Date.now()-ms)/60000);
  if(minutes<1) return 'just now';
  if(minutes<60) return minutes+' min ago';
  if(minutes<2880) return Math.round(minutes/60)+' h ago';
  return Math.round(minutes/1440)+' days ago';
}
const say=text=>{$('say').textContent=text;};

/* ---------- Layers and their filters ---------- */

const shipColours={cargo:'#2fd4c2',tanker:'#4aa0ff',passenger:'#d2fff5',fishing:'#7be07b',service:'#63b0ae',leisure:'#a8e6ff',fast:'#00f5c8',official:'#ff6f6f',other:'#6f9aa2'};
const planeColours={airliner:'#ffcf5c',cargo:'#ff9d3c',business:'#ffecba',light:'#d8c27a',heli:'#ffb996',military:'#ff5e57',other:'#c9b177'};
const satColours={station:'#ffffff',starlink:'#7f8cff',broadband:'#a99bff',navigation:'#ffe27a',weather:'#7ad7ff',earth:'#8dffb5',comms:'#d2b6ff',science:'#ff9df0',military:'#ff8585',other:'#9aa3c7'};
const layerColours={news:'#ff6f91',disasters:'#ff8f4d',weather:'#6fb7ff',cyber:'#b98bff',launches:'#7dffb4'};

const disasterType=e=>/quake/i.test(e.kind+e.title)?'Earthquake':/fire/i.test(e.title+e.short)?'Wildfire':/volcan|erupt/i.test(e.title+e.short)?'Volcano':/flood/i.test(e.title)?'Flood':/tsunami/i.test(e.title)?'Tsunami':/landslide/i.test(e.title)?'Landslide':/drought/i.test(e.title)?'Drought':'Other';
const weatherType=e=>{
  const text=(e.provider==='nws'?e.short:e.title)||'';
  return /tornado/i.test(text)?'Tornado':/cyclone|hurricane|typhoon|tropical/i.test(text)?'Tropical storm':/blizzard|snow|winter|ice|freez|squall/i.test(text)?'Snow and ice':/flood/i.test(text)?'Flood':/wind|gale/i.test(text)?'High wind':/thunder|storm/i.test(text)?'Storm':/heat/i.test(text)?'Heat':/cold|chill/i.test(text)?'Extreme cold':/drought/i.test(text)?'Drought':/surf|marine|sea|coast/i.test(text)?'Marine':'Other';
};
const magnitude=e=>Number(/Magnitude ([\d.]+)/.exec(e.metric)?.[1]||0);
const strength=e=>{
  const m=magnitude(e);
  if(m) return m>=6?'m6':m>=5?'m5':m>=4.5?'m45':'m25';
  return e.severity?'alert-'+e.severity:'none';
};
const outlet=e=>e.provider==='gdelt'?'GDELT news index':providers.find(p=>p.id===e.provider)?.name||'Unknown';
const height=p=>p.feet>=30000?'high':p.feet>=10000?'mid':'low';
const satAge=s=>!s.year?'unknown':Number(s.year)>=new Date().getUTCFullYear()?'now':s.year>='2020'?'2020s':s.year>='2010'?'2010s':'older';

const layers={
  aircraft:{name:'Aircraft',colour:'#ffcf5c',traffic:true,icon:'<path d="M12 2c1 1 1.4 3 1.4 6L21 13v2l-7.600-2-.4 5 2.500 2v1.500L12 20.500 8.500 21.500V20L11 18l-.4-5L3 15v-2l7.600-5C10.600 5 11 3 12 2z"/>',
    facets:[{key:'kind',title:'Kind',options:planeKinds,colours:planeColours,of:p=>p.kind},{key:'height',title:'Altitude',options:{high:'Above 30,000 ft',mid:'10,000 to 30,000 ft',low:'Below 10,000 ft'},of:height},{key:'operator',title:'Airline or operator',of:p=>p.operator||'Private or unlisted',top:14},{key:'famous',title:'Famous and special aircraft',of:p=>p.famous,skip:true,top:14},{key:'type',title:'Aircraft type',of:p=>p.type||'Unknown',top:8}],
    sort:(a,b)=>(b.kind==='military')-(a.kind==='military')||b.speed-a.speed,
    line:p=>[(p.operator||planeKinds[p.kind])+(p.type?', '+p.type:''),number.format(p.feet)+' ft'].join(' at ')},
  cruises:{name:'Cruises',colour:'#ff5d8f',traffic:true,icon:'<path d="M2.500 14.500h19l-2.500 5h-14zM5 14.500V11h13l1.500 3.500M7 11V8h9l1.500 3M10 8V5h3l.8 3"/>',
    facets:[{key:'kind',title:'Cruise line',options:Object.fromEntries(Object.entries(cruiseLines).map(([k,v])=>[k,v.name])),colours:Object.fromEntries(Object.entries(cruiseLines).map(([k,v])=>[k,v.colour])),of:s=>s.kind},{key:'heard',title:'Last heard',options:{now:'In the past hour',day:'Earlier today',week:'Earlier this week'},of:s=>Date.now()-s.at<3600000?'now':Date.now()-s.at<86400000?'day':'week'},{key:'moving',title:'Movement',options:{yes:'Under way',no:'In port or stopped'},of:s=>s.speed>=.5?'yes':'no'}],
    sort:(a,b)=>Object.keys(cruiseLines).indexOf(a.kind)-Object.keys(cruiseLines).indexOf(b.kind)||a.name.localeCompare(b.name),
    line:s=>cruiseLines[s.kind].name+(Date.now()-s.at>3600000?', last heard '+ago(s.at):s.speed>=.5?', '+s.speed.toFixed(1)+' knots':', stopped')},
  ships:{name:'Ships',colour:'#2fd4c2',traffic:true,icon:'<path d="M3 14h18l-2.500 6h-13zM6 14V9h12v5M10 9V5h4v4"/>',
    facets:[{key:'kind',title:'Kind',options:shipKinds,colours:shipColours,of:s=>s.kind},{key:'moving',title:'Movement',options:{yes:'Under way',no:'Stopped'},of:s=>s.speed>=.5?'yes':'no'},{key:'flag',title:'Flag',of:s=>s.flag||'none',label:v=>v==='none'?'Not reported':regionName(v),top:10}],
    sort:(a,b)=>b.named-a.named||(b.length||0)-(a.length||0),
    line:s=>shipKinds[s.kind]+(s.flag?', '+regionName(s.flag):'')+(s.speed>=.5?', '+s.speed.toFixed(1)+' knots':', stopped')},
  satellites:{name:'Satellites',colour:'#aab4ff',traffic:true,icon:'<path d="m9 12 3-3 3 3-3 3zM3.500 9.500l3-3 4 4-3 3zM13.500 13.500l3-3 4 4-3 3zM12 9V5M9 5h6"/>',
    facets:[{key:'kind',title:'Purpose',options:satKinds,colours:satColours,of:s=>s.kind},{key:'orbit',title:'Orbit',options:orbitKinds,of:s=>s.orbit},{key:'age',title:'Launched',options:{now:'This year','2020s':'2020 to last year','2010s':'2010 to 2019',older:'Before 2010',unknown:'Unknown'},of:satAge}],
    sort:(a,b)=>(b.kind==='station')-(a.kind==='station')||(b.kind==='science')-(a.kind==='science')||(b.intl||'').localeCompare(a.intl||''),
    line:s=>satKinds[s.kind]+', '+number.format(Math.round((s.perigee+s.apogee)/2))+' km up'},
  news:{name:'News',colour:layerColours.news,icon:'<path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-3 2M7 8h7M7 12h7M7 15h5"/>',
    facets:[{key:'topic',title:'Topic',options:Object.fromEntries(['geopolitics','economy','transport','infrastructure','news'].map(k=>[k,k==='news'?'General':categories[k].label])),colours:Object.fromEntries(Object.entries(categories).map(([k,v])=>[k,v.color])),of:e=>e.category},{key:'outlet',title:'Outlet',of:outlet,top:12},{key:'mapped',title:'Location',options:{yes:'Place named in the headline',no:'No place named'},of:e=>spots(e).length?'yes':'no'}]},
  disasters:{name:'Disasters',colour:layerColours.disasters,icon:'<path d="M12 3c1 4 5 5.500 5 10.500A5 5 0 0 1 7 14c0-2 1-3 2-4 .3 1.500 1 2 1.700 2C11.500 9 10.500 6 12 3z"/>',
    facets:[{key:'type',title:'Type',of:disasterType},{key:'strength',title:'Strength',options:{m6:'Magnitude 6 and up',m5:'Magnitude 5 to 6',m45:'Magnitude 4.5 to 5',m25:'Magnitude 2.5 to 4.5','alert-red':'Red alert','alert-orange':'Orange alert','alert-green':'Green alert',none:'Not graded'},of:strength},{key:'outlet',title:'Reported by',of:outlet,top:8}]},
  weather:{name:'Weather',colour:layerColours.weather,icon:'<path d="M7 16a4 4 0 1 1 .8-7.900A5 5 0 0 1 17 10a3 3 0 0 1 .5 6zM9 19l-1 2M13 19l-1 2M17 19l-1 2"/>',
    facets:[{key:'type',title:'Type',of:weatherType},{key:'outlet',title:'Reported by',of:outlet,top:8}]},
  cyber:{name:'Cyber',colour:layerColours.cyber,icon:'<path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6zM9 12l2 2 4-4"/>',
    facets:[{key:'type',title:'Type',options:{news:'Headlines',flaw:'Exploited software flaws'},of:e=>e.provider==='cisa'?'flaw':'news'},{key:'outlet',title:'Reported by',of:outlet,top:8}]},
  launches:{name:'Launches',colour:layerColours.launches,icon:'<path d="M12 2c3 3 4 6 4 10l2 4h-4l-2 2-2-2H6l2-4c0-4 1-7 4-10zM12 9v2M10 20l2 2 2-2"/>',
    facets:[{key:'provider',title:'Launched by',of:l=>l.provider,top:10},{key:'status',title:'Status',of:l=>l.status}]}
};
const eventLayers=['news','disasters','weather','cyber'];
for(const [id,layer] of Object.entries(layers)) Object.assign(layer,{id,on:true,items:[],shown:[],filters:{},status:'Loading',at:0,limit:60});

const state={panel:'now',selected:null,days:[7,0],sort:'priority',results:new Map(),status:new Map(),attempts:new Map(),refreshing:false,story:null,step:0,playing:0,tour:0,limit:60,
  earth:{night:true,borders:true,aurora:true,today:false,links:true,labels:true},followed:false};
const layerFor=e=>e.category==='nature'?'disasters':e.category==='weather'?'weather':e.category==='cyber'?'cyber':'news';
const spots=e=>e.coords?[{label:e.short||e.place,coords:e.coords}]:e.mentions||[];
for(const event of cases.flatMap(c=>c.events)) event.layer=layerFor(event);
const placeName=e=>String(e.place||'').replace(/ · (?:headline mention|named together)$/,'');
const stalePlanes=()=>layers.aircraft.at>0&&Date.now()-layers.aircraft.at>1200000;
const itemColour=item=>item.layer==='aircraft'&&Date.now()-item.at>1200000?'#8f8a78':item.layer==='cruises'?cruiseLines[item.kind].colour:item.layer==='ships'?shipColours[item.kind]:item.layer==='aircraft'?planeColours[item.kind]:item.layer==='satellites'?satColours[item.kind]:
  item.layer==='news'||state.story?categories[item.category]?.color||layerColours.news:layerColours[item.layer];

function passes(layer,item,except){
  for(const facet of layer.facets){
    const chosen=layer.filters[facet.key];
    if(chosen?.size&&facet.key!==except&&!chosen.has(facet.of(item))) return false;
  }
  return true;
}
const activeFilters=()=>Object.values(layers).flatMap(layer=>layer.facets.flatMap(facet=>[...(layer.filters[facet.key]||[])].map(value=>({layer,facet,value}))));
const optionLabel=(facet,value)=>facet.options?.[value]??facet.label?.(value)??value;

function priority(event){
  if(event.layer==='launches') return 0;
  const base={nature:10,weather:8,geopolitics:19,transport:12,cyber:13,infrastructure:14,economy:11,news:9};
  const m=magnitude(event), severity={red:26,orange:13,green:0}[event.severity]||0;
  const routine=event.provider==='nws'&&event.metric!=='Extreme'?12:0;
  return (base[event.category]||0)+severity-routine+(m?Math.max(-9,(m-5.3)*11):0)+(spots(event).length?4:0)+(event.image?2:0)
    +(event.metric?.startsWith('Extreme')?9:0)-(event.provider==='cisa'?6:0)-Math.max(0,(Date.now()-Date.parse(event.time))/3600000)*.75;
}
function within(event){
  const age=(Date.now()-Date.parse(event.time))/86400000;
  return age<=state.days[0]&&age>=state.days[1]-.02;
}

/* ---------- Globe ---------- */

const planet=createPlanet({canvas:$('globe'),assets:EMBED,onHover:hover,onPick:picked,onSurface:here,onMove:()=>{stopTour();setFollow(false);},onFrame:frame});
if(!planet){
  $('stage').append(node('p',{class:'empty',style:'position:absolute;inset:40% 10% auto 45%'},'This browser has WebGL turned off, so the globe cannot be drawn. Everything is still listed in the sidebars.'));
}
const nothing=new Proxy(()=>nothing,{get:(_,key)=>key===Symbol.toPrimitive?()=>0:key==='then'?undefined:nothing,apply:()=>undefined,set:()=>true});
const globe=planet||nothing;
const craft=planet?{
  satellites:planet.addTraffic('satellites',{icon:'satellite',capacity:26000,near:22,far:2.3,opacity:.95,farOpacity:.62,dotBelow:8.5}),
  ships:planet.addTraffic('ships',{icon:'ship',capacity:60000,near:17,far:2.3,opacity:.96,farOpacity:.85,dotBelow:5}),
  cruises:planet.addTraffic('cruises',{icon:'ship',capacity:600,near:40,far:13,opacity:1,farOpacity:1,dotBelow:5}),
  aircraft:planet.addTraffic('aircraft',{icon:'plane',capacity:26000,near:27,far:7.5,opacity:1,farOpacity:.95,dotBelow:4.6})
}:{};
const rgb=new Map();
const colourOf=hex=>{if(!rgb.has(hex)) rgb.set(hex,globe.colour(hex));return rgb.get(hex);};
const FROZEN=600000;

function surfaceMotion(item){
  const age=Math.max(0,Date.now()-item.at), live=age<(item.layer==='cruises'?3600000:FROZEN*2), lift=1.0015+(item.alt||0)*.0009;
  const p=place(item.lon,item.lat,lift), d=heading(item.lon,item.lat,item.heading), t=heading(item.lon,item.lat,item.track);
  const speed=live?item.velocity/6371:0;
  return [p.map((v,i)=>v+t[i]*speed*age/1000),t.map(v=>v*speed),d];
}
function plot(id){
  const layer=layers[id], cloud=craft[id];
  if(!cloud) return;
  const now=globe.clock();
  cloud.begin(layer.items.length);
  layer.items.slice(0,cloud.count).forEach((item,i)=>{
    item.index=i;
    if(id!=='satellites') cloud.motion(i,...(([p,v,d])=>[p,v,now,d])(surfaceMotion(item)));
    cloud.paint(i,colourOf(itemColour(item)),0);
  });
  cloud.flush();mask(id);
}
const craftScale=item=>item.layer==='cruises'?(Date.now()-item.at>3600000?.72:1):item.layer==='satellites'?(item.kind==='station'?2.6:item.kind==='starlink'?.8:1.05):item.layer==='ships'?(item.length>200?1.3:1):item.kind==='military'?1.15:1;
function mask(id){
  const layer=layers[id], cloud=craft[id], filtered=Object.values(layer.filters).some(s=>s.size);
  layer.shown=layer.items.filter(item=>passes(layer,item));
  if(!cloud) return;
  const keep=new Set(layer.shown);
  for(let i=0;i<cloud.count;i++){const item=layer.items[i];cloud.show(i,keep.has(item)&&(id!=='satellites'||item.live!==false)?craftScale(item)*(filtered&&layer.shown.length<3000?1.45:1):0);}
  cloud.flush('aSize');cloud.setVisible(layer.on&&!state.story);
}

/* Satellites are re-propagated a few at a time; the graphics card carries them between updates. */
let cursor=0,settled=false;
function moveSatellites(dt){
  const layer=layers.satellites,cloud=craft.satellites,count=cloud?.count||0;
  if(!count||!layer.on) return;
  const amount=Math.min(count-cursor,settled?Math.max(8,Math.ceil(count*dt/14)):1400), at=globe.clock(), now=new Date(), later=new Date(now.getTime()+10000);
  let changed=false;
  for(let i=cursor;i<cursor+amount;i++){
    const sat=layer.items[i], a=satellitePosition(sat,now), b=a&&satellitePosition(sat,later);
    if(!b){if(sat.live!==false){sat.live=false;cloud.show(i,0);changed=true;}continue;}
    const p=satVector(a),q=satVector(b);
    cloud.motion(i,p,q.map((v,k)=>(v-p[k])/10),at);
  }
  cloud.flushRange(cursor,amount);
  if(changed) cloud.flush('aSize');
  cursor+=amount;if(cursor>=count){cursor=0;settled=true;}
}
function satVector(ecef){const g=ecefToGeo(ecef);return place(g.lon,g.lat,orbitRadius(g.alt));}

const vectorOf=item=>{
  if(!item) return null;
  if(item.layer in craft&&item.index!=null) return craft[item.layer].positionOf(item.index);
  const spot=spots(item)[0];return spot?place(...spot.coords,1.002):null;
};
function whereIs(item){
  if(!item.layer) return null;
  if(item.layer==='satellites'){const p=satellitePosition(item,new Date());return p&&ecefToGeo(p);}
  const v=vectorOf(item);if(!v) return null;
  const [lon,lat]=unplace(v);return {lon,lat,alt:item.alt||0};
}

/* ---------- Pins, links and labels ---------- */

let labelled=[];
function visibleEvents(){
  if(state.story) return state.story.events.slice(0,state.step+1);
  return ['launches',...eventLayers].flatMap(id=>layers[id].on?layers[id].shown:[]);
}
function drawPins(){
  if(!planet) return;
  const groups=new Map();
  for(const event of visibleEvents()) for(const spot of spots(event)){
    const near=event.layer==='weather'?1.6:.8, key=[Math.round(spot.coords[0]/near),Math.round(spot.coords[1]/near)].join();
    let group=groups.get(key);
    if(!group) groups.set(key,group={coords:spot.coords,label:spot.label||event.place,events:[]});
    group.events.push(event);
  }
  const chosen=state.selected;
  const list=[...groups.values()].map(group=>{
    group.events.sort((a,b)=>priority(b)-priority(a));
    const top=group.events[0], m=Math.max(...group.events.map(magnitude)), severe=group.events.some(e=>e.severity==='red'||e.metric==='Extreme');
    const size=state.story?3:Math.log2(1+group.events.length);
    return {...group,color:itemColour(top),height:top.category==='weather'&&!severe?.045:Math.min(.42,.05+size*.055+(m>5?(m-5)*.05:0)+(severe?.07:0)),
      spread:.035+Math.min(.06,size*.008)+(m>4.5?(m-4.5)*.03:0),selected:group.events.includes(chosen)||chosen?.group===group.label,score:priority(top)+size*4-(top.category==='weather'&&!severe?30:0)};
  });
  planet.setPins(list);
  labelled=planet.pins().filter(p=>p.score>-8).sort((a,b)=>b.score-a.score).slice(0,state.story?8:16);
  const box=$('labels');box.replaceChildren(...labelled.map(pin=>node('span',{},pin.label+(pin.events.length>1?'  '+pin.events.length:''))));
  labelled.forEach((pin,i)=>{pin.tag=box.children[i];});
  drawLinks();
}
function drawLinks(){
  const lines=[];
  if(state.story){
    const shown=new Map(visibleEvents().map(e=>[e.id,e]));
    for(const edge of state.story.edges){const a=shown.get(edge.from),b=shown.get(edge.to);if(a?.coords&&b?.coords) lines.push({points:arcBetween(a.coords,b.coords,.3),color:categories[b.category].color,width:2,flow:2});}
  }else if(state.earth.links&&layers.news.on){
    const pairs=new Map();
    for(const event of eventLayers.flatMap(id=>layers[id].on?layers[id].shown:[])) if(!event.coords&&event.mentions?.length>1)
      for(let i=1;i<event.mentions.length;i++){const ends=[event.mentions[0],event.mentions[i]].sort((a,b)=>a.label.localeCompare(b.label)),key=ends.map(e=>e.label).join('|');const old=pairs.get(key);if(old) old.n++;else pairs.set(key,{ends,n:1,color:itemColour(event)});}
    for(const {ends,n,color} of [...pairs.values()].sort((a,b)=>b.n-a.n).slice(0,70)) lines.push({points:arcBetween(ends[0].coords,ends[1].coords,.34,48),color,width:Math.min(3,.8+n*.4),flow:1.500,opacity:Math.min(.95,.45+n*.12)});
  }
  planet?.setRibbon('links',lines);
}

let tick=0;
function frame(_,dt){
  moveSatellites(dt);
  const chosen=state.selected, vector=chosen&&chosen.layer&&vectorOf(chosen), spot=vector&&planet.project(vector);
  $('reticle').hidden=!spot||spot.hidden;
  if(spot&&!spot.hidden) $('reticle').style.transform=`translate(${spot.x}px,${spot.y}px)`;
  const taken=[], zoom=planet.view.dist;
  for(const pin of labelled){
    const p=state.earth.labels&&planet.project(pin.vector.map(v=>v*(1.006+pin.height*Math.min(1.15,(zoom-1)/2.4))));
    let ok=p&&!p.hidden;
    if(ok){const wide=Math.min(210,pin.label.length*7+20);ok=!taken.some(b=>Math.abs(b.y-p.y)<17&&b.x<p.x+wide&&b.x+b.wide>p.x);if(ok) taken.push({x:p.x,y:p.y,wide});}
    pin.tag.style.visibility=ok?'visible':'hidden';
    if(ok) pin.tag.style.transform=`translate(${p.x+8}px,${p.y-10}px)`;
  }
  tagCruises(taken,zoom);
  if((tick+=dt)>1){tick=0;live();}
}

const tags=[];
function tagCruises(taken,zoom){
  const layer=layers.cruises,few=layer.shown.length<45||zoom<2.7;let used=0;
  if(layer.on&&!state.story&&few&&state.earth.labels) for(const ship of layer.shown){
    if(used>=40) break;
    if(ship.index==null) continue;
    const p=planet.project(craft.cruises.positionOf(ship.index));
    if(!p||p.hidden||p.x<0||p.y<60||p.x>innerWidth||p.y>innerHeight) continue;
    const wide=ship.name.length*7+10;
    if(taken.some(b=>Math.abs(b.y-p.y)<16&&b.x<p.x+wide&&b.x+b.wide>p.x)) continue;
    taken.push({x:p.x,y:p.y,wide});
    let tag=tags[used];
    if(!tag){tag=node('span',{class:'ship'});tags.push(tag);$('tags').append(tag);}
    if(tag.textContent!==ship.name) tag.textContent=ship.name;
    tag.style.color=itemColour(ship);tag.style.visibility='visible';tag.style.transform=`translate(${p.x+19}px,${p.y-9}px)`;used++;
  }
  for(let i=used;i<tags.length;i++) tags[i].style.visibility='hidden';
}

/* ---------- Selection ---------- */

const tip=$('tip');
function hover(hit,at){
  $('globe').classList.toggle('hot',Boolean(hit));
  tip.hidden=!hit;if(!hit) return;
  let title,line,colour;
  if(hit.type==='pin'){
    const events=hit.pin.events;colour=hit.pin.color;
    title=events.length>1?`${hit.pin.label}: ${events.length} reports`:events[0].title;line=events.length>1?events[0].title:placeName(events[0]);
  }else{const item=layers[hit.type].items[hit.index];title=item.name;line=layers[hit.type].line(item);colour=itemColour(item);}
  tip.style.setProperty('--c',colour);
  tip.replaceChildren(node('strong',{},title),node('small',{},line||''));
  const x=at[0]+tip.offsetWidth+30>innerWidth?at[0]-tip.offsetWidth-14:at[0]+16;
  tip.style.transform=`translate(${x}px,${Math.max(70,Math.min(innerHeight-90,at[1]+14))}px)`;
}
function picked(hit){
  tip.hidden=true;stopTour();
  if(hit.type==='pin'){hit.pin.events.length>1?selectPlace(hit.pin):select(hit.pin.events[0],{fly:false});}
  else select(layers[hit.type].items[hit.index],{fly:false});
}
const phone=()=>matchMedia('(max-width: 820px)').matches;
function frameGlobe(){
  if(!planet) return;
  const drawer=!document.body.classList.contains('shut'),detail=!$('detail').hidden;
  if(phone()) planet.shift(0,drawer||detail?-.23:-.02);
  else{
    const left=84+(drawer?$('drawer').offsetWidth:0),right=detail?$('detail').offsetWidth:0;
    planet.shift((left-right)/2/innerWidth,-.012);
  }
}
function showDetail(...content){
  const panel=$('detail');
  panel.replaceChildren(button({class:'close','aria-label':'Close details',onclick:()=>select(null)},'×'),...content.filter(Boolean));
  panel.hidden=false;panel.scrollTop=0;document.body.classList.add('open');frameGlobe();
}
function hideDetail(){$('detail').hidden=true;document.body.classList.remove('open');frameGlobe();}

let ticket=0,liveFacts=null;
function select(item,{fly=true,dist}={}){
  const mine=++ticket;state.selected=item;liveFacts=null;setFollow(false);
  for(const id of ['orbit','ring','route','trail']) planet?.setRibbon(id,[]);
  if(!item){hideDetail();markRows();drawPins();syncHash();return;}
  if(item.layer in craft) craftDetail(item,mine);else eventDetail(item);
  markRows();drawPins();
  const spot=whereIs(item);
  if(fly&&spot){
    const current=planet?.view.dist||4, far=item.layer==='satellites'?Math.max(2.700,orbitRadius(spot.alt)*2.2):item.layer==='aircraft'?1.75:item.layer==='ships'||item.layer==='cruises'?1.55:2.5;
    globe.fly([spot.lon,spot.lat],{dist:dist||(item.layer==='satellites'?far:Math.min(current,far))});
  }
  syncHash();say(item.title||item.name);
}
function selectPlace(pin){
  const mine=++ticket;state.selected={group:pin.label};liveFacts=null;setFollow(false);
  for(const id of ['orbit','ring','route','trail']) planet.setRibbon(id,[]);
  const events=pin.events, picture=events.find(e=>e.image);
  showDetail(picture&&figure({src:picture.image,credit:picture.sources?.[0]?.label,url:picture.sources?.[0]?.url}),
    node('div',{class:'info'},node('p',{class:'sort'},'Reports from one place'),node('h2',{},pin.label),
      node('p',{class:'quiet'},events.length+' reports. News is placed by the location named in its headline.'),
      node('div',{class:'block'},...events.slice(0,40).map(eventRow))));
  drawPins();markRows();void mine;
}
function setFollow(on){
  if(!on&&!state.followed) return;
  state.followed=on;
  const item=state.selected;
  globe.follow(on&&item?()=>{const v=vectorOf(item);return v&&unplace(v);}:null);
  $('detail').querySelector('[data-follow]')?.setAttribute('aria-pressed',String(on));
}

function figure(photo){
  if(!photo?.src||!safeUrl(photo.src)) return null;
  const image=node('img',{src:photo.src,alt:'',referrerpolicy:'no-referrer'}),holder=node('figure',{class:'photo'},image);
  image.addEventListener('error',()=>holder.remove());
  const url=photo.url&&safeUrl(photo.url);
  if(photo.credit) holder.append(node('figcaption',{},photo.note?photo.note+' ':'',url?node('a',{href:url,target:'_blank',rel:'noopener noreferrer'},photo.credit):photo.credit));
  return holder;
}
const outLink=(label,url,main)=>safeUrl(url)&&node('a',{href:safeUrl(url),target:'_blank',rel:'noopener noreferrer',class:main?'main':null},label);
const facts=pairs=>node('dl',{class:'facts'},...pairs.filter(p=>p&&p[1]!=null&&(p[1]!==''||p[2])).flatMap(([k,v,id])=>[node('dt',{},k),node('dd',{'data-live':id},String(v))]));
const degrees=(lon,lat)=>Math.abs(lat).toFixed(2)+'° '+(lat<0?'S':'N')+', '+Math.abs(lon).toFixed(2)+'° '+(lon<0?'W':'E');
const kindLine=(item,text)=>node('p',{class:'sort',colour:itemColour(item)},node('i'),text);
const followButton=()=>button({'data-follow':true,'aria-pressed':'false',onclick:e=>{const on=e.currentTarget.getAttribute('aria-pressed')!=='true';const spot=whereIs(state.selected);if(on&&spot)globe.fly([spot.lon,spot.lat],{dist:planet?.view.dist});setFollow(on);}},'Follow');

function eventDetail(event){
  const source=event.sources?.[0], launch=event.layer==='launches', headline=Boolean(event.headline);
  const picture=event.image&&figure({src:event.image,credit:launch?'Launch Library 2':source?.label,url:launch?event.url:source?.url});
  const body=node('div',{class:'info'},kindLine(event,launch?'Rocket launch':headline?(categories[event.category].label==='World news'?'World news':categories[event.category].label+' news'):event.kind||layers[event.layer]?.name),node('h2',{},event.title));
  if(launch){
    body.append(node('p',{class:'count','data-live':'count'},countdown(event)),facts([['Lifts off',when(event.time)],['From',event.place],['By',event.provider],['Rocket',event.rocket],['Status',event.status]]));
    if(event.description) body.append(node('p',{},event.description));
    body.append(node('div',{class:'buttons'},outLink('Open launch page',event.url,true)));
    liveFacts=()=>{const e=$('detail').querySelector('[data-live=count]');if(e) e.textContent=countdown(event);};
  }else{
    body.append(node('p',{class:'quiet'},when(event.time)+(String(event.time).length>10?', '+ago(Date.parse(event.time)):'')));
    const links=(event.sources||[]).map((s,i)=>outLink(headline?'Read it at '+s.label:s.label,s.url,!i));
    if(headline) body.append(node('div',{class:'buttons'},...links));
    body.append(facts([['Place',placeName(event)],['Reading',event.metric]]),node('p',{},event.description));
    if(!headline) body.append(node('div',{class:'buttons'},...links));
    if(state.story) body.append(storyLinks(event));
    else{
      const words=new Set(event.title.toLowerCase().match(/[\p{L}]{5,}/gu)||[]), here=spots(event).map(s=>s.coords);
      const related=eventLayers.flatMap(id=>layers[id].items).filter(e=>e!==event&&within(e)).map(e=>{
        const shared=(e.title.toLowerCase().match(/[\p{L}]{5,}/gu)||[]).filter(w=>words.has(w)).length;
        const close=spots(e).some(s=>here.some(h=>distanceKm(h,s.coords)<250));
        return [shared*2+(close?1.5:0),e];
      }).filter(([score])=>score>=3.500).sort((a,b)=>b[0]-a[0]).slice(0,6);
      if(related.length) body.append(node('div',{class:'block'},node('h3',{},'More on this'),...related.map(([,e])=>eventRow(e))));
    }
  }
  showDetail(picture,body);
}
function countdown(launch){
  const s=Math.round((Date.parse(launch.time)-Date.now())/1000);
  if(!launch.precise) return 'Date to be confirmed';
  if(s<0) return 'Window opened '+ago(Date.parse(launch.time));
  const p=n=>String(n).padStart(2,'0');
  return (s>=86400?Math.floor(s/86400)+'d ':'')+p(Math.floor(s%86400/3600))+':'+p(Math.floor(s%3600/60))+':'+p(s%60);
}
function storyLinks(event){
  const block=node('div',{class:'block'},node('h3',{},'What it is connected to')), edges=state.story.edges.filter(e=>e.from===event.id||e.to===event.id);
  if(!edges.length) block.append(node('p',{class:'quiet'},'No recorded connection.'));
  for(const edge of edges){
    const other=state.story.events.find(e=>e.id===(edge.to===event.id?edge.from:edge.to));
    block.append(eventRow(other),node('p',{class:'quiet'},edge.label+'. '+edge.note),node('div',{class:'buttons'},outLink('Read the evidence',edge.source.url)));
  }
  return block;
}

function craftDetail(item,mine){
  const body=node('div',{class:'info'}), slot=node('div'), layer=layers[item.layer];
  body.append(kindLine(item,layer.facets[0].options[item.kind]),node('h2',{},item.name));
  const spot=whereIs(item)||{lon:0,lat:0,alt:0};
  if(item.layer==='satellites'){
    body.append(node('div',{class:'buttons'},followButton(),outLink('See when it passes over you','https://www.n2yo.com/passes/?s='+item.norad)),
      facts([['Now over',degrees(spot.lon,spot.lat),'pos'],['Height',number.format(Math.round(spot.alt))+' km','alt'],['Speed','','speed'],['One lap of Earth',item.minutes>=120?(item.minutes/60).toFixed(1)+' h':Math.round(item.minutes)+' min'],['Orbit',orbitKinds[item.orbit]],['Tilt',item.inclination.toFixed(1)+'°'],['Launched',item.year],['Catalog number',item.norad]]),
      node('p',{class:'quiet'},'Position calculated live from CelesTrak orbit data dated '+when(new Date(item.epoch).toISOString())+'. Heights are compressed on the globe so every orbit fits.'));
    drawOrbit(item);
    let turn=0;
    liveFacts=()=>{
      const now=new Date(),a=satellitePosition(item,now),b=satellitePosition(item,new Date(+now+1000),now);if(!a||!b) return;
      const g=ecefToGeo(a),speed=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
      fill({pos:degrees(g.lon,g.lat),alt:number.format(Math.round(g.alt))+' km',speed:speed.toFixed(2)+' km/s'});
      drawFootprint(g);if(++turn%15===0) drawOrbit(item);
    };
  }else if(item.layer==='ships'||item.layer==='cruises'){
    if(item.layer==='cruises'&&Date.now()-item.at>3600000) body.append(node('p',{class:'warn'},'Last heard '+ago(item.at)+', then out of range of shore receivers. It has probably moved since.'));
    body.append(node('div',{class:'buttons'},followButton(),outLink('Open on MarineTraffic','https://www.marinetraffic.com/en/ais/details/ships/mmsi:'+item.mmsi)),
      facts([['Cruise line',item.layer==='cruises'?cruiseLines[item.kind].name:null],['Speed',item.speed.toFixed(1)+' knots'],['Course',Math.round(item.course)+'°'],['Status',item.status],['Heading for',item.destination],['Due (UTC)',item.eta],['Flag',item.flag&&regionName(item.flag)],['Size',item.length&&item.length+' m'+(item.beam?' by '+item.beam+' m':'')],['Position',degrees(spot.lon,spot.lat),'pos'],['MMSI',item.mmsi],['Heard',ago(item.at)]]),
      node('p',{class:'quiet'},'Reported by the ship’s own AIS transponder, via Open Waters.'));
    liveFacts=()=>{const s=whereIs(item);if(s) fill({pos:degrees(s.lon,s.lat)});};
    shipTrack(item.mmsi).then(points=>{
      if(mine!==ticket||points.length<2) return;
      planet?.setRibbon('trail',[{points:points.map(p=>place(p[0],p[1],1.0014)),color:itemColour(item),width:2.4,fade:1,opacity:1}]);
    }).catch(()=>{});
  }else{
    const old=Date.now()-item.at>FROZEN*2;
    if(old) body.append(node('p',{class:'warn'},'Last seen here '+ago(item.at)+'. This is not its position now.'));
    const route=node('div');
    body.append(route,node('div',{class:'buttons'},!old&&followButton(),item.call&&outLink('Open on FlightAware','https://www.flightaware.com/live/flight/'+encodeURIComponent(item.call)),outLink('Open on adsb.lol','https://adsb.lol/?icao='+encodeURIComponent(item.hex))),
      facts([['Altitude',number.format(item.feet)+' ft'],['Ground speed',item.speed+' knots'],['Heading',item.heading+'°'],['Type',item.type],['Registration',item.reg],['Operator',item.operator],['Position',degrees(spot.lon,spot.lat),'pos'],['Transponder',item.hex.toUpperCase()],['Heard',ago(item.at)]]));
    liveFacts=()=>{const s=whereIs(item);if(s&&!old) fill({pos:degrees(s.lon,s.lat)});};
    flightRoute(item.call).then(found=>{
      if(mine!==ticket||!found) return;
      const end=p=>node('div',{},node('b',{},p.code),node('small',{},p.city||p.name));
      route.replaceChildren(node('div',{class:'route'},end(found.from),svg('<path d="M2 12h20M16 7l6 5-6 5"/>'),end(found.to)),found.airline?node('p',{class:'quiet'},found.airline+'. Usual route for this flight number.'):'');
      const at=whereIs(item);if(!at) return;
      planet?.setRibbon('route',[{points:arcBetween(found.from.coords,[at.lon,at.lat],.03),color:'#ffcf5c',width:2.2,opacity:.9},{points:arcBetween([at.lon,at.lat],found.to.coords,.03),color:'#ffcf5c',width:2.2,flow:4,opacity:.75}]);
    }).catch(()=>{});
  }
  body.append(slot);showDetail(body);
  photoFor(item).then(photo=>{
    if(mine!==ticket||!photo) return;
    const picture=figure({...photo,note:photo.exact?(item.layer==='cruises'?'This ship.':'This exact aircraft.'):'Example of its type.'});
    if(picture) body.before(picture);
    if(photo.about) slot.append(node('div',{class:'block'},node('h3',{},'About the '+photo.aboutTitle),node('p',{class:'quiet'},photo.about.length>330?photo.about.slice(0,330).replace(/\s\S*$/,'')+'…':photo.about),node('div',{class:'buttons'},outLink('Read on Wikipedia',photo.aboutUrl))));
  }).catch(()=>{});
}
const fill=values=>{for(const [key,value] of Object.entries(values)){const e=$('detail').querySelector(`[data-live=${key}]`);if(e) e.textContent=value;}};
function live(){liveFacts?.();}
function drawOrbit(sat){
  const now=Date.now(),date=new Date(now),steps=220,span=Math.min(sat.minutes,1440*2)*60000;
  const points=Array.from({length:steps+1},(_,i)=>satellitePosition(sat,new Date(now+span*i/steps),date)).filter(Boolean).map(satVector);
  planet?.setRibbon('orbit',[{points,color:satColours[sat.kind],width:2,flow:3,opacity:.95}]);
}
function drawFootprint(g){
  const reach=Math.acos(6371/(6371+Math.max(50,g.alt)))*180/Math.PI,b=g.lat*Math.PI/180,r=reach*Math.PI/180;
  const points=Array.from({length:97},(_,i)=>{const a=i/96*2*Math.PI,lat=Math.asin(Math.sin(b)*Math.cos(r)+Math.cos(b)*Math.sin(r)*Math.cos(a));
    const lon=g.lon*Math.PI/180+Math.atan2(Math.sin(a)*Math.sin(r)*Math.cos(b),Math.cos(r)-Math.sin(b)*Math.sin(lat));return place(lon*180/Math.PI,lat*180/Math.PI,1.003);});
  planet?.setRibbon('ring',[{points,color:'#f2c968',width:1.3,opacity:.6}]);
}

/* A click on open ground: everything around that point. */
function here(spot,mine=false){
  if(!spot){if(state.selected) select(null);return;}
  stopTour();
  const id=++ticket;state.selected={group:'here'};liveFacts=null;setFollow(false);
  for(const ribbon of ['orbit','ring','route','trail']) planet?.setRibbon(ribbon,[]);
  drawFootprint({lon:spot[0],lat:spot[1],alt:22});
  const country=globe.countryAt(...spot), [sunLon,sunLat]=sunPoint(), sun=Math.asin(Math.sin(spot[1]*Math.PI/180)*Math.sin(sunLat*Math.PI/180)+Math.cos(spot[1]*Math.PI/180)*Math.cos(sunLat*Math.PI/180)*Math.cos((spot[0]-sunLon)*Math.PI/180))*180/Math.PI;
  const close=(layer,limit)=>layers[layer].shown.map(item=>{
    if(!layers[layer].on||item.index==null) return null;
    const v=vectorOf(item),[lon,lat]=unplace(v);return [distanceKm(spot,[lon,lat]),item];
  }).filter(p=>p&&p[0]<limit).sort((a,b)=>a[0]-b[0]);
  const planes=close('aircraft',500),ships=[...close('cruises',300),...close('ships',300)],sats=close('satellites',1200).filter(([,s])=>s.orbit==='leo'),events=[...new Set(visibleEvents())].map(e=>[Math.min(...spots(e).map(s=>distanceKm(spot,s.coords)),1e9),e]).filter(([d])=>d<900).sort((a,b)=>priority(b[1])-priority(a[1]));
  const section=(title,list,empty)=>node('div',{class:'block'},node('h3',{},title),...(list.length?list.slice(0,5).map(([d,item])=>item.layer in craft?craftRow(item,Math.round(d)+' km away'):eventRow(item)):[node('p',{class:'quiet'},empty)]));
  showDetail(node('div',{class:'info'},node('p',{class:'sort'},mine?'Where you are':'This spot right now'),node('h2',{},country||'Open water'),
    node('p',{class:'quiet'},degrees(...spot)+'. '+(sun>6?'The sun is up.':sun>-0.8?'The sun is low on the horizon.':sun>-12?'It is twilight.':'It is night.')),
    section('Reported nearby ('+events.length+')',events,'Nothing reported within 900 km.'),
    section('Satellites overhead ('+sats.length+')',sats,'None within 1,200 km.'),
    section('Ships nearby ('+ships.length+')',ships,'None heard within 300 km.'),
    section('Aircraft nearby ('+planes.length+')',planes,'None seen within 500 km.')));
  drawPins();markRows();void id;
}

/* ---------- Sidebars ---------- */

const icons={now:'<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3.500 2"/>',earth:'<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500a8.500 8.500 0 0 0 0 17c-3-3-3-14 0-17z" fill="currentColor"/>',stories:'<circle cx="5" cy="17" r="2.500"/><circle cx="19" cy="7" r="2.500"/><path d="M7 15.500C10 8 13 7 16.500 7"/>'};
function drawRail(){
  const total=Object.values(layers).reduce((sum,l)=>sum+(l.on&&!(l.id==='aircraft'&&stalePlanes())?l.shown.length:0),0);
  const item=(id,name,icon,colour,count,off)=>button({class:off?'off':null,colour,'data-panel':id,'aria-current':String(state.panel===id&&!document.body.classList.contains('shut')),title:off?name+' (hidden)':name,onclick:()=>openPanel(id)},svg(icon),node('span',{},name),count!=null&&node('b',{},count));
  const rail=$('rail'),at=rail.scrollTop,side=rail.scrollLeft,focus=document.activeElement?.dataset?.panel;
  rail.replaceChildren(item('now','Now',icons.now,'#f2c968',compactNumber(total)),node('hr'),
    ...Object.values(layers).map(l=>item(l.id,l.name,l.icon,l.colour,l.id==='aircraft'&&stalePlanes()?ago(l.at).replace(' ago',' old'):l.items.length?compactNumber(l.shown.length):l.failed||(eventLayers.includes(l.id)&&!state.refreshing)?'–':'…',!l.on)),node('hr'),
    item('stories','Stories',icons.stories,'#f2c968'),item('earth','Earth',icons.earth,'#9fb8ea'));
  rail.scrollTop=at;rail.scrollLeft=side;if(focus) rail.querySelector(`[data-panel=${focus}]`)?.focus({preventScroll:true});
}
function openPanel(id){
  const shut=document.body.classList.contains('shut');
  if(state.panel===id&&!shut&&!(phone()&&!$('detail').hidden)) document.body.classList.add('shut');
  else{document.body.classList.remove('shut');state.panel=id;state.limit=60;if(phone()) hideDetail();drawDrawer(true);}
  drawRail();frameGlobe();
}
const toggle=(on,label,colour,change)=>button({class:'switch',role:'switch','aria-checked':String(on),'aria-label':label,colour,onclick:e=>{const next=e.currentTarget.getAttribute('aria-checked')!=='true';e.currentTarget.setAttribute('aria-checked',String(next));change(next);}});
const drawerHead=(title,line,tools,warn)=>node('div',{class:'drawer-head'},node('h2',{},title),node('div',{class:'head-tools'},tools,button({class:'close','aria-label':'Close sidebar',onclick:()=>openPanel(state.panel)},'×')),line&&node('p',{class:warn?'warn':null},line));

function eventRow(event){
  const src=event.image&&safeUrl(event.image);
  const picture=src?node('img',{src,alt:'',loading:'lazy',referrerpolicy:'no-referrer'}):null;
  picture?.addEventListener('error',()=>picture.remove());
  const time=event.layer==='launches'?when(event.time):String(event.time).length===10?when(event.time):ago(Date.parse(event.time));
  return button({class:'row','data-id':event.id,colour:itemColour(event),onclick:()=>{stopTour();select(event);}},node('strong',{},event.title),
    node('small',{},node('i'),[event.headline?event.sources[0].label:event.layer==='launches'?event.provider:placeName(event),time].filter(Boolean).join(', ')),picture);
}
const craftRow=(item,note)=>button({class:'row','data-id':item.id,colour:itemColour(item),onclick:()=>{stopTour();select(item);}},node('strong',{},item.name),node('small',{},node('i'),note||layers[item.layer].line(item)));
function markRows(){for(const row of document.querySelectorAll('.row')) row.setAttribute('aria-current',String(row.dataset.id===state.selected?.id&&Boolean(state.selected?.id)));}

function facetBlock(layer,facet){
  const pool=layer.items.filter(item=>(layer.traffic||layer.id==='launches'||within(item))&&passes(layer,item,facet.key)), counts=new Map();
  for(const item of pool){const value=facet.of(item);if(value==null&&facet.skip) continue;counts.set(value,(counts.get(value)||0)+1);}
  const chosen=layer.filters[facet.key]||new Set();
  let values=facet.options?Object.keys(facet.options).filter(v=>counts.has(v)||chosen.has(v)):[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a));
  const total=values.length;
  if(facet.top&&!facet.open) values=[...new Set([...values.slice(0,facet.top),...chosen])];
  if(!values.length) return null;
  const most=Math.max(1,...counts.values());
  const block=node('section',{class:'facet'+(chosen.size?' has':'')},node('h3',{},facet.title),...values.map(value=>{
    const row=button({'aria-pressed':String(chosen.has(value)),'data-facet':facet.key+':'+value,colour:facet.colours?.[value]||layer.colour,onclick:()=>{
      const set=layer.filters[facet.key]||=new Set();set.has(value)?set.delete(value):set.add(value);
      if(!layer.on) setLayer(layer,true);
      refilter(layer.id);
    }},node('i'),node('span',{},optionLabel(facet,value)),node('em',{},number.format(counts.get(value)||0)));
    row.style.setProperty('--w',(counts.get(value)||0)/most*100+'%');return row;
  }));
  if(facet.top&&total>facet.top) block.append(button({class:'text',onclick:()=>{facet.open=!facet.open;drawDrawer();}},facet.open?'Show fewer':'Show all '+total));
  return block;
}
function statusLine(layer){
  if(!layer.traffic) return [`${number.format(layer.shown.length)} in this time window`];
  if(layer.failed) return [layer.failed,true];
  if(layer.id==='aircraft'&&layer.at&&Date.now()-layer.at>FROZEN*2) return [`Seen ${when(new Date(layer.at).toISOString())}, ${ago(layer.at)}. These are past positions, not live ones.`,true];
  if(layer.id==='cruises'&&layer.items.length) return [`${layer.shown.length} of ${cruiseFleet.length} known ships placed. Far from shore, a ship shows where it was last heard.`];
  return [layer.items.length?`${number.format(layer.shown.length)} of ${number.format(layer.items.length)} shown${layer.id==='satellites'?', moving live':', updated '+ago(layer.at)}`:'Loading'];
}
function setLayer(layer,on){layer.on=on;if(layer.traffic) craft[layer.id]?.setVisible(on&&!state.story);drawPins();drawRail();drawTime();}
function drawDrawer(reset){
  const drawer=$('drawer'), body=node('div',{class:'drawer-body'}), old=drawer.querySelector('.drawer-body')?.scrollTop||0, active=document.activeElement, focus=drawer.contains(active)?active.dataset.facet:null;
  const layer=layers[state.panel];
  let head;
  if(layer){
    const solo=Object.values(layers).every(l=>l.on===(l===layer));
    head=drawerHead(layer.name,statusLine(layer)[0],toggle(layer.on,'Show '+layer.name.toLowerCase(),layer.colour,on=>{setLayer(layer,on);drawDrawer();}),statusLine(layer)[1]);
    const filtered=Object.values(layer.filters).some(s=>s.size);
    body.append(node('div',{class:'solo'},button({onclick:()=>{for(const l of Object.values(layers)) l.on=solo||l===layer;for(const l of Object.values(layers)) craft[l.id]?.setVisible(l.on&&!state.story);drawPins();drawRail();drawTime();drawDrawer();}},solo?'Show every layer':'Show only '+layer.name.toLowerCase()),filtered&&button({onclick:()=>{layer.filters={};refilter(layer.id);}},'Clear filters')));
    for(const facet of layer.facets) body.append(facetBlock(layer,facet)||'');
    const list=layer.traffic?layer.shown.slice().sort(layer.sort):layer.id==='launches'?layer.shown:layer.shown.slice().sort((a,b)=>state.sort==='priority'?priority(b)-priority(a):b.time.localeCompare(a.time));
    listing(body,list,layer.traffic,!layer.traffic&&layer.id!=='launches',layer.items.length?'Nothing matches these filters.':layer.failed||'Loading.');
  }else if(state.panel==='now'){
    const list=eventLayers.flatMap(id=>layers[id].on?layers[id].shown:[]).sort((a,b)=>state.sort==='priority'?priority(b)-priority(a):b.time.localeCompare(a.time));
    const moving=['aircraft','cruises','ships','satellites'].reduce((n,id)=>n+(layers[id].on&&!(id==='aircraft'&&stalePlanes())?layers[id].shown.length:0),0);
    head=drawerHead('Right now',`${number.format(moving)} craft and ${number.format(list.length)} reports on the globe`,null);
    listing(body,list,false,true,state.refreshing?'Checking the sources.':'Nothing matches. Clear a filter or widen the time window.');
  }else if(state.panel==='stories'){
    head=drawerHead('Stories','How one event set off others, step by step, with evidence',null);
    for(const story of cases) body.append(button({class:'row','aria-current':String(state.story===story),onclick:()=>openStory(story)},node('strong',{},story.title),node('small',{},story.summary)));
    if(state.story) body.append(node('div',{class:'list-head'},node('span',{},'Steps')),...state.story.events.map((event,i)=>button({class:'row','data-id':event.id,colour:categories[event.category].color,onclick:()=>{stopStory();state.step=Math.max(state.step,i);drawReplay();select(event);}},node('strong',{},event.title),node('small',{},node('i'),when(event.time)+', '+event.place))));
  }else{
    head=drawerHead('Earth','What the planet itself shows',null);
    const option=(key,title,note,change)=>node('div',{class:'option'},node('strong',{},title),node('small',{},note),toggle(state.earth[key],title,null,on=>{state.earth[key]=on;change(on);}));
    body.append(option('night','Day and night','Sunlight where the sun really is, city lights where it is not',on=>globe.night(on)),
      option('today','Yesterday from orbit',earthNote||'Clouds and storms, photographed by the NOAA-20 satellite',showToday),
      option('aurora','Aurora',auroraNote||'NOAA forecast for the next hour',on=>showAurora(on)),
      option('borders','Borders','Country outlines from Natural Earth',on=>globe.borders(on)),
      option('links','News links','Arcs join places named in the same headline',()=>drawLinks()),
      option('labels','Place names','Names on the busiest places',()=>globe.draw()));
  }
  drawer.replaceChildren(head,body);
  if(!reset) body.scrollTop=old;
  if(focus) [...body.querySelectorAll('[data-facet]')].find(e=>e.dataset.facet===focus)?.focus({preventScroll:true});
  markRows();
}
function listing(body,list,moving,sortable,empty){
  const select=sortable&&node('select',{'aria-label':'Sort',onchange:e=>{state.sort=e.target.value;drawDrawer(true);}},...[['priority','Biggest first'],['recent','Newest first']].map(([value,label])=>node('option',{value,selected:state.sort===value},label)));
  body.append(node('div',{class:'list-head'},node('span',{},number.format(list.length)+(moving?' craft':list.length===1?' report':' reports')),select));
  if(!list.length) body.append(node('p',{class:'empty'},empty));
  body.append(...list.slice(0,state.limit).map(item=>moving?craftRow(item):eventRow(item)));
  if(list.length>state.limit) body.append(button({class:'text more',onclick:()=>{state.limit+=80;drawDrawer();}},'Show more'));
}

function drawChips(){
  const active=activeFilters();
  $('chips').replaceChildren(...active.map(({layer,facet,value})=>button({'aria-label':'Remove filter '+optionLabel(facet,value),onclick:()=>{layer.filters[facet.key].delete(value);refilter(layer.id);}},layer.name+': '+optionLabel(facet,value)+' ×')),
    ...(active.length>1?[button({class:'clear',onclick:()=>{for(const l of Object.values(layers)) l.filters={};refilter();}},'Clear all filters')]:[]));
}
function refilter(id){
  for(const layer of Object.values(layers)){
    if(id&&layer.id!==id) continue;
    if(layer.traffic) mask(layer.id);
    else layer.shown=layer.items.filter(item=>(layer.id==='launches'||within(item))&&passes(layer,item));
  }
  drawPins();drawRail();drawDrawer();drawChips();drawTime();
}

/* ---------- Time window ---------- */

const presets=[['Last hour',1/24],['24 hours',1],['3 days',3],['7 days',7]];
function drawTime(){
  const bars=84,span=7*86400000,now=Date.now(),buckets=Array.from({length:bars},()=>({}));
  for(const id of eventLayers) if(layers[id].on) for(const event of layers[id].items) if(passes(layers[id],event)){
    const at=Math.floor((Date.parse(event.time)-now+span)/span*bars);if(at>=0&&at<bars) buckets[at][id]=(buckets[at][id]||0)+1;
  }
  const most=Math.max(1,...buckets.map(b=>Object.values(b).reduce((a,c)=>a+c,0)));
  let shapes='';
  buckets.forEach((bucket,i)=>{let y=48;const inside=7-(i+1)/12<state.days[0]&&7-i/12>state.days[1];
    for(const id of eventLayers) if(bucket[id]){const h=Math.sqrt(bucket[id]/most)*44*(bucket[id]/Object.values(bucket).reduce((a,c)=>a+c,0))**.5;y-=h;shapes+=`<rect x="${i*10+1}" y="${y.toFixed(1)}" width="8" height="${h.toFixed(1)}" fill="${layerColours[id]}" opacity="${inside?.92:.2}"/>`;}
  });
  const x=d=>(7-d)/7*bars*10;
  shapes+=`<rect x="${x(state.days[0])}" y="0" width="${Math.max(3,x(state.days[1])-x(state.days[0]))}" height="48" fill="#f2c968" opacity=".07"/><rect x="${x(state.days[0])}" y="0" width="2.500" height="48" fill="#f2c968"/>`;
  if(state.days[1]>0) shapes+=`<rect x="${x(state.days[1])-2.500}" y="0" width="2.500" height="48" fill="#f2c968"/>`;
  $('timeline').setAttribute('viewBox',`0 0 ${bars*10} 48`);$('timeline').innerHTML=shapes;
  const match=state.days[1]===0&&presets.find(p=>p[1]===state.days[0]);
  $('timeLabel').textContent=match?(match[1]===7?'Everything from the past 7 days':'Reports from the '+(match[1]<1?'last hour':'past '+match[0])):`Reports from ${when(new Date(now-state.days[0]*86400000).toISOString())} to ${state.days[1]?when(new Date(now-state.days[1]*86400000).toISOString()):'now'}`;
  $('timePresets').replaceChildren(...presets.map(p=>button({'aria-pressed':String(match===p),onclick:()=>{state.days=[p[1],0];refilter();}},p[0])));
}
{
  const strip=$('timeline');let from=null;
  const day=e=>{const b=strip.getBoundingClientRect();return Math.max(0,Math.min(7,7*(1-(e.clientX-b.left)/b.width)));};
  strip.addEventListener('pointerdown',e=>{strip.setPointerCapture(e.pointerId);from=day(e);});
  strip.addEventListener('pointermove',e=>{if(from==null) return;const to=day(e);if(Math.abs(to-from)>.05){state.days=[Math.max(from,to),Math.min(from,to)<.09?0:Math.min(from,to)];drawTime();}});
  strip.addEventListener('pointerup',e=>{if(from==null) return;if(Math.abs(day(e)-from)<=.05) state.days=[Math.min(7,from+.25),Math.max(0,from-.25)];from=null;refilter();});
}

/* ---------- Search ---------- */

const box=$('search'),results=$('results');let found=[],cursorAt=0;
function searchAll(text){
  const term=text.trim().toLowerCase();if(term.length<2) return [];
  const list=[];
  for(const layer of Object.values(layers)){
    let n=0;const cap=layer.traffic?5:6;
    const hits=[];
    for(const item of layer.items){
      const title=String(item.title||item.name).toLowerCase(), extra=layer.traffic?[item.reg,item.type,item.hex,item.mmsi,item.norad,item.operator,item.famous,item.layer==='cruises'?cruiseLines[item.kind].name:''].join(' ').toLowerCase():[item.place,item.provider].join(' ').toLowerCase();
      const score=title===term?0:title.startsWith(term)?1:title.includes(' '+term)?2:title.includes(term)?3:extra.includes(term)?4:9;
      if(score<9) hits.push([score,item]);
    }
    hits.sort((a,b)=>a[0]-b[0]||(layer.traffic?layer.sort(a[1],b[1]):priority(b[1])-priority(a[1])));
    for(const [score,item] of hits){if(n++>=cap) break;list.push([score+(layer.traffic?0:.5),item]);}
  }
  const places=(globe.places||[]).length?[]:countryList.filter(c=>c.name.toLowerCase().includes(term)).slice(0,3).map(c=>[c.name.toLowerCase().startsWith(term)?.5:2.500,{country:c,name:c.name}]);
  return [...list,...places].sort((a,b)=>a[0]-b[0]).slice(0,22).map(p=>p[1]);
}
let countryList=[];
function drawResults(){
  found=searchAll(box.value);cursorAt=0;results.hidden=box.value.trim().length<2;
  results.replaceChildren(...(found.length?found.map((item,i)=>button({class:i?null:'at',colour:item.country?'#f2c968':itemColour(item),onclick:()=>choose(item)},node('i'),node('span',{},item.title||item.name),node('small',{},item.country?'Country':layers[item.layer].name))):[node('p',{},'No match for that yet. Try a flight number, a ship or satellite name, or a country.')]));
}
function choose(item){
  results.hidden=true;box.value='';box.blur();stopTour();
  if(item.country){const ring=item.country.rings.slice().sort((a,b)=>b.length-a.length)[0],lon=ring.reduce((s,p)=>s+p[0],0)/ring.length,lat=ring.reduce((s,p)=>s+p[1],0)/ring.length;globe.fly([lon,lat],{dist:2});here([lon,lat]);return;}
  if(!layers[item.layer].on) setLayer(layers[item.layer],true);
  if(!layers[item.layer].shown.includes(item)){layers[item.layer].filters={};if(!layers[item.layer].traffic) state.days=[7,0];refilter(item.layer);}
  select(item);
}
box.addEventListener('input',drawResults);box.addEventListener('focus',()=>{if(box.value) drawResults();});
box.addEventListener('keydown',e=>{
  if(e.key==='Escape'){results.hidden=true;box.blur();}
  if(e.key==='Enter'&&found[cursorAt]) choose(found[cursorAt]);
  const move={ArrowDown:1,ArrowUp:-1}[e.key];
  if(move&&found.length){e.preventDefault();results.children[cursorAt].classList.remove('at');cursorAt=(cursorAt+move+found.length)%found.length;results.children[cursorAt].classList.add('at');results.children[cursorAt].scrollIntoView({block:'nearest'});}
});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.find')) results.hidden=true;});
document.addEventListener('keydown',e=>{
  if($('info').open||e.target.matches('input,select')) return;
  if(e.key==='/'){e.preventDefault();box.focus();}
  if(e.key==='Escape'){stopTour();select(null);}
});

/* ---------- Tour ---------- */

function stopTour(){if(!state.tour) return;clearTimeout(state.tour);state.tour=0;$('tour').setAttribute('aria-pressed','false');$('tour').textContent='Tour';}
function startTour(){
  if(state.story) leaveStory();
  if(phone()){document.body.classList.add('shut');drawRail();}
  const usual=eventLayers.flatMap(id=>layers[id].on?layers[id].shown:[]).filter(e=>spots(e).length).sort((a,b)=>priority(b)-priority(a));
  const used=new Set(),stops=[];
  for(const event of usual){const key=spots(event)[0].label;if(used.has(key)||stops.length>=14) continue;used.add(key);stops.push(event);}
  const extra=[layers.satellites.items.find(s=>/^ISS/.test(s.name)),layers.ships.shown.filter(s=>s.speed>8).sort((a,b)=>(b.length||0)-(a.length||0))[0],layers.launches.items[0],layers.satellites.items.find(s=>/^(?:HST|CSS)/.test(s.name))].filter(Boolean);
  extra.forEach((item,i)=>stops.splice(Math.min(stops.length,i*3+2),0,item));
  if(!stops.length){say('Nothing to visit yet');return;}
  $('tour').setAttribute('aria-pressed','true');$('tour').textContent='Stop tour';
  let i=0;
  const next=()=>{const item=stops[i++%stops.length];select(item,{dist:item.layer in craft&&item.layer!=='satellites'?1.6:item.layer==='satellites'?undefined:2.35});if(item.layer==='satellites') setFollow(true);state.tour=setTimeout(next,9000);};
  state.tour=1;next();
}
$('tour').addEventListener('click',()=>state.tour?stopTour():startTour());
$('near').addEventListener('click',()=>{
  stopTour();say('Finding where you are');
  navigator.geolocation?.getCurrentPosition(p=>{const at=[p.coords.longitude,p.coords.latitude];globe.fly(at,{dist:1.9});here(at,true);},
    ()=>showInfo('Above me',node('p',{},'Your browser did not share a location. Allow it for this site and try again, or click any spot on the globe to see what is around it.')),{maximumAge:600000,timeout:12000});
});

/* ---------- Stories ---------- */

function openStory(story,step=story.events.length-1,event){
  stopTour();stopStory();state.story=story;state.step=step;globe.night(false);
  for(const id in craft) craft[id].setVisible(false);
  $('time').hidden=true;$('replay').hidden=false;$('chips').hidden=true;
  drawReplay();drawDrawer();select(event||story.events[0],{fly:false});globe.fly(story.view,{dist:3.4});
}
function leaveStory(){
  stopStory();state.story=null;globe.night(state.earth.night);$('time').hidden=false;$('replay').hidden=true;$('chips').hidden=false;
  for(const id in craft) craft[id].setVisible(layers[id].on);
  select(null);state.panel=state.panel==='stories'?'now':state.panel;drawRail();drawDrawer(true);
}
function drawReplay(){
  const events=state.story.events;$('step').max=events.length-1;$('step').value=state.step;
  $('stepLabel').textContent=when(events[state.step].time)+', '+events[state.step].title;$('step').setAttribute('aria-valuetext',$('stepLabel').textContent);
  $('play').textContent=state.playing?'Pause':'Play';
}
function stopStory(){clearInterval(state.playing);state.playing=0;$('play').textContent='Play';}
const goStep=step=>{state.step=step;drawReplay();select(state.story.events[step],{dist:2.8});};
$('step').addEventListener('input',e=>{stopStory();goStep(Number(e.target.value));});
$('play').addEventListener('click',()=>{
  if(state.playing){stopStory();return;}
  goStep(state.step>=state.story.events.length-1?0:state.step+1);
  state.playing=setInterval(()=>{if(state.step>=state.story.events.length-1){stopStory();return;}goStep(state.step+1);},4200);drawReplay();
});
$('leave').addEventListener('click',leaveStory);

/* ---------- Data ---------- */

function collect(){
  const seen=new Set(),groups=Object.fromEntries(eventLayers.map(id=>[id,[]]));
  const all=[...state.results.values()].flatMap(r=>r.events).sort((a,b)=>b.time.localeCompare(a.time));
  for(const event of all){
    const key=event.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    if(seen.has(key)) continue;seen.add(key);
    event.layer=layerFor(event);groups[event.layer].push(event);
  }
  const chosen=state.selected?.id;
  for(const id of eventLayers) layers[id].items=groups[id];
  if(chosen&&eventLayers.includes(state.selected.layer)){const same=layers[state.selected.layer].items.find(e=>e.id===chosen);if(same) state.selected=same;}
}
let queued=0;
function redraw(){clearTimeout(queued);queued=setTimeout(()=>{collect();for(const id of [...eventLayers,'launches']) layers[id].shown=layers[id].items.filter(i=>(id==='launches'||within(i))&&passes(layers[id],i));drawPins();drawRail();drawTime();if(!$('drawer').matches(':active')) drawDrawer();},180);}
function accept(provider,data,how){state.results.set(provider.id,data);state.status.set(provider.id,{state:how,at:data.at});redraw();}
async function refresh(force=false){
  if(state.refreshing) return;
  const now=Date.now(),due=providers.filter(p=>force||now-(state.attempts.get(p.id)||0)>=(p.interval||(p.format==='rss'?900000:300000)));
  if(!due.length) return;
  for(const provider of providers) if(!state.results.has(provider.id)){const cache=readCached(provider);if(cache) accept(provider,cache,'cached');}
  state.refreshing=true;
  const queue=due.slice();
  await Promise.all(Array.from({length:8},async()=>{while(queue.length){
    const provider=queue.shift();state.attempts.set(provider.id,now);
    const direct=fetchProvider(provider).then(data=>{accept(provider,data,'online');return true;},()=>false);
    if(!(state.status.get(provider.id)?.state==='online')) fetchSnapshot(provider).then(data=>{const held=state.results.get(provider.id);if(data&&(!held||held.at<data.at)) accept(provider,data,'snapshot');});
    if(!await direct&&!state.results.has(provider.id)) state.status.set(provider.id,{state:'unavailable'});
    if($('info').open&&$('infoTitle').textContent==='Sources') showSources();
  }}));
  state.refreshing=false;redraw();
}

const fleet=new Map();
function landShips(list){for(const ship of list){if(landCruise(ship)) continue;const old=fleet.get(ship.mmsi);if(!old||old.at<=ship.at) fleet.set(ship.mmsi,old?Object.assign(old,ship):ship);}}
function settleShips(){
  const layer=layers.ships,limit=Date.now()-2700000;
  for(const [mmsi,ship] of fleet) if(ship.at<limit&&ship!==state.selected) fleet.delete(mmsi);
  if(liners.size) settleCruises();
  layer.items=[...fleet.values()];layer.at=Date.now();layer.failed=null;plot('ships');later();
}
let laterTimer=0;
const later=()=>{clearTimeout(laterTimer);laterTimer=setTimeout(()=>{drawRail();if(['now','aircraft','cruises','ships','satellites'].includes(state.panel)) drawDrawer();},300);};
async function refreshShips(){
  try{let n=0;await loadShips(3,worldTiles(3),list=>{landShips(list);if(++n%16===0) settleShips();});settleShips();}
  catch{if(!fleet.size){layers.ships.failed='Ship positions are not answering right now. Trying again shortly.';later();}}
}
const liners=new Map();
function landCruise(ship){const cruise=cruiseFrom(ship);if(!cruise) return false;const old=liners.get(cruise.mmsi);if(!old||old.at<=cruise.at) liners.set(cruise.mmsi,old?Object.assign(old,Object.fromEntries(Object.entries(cruise).filter(([,v])=>v!=null))):cruise);return true;}
function settleCruises(){layers.cruises.items=[...liners.values()];layers.cruises.at=Date.now();layers.cruises.failed=null;plot('cruises');later();}
async function refreshCruises(){
  try{
    await loadCruises(async ids=>{
      const response=await fetch('https://ais.openwaters.io/v1/vessels?max_age=604800&mmsi='+ids.join(','),{signal:AbortSignal.timeout(15000)});
      if(!response.ok) throw Error('HTTP '+response.status);
      return (await response.json()).features||[];
    },features=>{for(const f of features) if(f.geometry) landCruise(shipFrom({...f.properties,age_s:f.properties.seen?(Date.now()-Date.parse(f.properties.seen))/1000:f.properties.age_s},f.geometry.coordinates));settleCruises();});
  }catch{if(!liners.size){layers.cruises.failed='Cruise ship positions are not answering right now. Trying again shortly.';later();}}
}
let lastClose='';
async function refreshShipsNearby(){
  if(!planet||!layers.ships.on||document.hidden||state.story) return;
  const v=planet.view;if(v.dist>2.1) return;
  const z=v.dist<1.35?7:v.dist<1.6?6:5, tiles=tilesAround(v.lon,v.lat,z,z===5?1:2).filter((t,i)=>i<25), key=z+':'+tiles[0];
  if(key===lastClose) return;lastClose=key;
  try{await loadShips(z,tiles,landShips);settleShips();}catch{}
}

const sky=new Map(),hubAt=new Map();
function landPlanes(rows){for(const row of rows){const plane=planeFrom(row);plane.operator=operatorOf(plane);plane.famous=famousKind(plane);const old=sky.get(plane.hex);if(!old||old.at<=plane.at) sky.set(plane.hex,old?Object.assign(old,plane):plane);}}
function settlePlanes(){
  const layer=layers.aircraft,newest=Math.max(0,...[...sky.values()].map(p=>p.at));
  for(const [hex,plane] of sky) if(plane.at<newest-1200000&&plane!==state.selected) sky.delete(hex);
  layer.items=[...sky.values()];layer.at=newest;layer.failed=layer.items.length?null:'No aircraft positions yet.';plot('aircraft');later();
}
const relaySky=aircraftRelay();
async function refreshAircraft(){
  try{
    const data=await loadAircraftSnapshot();
    if(Date.now()-data.at<12*3600000&&data.rows.length){landPlanes(data.rows);settlePlanes();return;}
  }catch{}
  if(!sky.size){layers.aircraft.failed='No aircraft feed is connected. Free aircraft data cannot be read straight from a browser, so this layer needs the Godview relay.';later();}
}
let asking=false,misses=0,whole=true;
async function pollSky(){
  if(!relaySky||misses>4||asking||document.hidden||!layers.aircraft.on) return;
  asking=true;
  try{
    if(whole){
      try{const data=await relaySky.all();landPlanes(data.rows);if(data.rows.length) settlePlanes();misses=0;skyWait=20000;return;}
      catch{whole=false;}
    }
    const now=Date.now(),index=airQueries.map((_,i)=>[(now-(hubAt.get(i)||0))/(i===0?60:i<15?200:i<80?600:2400),-i]).sort((a,b)=>b[0]-a[0]||b[1]-a[1])[0][1]*-1;
    hubAt.set(index,now);landPlanes(await relaySky.one(index));settlePlanes();misses=0;skyWait=5500;
  }catch{misses++;}finally{asking=false;}
}
let skyWait=1500;
const skyLoop=()=>setTimeout(()=>pollSky().finally(skyLoop),skyWait);

async function refreshSatellites(){
  const layer=layers.satellites;
  try{
    const data=await loadElements(),rows=parseElements(data.text),items=[];
    for(let i=0;i<rows.length;i++){
      try{const sat=satelliteFrom(rows[i]);if(sat) items.push(sat);}catch{}
      if(i%600===599) await new Promise(resolve=>setTimeout(resolve));
    }
    layer.items=items;layer.at=data.at;layer.failed=null;cursor=0;settled=false;plot('satellites');later();
    if(state.wanted) openWanted();
  }catch{if(!layer.items.length){layer.failed='Orbit data is not answering right now. Trying again shortly.';later();setTimeout(refreshSatellites,120000);}}
}
async function refreshLaunches(){
  try{const data=await loadLaunches();layers.launches.items=data.items.filter(l=>Date.parse(l.time)>Date.now()-86400000);layers.launches.at=data.at;layers.launches.failed=null;}
  catch{if(!layers.launches.items.length) layers.launches.failed='Launch schedule is not answering right now.';}
  redraw();
}
let auroraNote='',earthNote='';
async function showAurora(on){
  if(!on){globe.setAurora(null);return;}
  try{const data=await loadAurora();if(state.earth.aurora) globe.setAurora(data.grid);auroraNote='NOAA forecast for '+when(new Date(data.at).toISOString());}catch{auroraNote='The NOAA forecast is not answering right now';}
  if(state.panel==='earth') drawDrawer();
}
async function showToday(on){
  if(!on){await globe.setToday(null);return;}
  earthNote='Loading the picture';drawDrawer();
  const day=new Date(Date.now()-86400000).toISOString().slice(0,10);
  try{await globe.setToday(cloudImage(day));earthNote='Taken '+dayStamp.format(new Date(day))+' by the NOAA-20 satellite, via NASA';}
  catch{state.earth.today=false;earthNote='NASA did not send the picture. Try again later';}
  if(state.panel==='earth') drawDrawer();
}

/* ---------- Dialogs ---------- */

function showInfo(title,...content){$('infoTitle').textContent=title;$('infoBody').replaceChildren(...content);if(!$('info').open) $('info').showModal();}
function showSources(){
  const row=(name,url,about,good,text)=>node('div',{class:'source'},node('a',{href:url,target:'_blank',rel:'noopener noreferrer'},name),node('span',{class:good?'good':'bad'},text),node('p',{},about));
  const craftRowInfo=(id,name,url,about)=>{const l=layers[id],stale=id==='aircraft'&&Date.now()-l.at>FROZEN*2;return row(name,url,about,!l.failed&&l.items.length&&!stale,l.failed?'Not connected':!l.items.length?'Loading':stale?'Seen '+ago(l.at):'Live');};
  showInfo('Sources',node('p',{},'Everything here comes from public sources. Coverage differs: ship and aircraft receivers are mostly on land, so the open ocean looks emptier than it is.'),
    craftRowInfo('satellites','CelesTrak','https://celestrak.org/','Orbits of every active satellite. Positions are calculated in your browser.'),
    craftRowInfo('ships','Open Waters AIS','https://openwaters.io/ais/','Ship positions from coastal stations worldwide. Dense areas fill in as you zoom.'),
    craftRowInfo('aircraft','adsb.lol','https://adsb.lol/','Aircraft positions from volunteer receivers, under the Open Database License.'),
    craftRowInfo('cruises','Cruise fleets','https://openwaters.io/ais/','Named cruise ships tracked one by one through the same ship feed, up to a week back.'),
    craftRowInfo('launches','Launch Library 2','https://thespacedevs.com/llapi','Upcoming rocket launches.'),
    ...providers.map(p=>{const s=state.status.get(p.id);return row(p.name,p.docs,p.about,s&&s.state!=='unavailable',!s?'Checking':s.state==='unavailable'?'Not answering':'Checked '+ago(s.at));}),
    node('p',{},'Pictures: Planespotters.net and Wikipedia. Flight routes: adsbdb. Feed reader: rss2json. Earth imagery: NASA. Borders: Natural Earth.'),
    button({class:'text',onclick:()=>{refresh(true);}},'Check all sources again'));
}
$('sources').addEventListener('click',showSources);
$('infoClose').addEventListener('click',()=>$('info').close());
$('zoomIn').addEventListener('click',()=>globe.zoomBy(1.6));$('zoomOut').addEventListener('click',()=>globe.zoomBy(1/1.6));
$('home').addEventListener('click',()=>{stopTour();select(null);globe.fly([planet?.view.lon||0,18],{dist:restDistance()});});
const restDistance=()=>phone()?4.9:4.15;

/* ---------- Address, clock and start ---------- */

function syncHash(){
  const params=new URLSearchParams();
  if(state.story){params.set('case',state.story.id);if(state.selected?.id) params.set('event',state.selected.id);}
  else{params.set('view','live');if(state.selected?.layer in craft) params.set('item',state.selected.id);}
  try{history.replaceState(null,'','#'+params);}catch{}
}
function openWanted(){
  const id=state.wanted, item=[...layers.satellites.items,...layers.cruises.items,...layers.ships.items,...layers.aircraft.items].find(i=>i.id===id);
  if(item){state.wanted=null;select(item);}
}
const showClock=()=>{const now=new Date();$('clock').textContent=now.toISOString().slice(11,19)+' UTC';$('clock').dateTime=now.toISOString();};
showClock();setInterval(showClock,1000);

const start=new URLSearchParams(location.hash.slice(1));
state.wanted=start.get('item');
if(phone()) document.body.classList.add('shut');
drawRail();drawDrawer(true);drawTime();frameGlobe();
globe.fly([-new Date().getTimezoneOffset()/-4*-1,20],{dist:restDistance(),instant:true});
if(planet) planet.rest=!start.has('item')&&!start.has('case');
addEventListener('resize',frameGlobe);
(EMBED.countries?Promise.resolve(EMBED.countries):fetch(new URL('./assets/countries.json',import.meta.url)).then(r=>r.json())).then(list=>{countryList=list;globe.setCountries(list);}).catch(()=>{});
const story=cases.find(c=>c.id===start.get('case'));
if(story) {state.panel='stories';const at=story.events.findIndex(e=>e.id===start.get('event'));openStory(story,story.events.length-1,story.events[Math.max(0,at)]);drawRail();}

refresh();refreshSatellites();refreshShips().then(()=>{if(state.wanted) openWanted();});refreshAircraft().then(()=>{if(state.wanted) openWanted();});refreshLaunches();refreshCruises();skyLoop();showAurora(true);
const every=(ms,run)=>setInterval(()=>{if(!document.hidden) run();},ms);
every(30000,()=>refresh());every(120000,refreshShips);every(4000,refreshShipsNearby);every(600000,refreshAircraft);every(900000,refreshCruises);every(1800000,refreshLaunches);every(4*3600000,refreshSatellites);
every(900000,()=>{if(state.earth.aurora) showAurora(true);});every(60000,()=>refilter());
document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh();if(Date.now()-layers.ships.at>120000) refreshShips();}});
