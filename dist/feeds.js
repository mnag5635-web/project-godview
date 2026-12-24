import { classifyHeadline, headlineLocation, headlinePlaces, rssArticles, decodeText } from './news.js';
import { relay } from './config.js';

const query = new URLSearchParams({
  query: '(earthquake OR wildfire OR flooding OR sanctions OR ceasefire OR ransomware OR "data breach" OR "shipping disruption" OR "election results" OR cyberattack) sourcelang:english',
  mode:'ArtList', format:'json', maxrecords:'120', timespan:'7d', sort:'DateDesc'
});

export const providers = [
  { id:'usgs', name:'USGS', interval:60000, about:'Worldwide earthquakes of magnitude 4.5 and above, past 7 days.', docs:'https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php', url:'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson' },
  { id:'usgs-day', name:'USGS (small quakes)', interval:120000, about:'Worldwide earthquakes of magnitude 2.5 to 4.5, past day.', docs:'https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php', url:'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson' },
  { id:'nasa', name:'NASA EONET', about:'Open natural events with observations from the past 30 days.', docs:'https://eonet.gsfc.nasa.gov/docs/v3', url:'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30&limit=120' },
  { id:'cisa', name:'CISA KEV', interval:600000, about:'Known Exploited Vulnerabilities catalog additions. The date marks the catalog entry.', docs:'https://github.com/cisagov/kev-data', url:'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json' },
  { id:'nws', name:'US National Weather Service', about:'Active severe or extreme US weather alerts.', docs:'https://www.weather.gov/documentation/services-web-api', url:'https://api.weather.gov/alerts/active?severity=Extreme%2CSevere' },
  { id:'gdacs', name:'GDACS', format:'rss', about:'Global Disaster Alert and Coordination System releases for earthquakes, tropical cyclones, floods, volcanoes and wildfires.', docs:'https://www.gdacs.org/', url:'https://www.gdacs.org/xml/rss_7d.xml' },
  { id:'gdelt', name:'GDELT news index', about:'Selected English-language world news, past 7 days. Dates mark indexing. Points mark headline mentions.', docs:'https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/', url:'https://api.gdeltproject.org/api/v2/doc/doc?' + query },
  { id:'bbc-world', name:'BBC World', format:'rss', about:'BBC world headlines. Map points mark headline mentions.', docs:'https://www.bbc.com/news/world', url:'https://feeds.bbci.co.uk/news/world/rss.xml' },
  { id:'guardian-world', name:'The Guardian World', format:'rss', about:'Global reporting from The Guardian. Points mark headline mentions.', docs:'https://www.theguardian.com/world', url:'https://www.theguardian.com/world/rss' },
  { id:'guardian-business', name:'The Guardian Business', format:'rss', category:'economy', about:'Economy and business headlines. Points mark headline mentions.', docs:'https://www.theguardian.com/business', url:'https://www.theguardian.com/business/rss' },
  { id:'aljazeera', name:'Al Jazeera English', format:'rss', about:'International headlines, with coverage across the Middle East, Africa and Asia.', docs:'https://www.aljazeera.com/news/', url:'https://www.aljazeera.com/xml/rss/all.xml' },
  { id:'bc-cyber', name:'BleepingComputer', format:'rss', category:'cyber', about:'Cybersecurity and technology headlines with links to original reporting.', docs:'https://www.bleepingcomputer.com/', url:'https://www.bleepingcomputer.com/feed/' },
  { id:'nyt', name:'The New York Times', format:'rss', cors:true, about:'World headlines.', docs:'https://www.nytimes.com/section/world', url:'https://rss.nytimes.com/services/xml/rss/nyt/World.xml' },
  { id:'dw', name:'Deutsche Welle', format:'rss', cors:true, about:'World headlines from Germany’s international broadcaster.', docs:'https://www.dw.com/en/world/s-1429', url:'https://rss.dw.com/rdf/rss-en-world' },
  { id:'cnbc', name:'CNBC World', format:'rss', category:'economy', cors:true, about:'World business and markets.', docs:'https://www.cnbc.com/world/', url:'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362' },
  { id:'france24', name:'France 24', format:'rss', about:'International headlines.', docs:'https://www.france24.com/en/', url:'https://www.france24.com/en/rss' },
  { id:'npr', name:'NPR World', format:'rss', about:'World reporting from US public radio.', docs:'https://www.npr.org/sections/world/', url:'https://feeds.npr.org/1004/rss.xml' },
  { id:'un', name:'UN News', format:'rss', category:'geopolitics', about:'Reports from the United Nations.', docs:'https://news.un.org/en/', url:'https://news.un.org/feed/subscribe/en/news/all/rss.xml' },
  { id:'sky', name:'Sky News World', format:'rss', about:'World headlines.', docs:'https://news.sky.com/world', url:'https://feeds.skynews.com/feeds/rss/world.xml' },
  { id:'euronews', name:'Euronews', format:'rss', about:'European and world headlines.', docs:'https://www.euronews.com/', url:'https://www.euronews.com/rss?level=theme&name=news' },
  { id:'cbc', name:'CBC World', format:'rss', about:'World headlines from Canada.', docs:'https://www.cbc.ca/news/world', url:'https://www.cbc.ca/webfeed/rss/rss-world' },
  { id:'hindu', name:'The Hindu', format:'rss', about:'International headlines from India.', docs:'https://www.thehindu.com/news/international/', url:'https://www.thehindu.com/news/international/feeder/default.rss' },
  { id:'toi', name:'The Times of India', format:'rss', about:'World headlines from India.', docs:'https://timesofindia.indiatimes.com/world', url:'https://timesofindia.indiatimes.com/rssfeeds/296589292.cms' },
  { id:'scmp', name:'South China Morning Post', format:'rss', about:'Headlines from Hong Kong.', docs:'https://www.scmp.com/', url:'https://www.scmp.com/rss/91/feed' },
  { id:'cna', name:'CNA', format:'rss', about:'World headlines from Singapore.', docs:'https://www.channelnewsasia.com/world', url:'https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6311' },
  { id:'japantimes', name:'The Japan Times', format:'rss', about:'Headlines from Japan.', docs:'https://www.japantimes.co.jp/', url:'https://www.japantimes.co.jp/feed/' },
  { id:'abc-au', name:'ABC News Australia', format:'rss', about:'Headlines from Australia.', docs:'https://www.abc.net.au/news/', url:'https://www.abc.net.au/news/feed/51120/rss.xml' },
  { id:'arabnews', name:'Arab News', format:'rss', about:'Headlines from Saudi Arabia.', docs:'https://www.arabnews.com/', url:'https://www.arabnews.com/rss.xml' },
  { id:'africanews', name:'Africanews', format:'rss', about:'Headlines from across Africa.', docs:'https://www.africanews.com/', url:'https://www.africanews.com/feed/rss' },
  { id:'mercopress', name:'MercoPress', format:'rss', about:'Headlines from South America and the South Atlantic.', docs:'https://en.mercopress.com/', url:'https://en.mercopress.com/rss/' },
  { id:'defnews', name:'Defense News', format:'rss', category:'geopolitics', about:'Global defense reporting.', docs:'https://www.defensenews.com/', url:'https://www.defensenews.com/arc/outboundfeeds/rss/category/global/?outputType=xml' },
  { id:'hackernews', name:'The Hacker News', format:'rss', category:'cyber', about:'Cybersecurity reporting.', docs:'https://thehackernews.com/', url:'https://feeds.feedburner.com/TheHackersNews' },
  { id:'gcaptain', name:'gCaptain', format:'rss', category:'transport', about:'Shipping and maritime reporting.', docs:'https://gcaptain.com/', url:'https://gcaptain.com/feed/' },
  { id:'simpleflying', name:'Simple Flying', format:'rss', category:'transport', about:'Aviation reporting.', docs:'https://simpleflying.com/', url:'https://simpleflying.com/feed/' },
  { id:'spacenews', name:'SpaceNews', format:'rss', category:'news', about:'Space industry reporting.', docs:'https://spacenews.com/', url:'https://spacenews.com/feed/' }
];

const locations = [
  ['New York',-74,40.71],['Los Angeles',-118.24,34.05],['San Francisco',-122.42,37.77],['Chicago',-87.63,41.88],['Toronto',-79.38,43.65],['Ottawa',-75.69,45.42],['Mexico City',-99.13,19.43],['Buenos Aires',-58.38,-34.6],['Sao Paulo',-46.63,-23.55],['Lima',-77.04,-12.05],['Caracas',-66.9,10.48],['Havana',-82.37,23.11],['Bogotá',-74.07,4.71],['London',-.13,51.5],['Paris',2.35,48.86],['Berlin',13.4,52.52],['Brussels',4.35,50.85],['Rome',12.5,41.9],['Madrid',-3.7,40.42],['Warsaw',21,52.23],['Kyiv',30.52,50.45],['Moscow',37.62,55.76],['Istanbul',28.98,41.01],['Cairo',31.24,30.04],['Nairobi',36.82,-1.29],['Johannesburg',28.04,-26.2],['Khartoum',32.56,15.5],['Addis Ababa',38.76,9.03],['Lagos',3.38,6.52],['Dubai',55.27,25.2],['Doha',51.53,25.29],['Tehran',51.39,35.69],['Baghdad',44.37,33.32],['Damascus',36.28,33.51],['Beirut',35.5,33.89],['Tel Aviv',34.78,32.08],['Gaza',34.47,31.51],['Riyadh',46.68,24.69],['Kabul',69.17,34.52],['Islamabad',73.05,33.72],['Karachi',67,24.86],['Dhaka',90.41,23.81],['New Delhi',77.21,28.61],['Mumbai',72.88,19.08],['Bengaluru',77.59,12.97],['Hyderabad',78.49,17.39],['Colombo',79.86,6.93],['Chennai',80.27,13.08],['Kathmandu',85.32,27.72],['Beijing',116.41,39.9],['Shanghai',121.47,31.23],['Hong Kong',114.17,22.32],['Taipei',121.56,25.04],['Seoul',126.98,37.57],['Tokyo',139.69,35.68],['Manila',120.98,14.6],['Bangkok',100.5,13.76],['Singapore',103.82,1.35],['Jakarta',106.84,-6.21],['Hanoi',105.83,21.03],['Sydney',151.21,-33.87],['Melbourne',144.96,-37.81],['Auckland',174.76,-36.85],['Honolulu',-157.86,21.31],['Washington',-77.04,38.9],['Miami',-80.19,25.76],['Houston',-95.37,29.76],['Dallas',-96.8,32.78],['Seattle',-122.33,47.6],['Boston',-71.06,42.36],['Vancouver',-123.12,49.28],['Montreal',-73.57,45.5],['Rio de Janeiro',-43.2,-22.9],['Santiago',-70.65,-33.45],['Lisbon',-9.14,38.72],['Dublin',-6.26,53.35],['Vienna',16.37,48.21],['Budapest',19.04,47.5],['Athens',23.73,37.98],['Stockholm',18.07,59.33],['Oslo',10.75,59.91],['Copenhagen',12.57,55.68],['Helsinki',24.94,60.17],['Geneva',6.14,46.2],['Kharkiv',36.23,49.99],['Odesa',30.72,46.48],['Crimea',34.1,45.3],['West Bank',35.25,31.95],['Jerusalem',35.21,31.77],['Rafah',34.25,31.29],['Red Sea',38.5,20],['Strait of Hormuz',56.3,26.6],['Aden',45.03,12.78],['Kinshasa',15.27,-4.44],['Goma',29.23,-1.68],['Darfur',24.9,13.5],['El Fasher',25.35,13.63],['Port Sudan',37.22,19.62],['Kashmir',75.3,34],['Kolkata',88.36,22.57],['Lahore',74.35,31.55],['Yangon',96.16,16.84],['Kuala Lumpur',101.69,3.14],['Bali',115.1,-8.4],['Shenzhen',114.06,22.54],['Pyongyang',125.75,39.03],['Osaka',135.5,34.69],['Perth',115.86,-31.95],['Brisbane',153.03,-27.47],['Queensland',145,-21],['Panama Canal',-79.7,9.1],['South China Sea',114,13],['Greenland',-42,70]
].map(([label,lon,lat])=>({label,coords:[lon,lat],match:new RegExp('(?<![\\p{L}])'+label.replace('Bogotá','Bogot[aá]').replace('Sao','S[aã]o').replace('Kyiv','(?:Kyiv|Kiev)').replace('New Delhi','(?:New )?Delhi').replace('Gaza','Gazan?')+'(?![\\p{L}])','iu')}));

export function safeUrl(value) {
  try {
    const url=new URL(value);
    return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:null;
  } catch { return null; }
}

export function coordinates(point) {
  if(!Array.isArray(point)||!Number.isFinite(point[0])||!Number.isFinite(point[1])) return null;
  const [lon,lat]=point;
  return Math.abs(lon)<=180&&Math.abs(lat)<=90?[lon,lat]:null;
}

function areaPoint(geometry) {
  const polygon=geometry?.type==='Polygon'?geometry.coordinates:geometry?.type==='MultiPolygon'?geometry.coordinates?.[0]:null;
  const ring=polygon?.[0]?.map(coordinates).filter(Boolean)||[];
  if(ring.length<3) return null;
  const radians=ring.map(p=>p[0]*Math.PI/180);
  const sum=fn=>radians.reduce((n,a)=>n+fn(a),0);
  return [Math.atan2(sum(Math.sin),sum(Math.cos))*180/Math.PI,ring.reduce((n,p)=>n+p[1],0)/ring.length];
}

const array=data=>{if(!Array.isArray(data)) throw Error('Unexpected feed format');return data;};
const clean=(value,limit=220)=>typeof value==='string'?value.trim().replace(/\s+/g,' ').slice(0,limit):'';

const states=Object.fromEntries('AL -86.8 32.8,AK -152 64,AZ -111.7 34.3,AR -92.4 34.8,CA -119.5 37.2,CO -105.5 39,CT -72.7 41.6,DE -75.5 39,FL -81.7 28.1,GA -83.4 32.6,HI -157 20.6,ID -114.6 44.4,IL -89.2 40,IN -86.3 39.9,IA -93.5 42,KS -98.4 38.5,KY -85.3 37.5,LA -92 31,ME -69.2 45.4,MD -76.8 39,MA -71.8 42.3,MI -84.7 43.3,MN -94.3 46.3,MS -89.7 32.7,MO -92.5 38.4,MT -109.6 47,NE -99.8 41.5,NV -116.6 39.3,NH -71.6 43.7,NJ -74.7 40.2,NM -106.1 34.4,NY -75.5 42.9,NC -79.4 35.5,ND -100.5 47.5,OH -82.8 40.3,OK -97.5 35.6,OR -120.6 43.9,PA -77.8 40.9,RI -71.6 41.7,SC -80.9 33.9,SD -100.2 44.4,TN -86.4 35.8,TX -99.3 31.5,UT -111.7 39.3,VT -72.7 44.1,VA -78.8 37.5,WA -120.4 47.4,WV -80.6 38.6,WI -89.7 44.6,WY -107.6 43,PR -66.5 18.2,GU 144.8 13.4'.split(',').map(row=>{const [code,lon,lat]=row.split(' ');return [code,[Number(lon),Number(lat)]];}));

const adapters={
  usgs:raw=>array(raw.features).filter(f=>f.properties?.type==='earthquake').map(f=>{
    const p=f.properties, depth=f.geometry?.coordinates?.[2];
    return {id:f.id,title:p.title,time:p.time,place:p.place,coords:coordinates(f.geometry?.coordinates),short:'M'+p.mag+' earthquake',category:'nature',kind:'Earthquake observation',description:'USGS catalogued this earthquake. Automatic locations and magnitudes may be revised.',metric:'Magnitude '+p.mag+(Number.isFinite(depth)?' · Depth '+Math.round(depth)+' km':''),url:p.url};
  }),
  'usgs-day':raw=>adapters.usgs({features:array(raw.features).filter(f=>f.properties?.mag<4.5)}),
  nasa:raw=>array(raw.events).map(e=>{
    const observation=(e.geometry||[]).filter(g=>Number.isFinite(Date.parse(g.date))).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))[0];
    const point=observation?.type==='Point'?coordinates(observation.coordinates):areaPoint(observation);
    const category=/storm|snow|ice|temp|dust/i.test(e.categories?.[0]?.id||'')?'weather':'nature';
    return {id:e.id,title:e.title,time:observation?.date,place:point?'Reported observation area':'Location unavailable',coords:point,short:e.categories?.[0]?.title,category,kind:'NASA event record',description:e.description||'NASA EONET lists this as an open natural event. The time refers to its most recent recorded observation.',url:e.sources?.find(s=>safeUrl(s.url))?.url||e.link};
  }),
  cisa:raw=>array(raw.vulnerabilities).map(v=>({
    id:v.cveID,title:v.vulnerabilityName||v.cveID,time:v.dateAdded,place:'Location unspecified',coords:null,short:v.cveID,category:'cyber',kind:'Cyber advisory',description:'CISA added this entry to its Known Exploited Vulnerabilities catalog. The date refers to the catalog addition. Incident timing and location are unspecified.',metric:[v.vendorProject,v.product,v.cveID].filter(Boolean).join(' · '),url:'https://www.cisa.gov/known-exploited-vulnerabilities-catalog?search_api_fulltext='+encodeURIComponent(v.cveID||'')
  })),
  nws:raw=>array(raw.features).map(f=>{
    const p=f.properties||{}, shape=areaPoint(f.geometry), point=shape||states[String(p.geocode?.UGC?.[0]||'').slice(0,2)]||null;
    return {id:p.id||f.id,title:p.headline||p.event,time:p.sent,place:p.areaDesc,coords:point,short:p.event,category:'weather',kind:'Active US weather alert',description:shape?'An active National Weather Service alert. The marker approximates the supplied alert area.':point?'An active National Weather Service alert. It came without a map shape, so the marker sits at the middle of the state.':'An active National Weather Service alert. This record supplies no polygon.',metric:p.severity,url:p['@id']||f.id};
  }),
  gdacs:raw=>array(raw.features).map(f=>{
    const p=f.properties||{};
    const point=f.geometry?.type==='Point'?coordinates(f.geometry.coordinates):areaPoint(f.geometry);
    const severity=String(p.alertlevel||'').toLowerCase();
    const weather=['TC','FL','DR'].includes(p.eventtype);
    const title=p.name||p.description||p.htmldescription;
    const id=p.eventid==null?f.id:p.eventtype+':'+p.eventid;
    const url=safeUrl(p.url?.report)||'https://www.gdacs.org/report.aspx?eventtype='+encodeURIComponent(p.eventtype||'')+'&eventid='+encodeURIComponent(p.eventid||'');
    return {id,title,time:p.todate||p.fromdate,place:p.country||'Reported alert area',coords:point,short:p.country||p.eventtype,category:weather?'weather':'nature',kind:'GDACS disaster alert',description:'GDACS lists this alert for the reported area. The displayed time refers to the source’s event-period end, or its start if the end is unavailable.',metric:p.alertlevel?String(p.alertlevel)+' alert':null,severity,url};
  }),
  gdelt:raw=>array(raw.articles||((Object.keys(raw).length===0)?[]:null)).map(a=>{
    const date=String(a.seendate).match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
    return newsEvent(a,{name:'GDELT news index'},date?date.slice(1,4).join('-')+'T'+date.slice(4).join(':')+'Z':null,'Indexed news report');
  })
};

function newsEvent(article,provider,time,kind){
  const title=String(article.title||'');
  const point=headlineLocation(title,locations);
  const category=classifyHeadline(title,provider.category||'news');
  const mentions=point?[]:headlinePlaces(title,locations);
  return {id:article.url,title,time,place:point?point.label+' · headline mention':mentions.length?mentions.map(m=>m.label).join(', ')+' · named together':'Location unspecified',
    coords:point?.coords||null,mentions,short:point?.label,headline:true,image:safeUrl(article.image||article.socialimage),category,kind:category==='cyber'?'Reported cyber news':kind,
    description:point?'The marker represents a place named in the headline. Open the original report for context.':mentions.length?'The headline names several places. Each one is marked, joined by an arc.':'Open the original report for context.',
    url:article.url,sourceLabel:article.domain||provider.name};
}

function gdacsAlert(article){
  const [lat,lon]=String(article.geo||'').trim().split(/\s+/).filter(Boolean).map(Number);
  const severity=article.alertLevel?.toLowerCase();
  const category=['TC','FL','DR'].includes(article.eventType)?'weather':'nature';
  return {id:article.url,title:article.title,time:article.published,place:article.country||'Reported alert area',
    coords:coordinates([lon,lat]),short:article.country,category,kind:'GDACS disaster alert',
    description:'The Global Disaster Alert and Coordination System published this alert. Open the original report for event details.',
    metric:article.alertLevel?article.alertLevel+' alert':null,severity,url:article.url};
}

export function normalize(provider,raw) {
  const seen=new Set();
  const items=provider.id==='gdacs'&&Array.isArray(raw.articles)
    ? raw.articles.map(gdacsAlert)
    : provider.format==='rss'&&provider.id!=='gdacs'
      ? array(raw.articles).map(a=>newsEvent(a,provider,a.published,'Published headline'))
      : adapters[provider.id](raw);
  return items.flatMap(item=>{
    const parsed=typeof item.time==='number'?item.time:item.time?Date.parse(item.time):NaN;
    const title=clean(item.title), url=safeUrl(item.url);
    const id=provider.id+':'+item.id;
    const key=title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ');
    if(!item.id || !title || !Number.isFinite(parsed) || seen.has(id) || (provider.id==='gdelt' && seen.has(key))) return [];
    seen.add(id);seen.add(key);
    return [{...item,id,provider:provider.id,title,time:new Date(parsed).toISOString(),short:clean(item.short,48),description:clean(item.description,700),place:clean(item.place)||'Location unspecified',metric:clean(item.metric),sources:[{label:clean(item.sourceLabel)||provider.name,url:url||provider.docs}]}];
  }).sort((a,b)=>b.time.localeCompare(a.time)).slice(0,175);
}

const key=id=>'godview-feed-v3-'+id;
export function readCached(provider) {
  try {
    const cache=JSON.parse(localStorage.getItem(key(provider.id)));
    if(Array.isArray(cache?.events)&&Number.isFinite(cache.at)&&Date.now()-cache.at<7*86400000) return cache;
  } catch {}
  return null;
}

const relayBase=()=>relay?relay.replace(/\/$/,'')+'/':'';

// Publishers rarely allow browser access to RSS, so rss2json reads the public feed for us.
function rss2json(raw){
  if(raw.status!=='ok') throw Error('Reader unavailable');
  return {articles:array(raw.items).map(item=>({
    title:decodeText(item.title),url:item.link,published:String(item.pubDate).replace(' ','T')+'Z',
    image:[item.thumbnail,item.enclosure?.link,item.enclosure?.thumbnail].find(url=>/^https:\/\/\S+/.test(url||'')&&!/\.(?:mp3|mp4|m4a)/i.test(url))||null
  }))};
}

async function loadRaw(provider,signal){
  if(/^https?:$/.test(location.protocol)&&(relay||!location.hostname?.endsWith('.github.io'))){
    try {
      const response=await fetch(relayBase()+'api/feeds/'+provider.id,{signal,cache:'no-cache'});
      if(response.ok&&response.headers.get('content-type')?.includes('json')) return await response.json();
    } catch {}
  }
  if(provider.format==='rss'&&!provider.cors){
    const response=await fetch('https://api.rss2json.com/v1/api.json?rss_url='+encodeURIComponent(provider.url),{signal});
    if(!response.ok) throw Error('HTTP '+response.status);
    return rss2json(await response.json());
  }
  const response=await fetch(provider.url,{signal});
  if(!response.ok) throw Error('HTTP '+response.status);
  return provider.format==='rss'?rssArticles(await response.text()):response.json();
}

export async function fetchProvider(provider) {
  const raw=await loadRaw(provider,AbortSignal.timeout(15000));
  const cache={at:Date.now(),events:normalize(provider,raw)};
  try{localStorage.setItem(key(provider.id),JSON.stringify({...cache,events:cache.events.slice(0,60)}));}catch{}
  return cache;
}

export async function fetchSnapshot(provider){
  if(!/^https?:$/.test(location.protocol)) return null;
  try {
    const response=await fetch('snapshots/'+provider.id+'.json',{signal:AbortSignal.timeout(4500)});
    if(!response.ok||!response.headers.get('content-type')?.includes('json')) return null;
    const snapshot=await response.json();
    if(Number.isFinite(snapshot?.at)&&Array.isArray(snapshot.events)&&Date.now()-snapshot.at<7*86400000) return snapshot;
  } catch {}
  return null;
}
