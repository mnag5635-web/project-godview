import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {cases,categories} from '../dist/cases.js';
import {coordinates,normalize,providers,safeUrl} from '../dist/feeds.js';

const feed=id=>providers.find(p=>p.id===id);
function event(title,url='https://press.example/report'){
  return {title,url,domain:'press.example',seendate:'20261212T213000Z'};
}

test('case edges have valid event endpoints and a source',()=>{
  const allIds=new Set();
  for(const story of cases){
    let latest=0;
    const ids=new Set(story.events.map(e=>e.id));
    for(const value of story.events){
      assert.ok(!allIds.has(value.id));allIds.add(value.id);
      assert.ok(Date.parse(value.time)>=latest);latest=Date.parse(value.time);
      assert.ok(value.category in categories);
      assert.deepEqual(coordinates(value.coords),value.coords);
      for(const source of value.sources) assert.ok(safeUrl(source.url));
    }
    for(const edge of story.edges){
      assert.ok(ids.has(edge.from)&&ids.has(edge.to)&&edge.from!==edge.to);
      assert.ok(edge.note&&safeUrl(edge.source.url));
    }
  }
});

test('world geometry is valid and available offline',async()=>{
  const data=JSON.parse(await readFile(new URL('../dist/assets/countries.json',import.meta.url),'utf8'));
  assert.ok(data.length>150);
  assert.ok(data.every(country=>country.name&&country.rings.length));
  assert.ok(data.flatMap(country=>country.rings.flat()).every(coordinates));
});

test('USGS events retain source and epicenter but other event types are excluded',()=>{
  const p={type:'earthquake',title:'M 5.1 – ocean',time:1765920000000,url:'https://earthquake.usgs.gov/a',mag:5.1};
  const feature={id:'abc',properties:p,geometry:{coordinates:[176,-22,14]}};
  const events=normalize(feed('usgs'),{features:[feature,{...feature,id:'q',properties:{...p,type:'quarry blast'}}]});
  assert.equal(events.length,1);
  assert.deepEqual(events[0].coords,[176,-22]);
  assert.match(events[0].metric,/Depth 14 km/);
});

test('NASA uses latest observation, not API array order',()=>{
  const [item]=normalize(feed('nasa'),{events:[{id:1,title:'Tropical Storm',categories:[{id:'severeStorms'}],geometry:[
    {type:'Point',date:'2026-12-12',coordinates:[40,20]},{type:'Point',date:'2026-12-10',coordinates:[40,10]}
  ]}]});
  assert.equal(item.category,'weather');
  assert.deepEqual(item.coords,[40,20]);
});

test('CISA entries remain unlocated and clearly labeled as advisories',()=>{
  const [item]=normalize(feed('cisa'),{vulnerabilities:[{cveID:'CVE-2099-1111',dateAdded:'2026-12-11'}]});
  assert.equal(item.coords,null);
  assert.equal(item.kind,'Cyber advisory');
});

test('GDELT headline timestamps and approximate points stay distinct from incident data',()=>{
  const rows=normalize(feed('gdelt'),{articles:[
    event('Cyberattack reported in Tokyo'),
    event('Cyberattack reported in Tokyo','https://press.example/duplicate'),
    event('London and Paris discuss sanctions','https://press.example/two'),
    {...event('Bad timestamp','https://press.example/bad'),seendate:'invalid'}
  ]});
  assert.equal(rows.length,2);
  assert.equal(rows[0].category,'cyber');
  assert.equal(rows[0].time,'2026-12-12T21:30:00.000Z');
  assert.equal(rows[0].place,'Tokyo · headline mention');
  assert.equal(rows[1].coords,null);
});

test('NWS alerts tolerate missing geometry and antimeridian polygons',()=>{
  const properties={sent:'2026-12-11',headline:'Severe weather',id:'alert'};
  const [area,unknown]=normalize(feed('nws'),{features:[
    {id:'area',properties,geometry:{type:'Polygon',coordinates:[[[179,20],[-179,20],[-179,21],[179,21],[179,20]]]}},
    {id:'unknown',properties:{...properties,id:'unknown'},geometry:null}
  ]});
  assert.ok(Math.abs(area.coords[0])>175);
  assert.equal(unknown.coords,null);
});

test('malformed feed payloads fail closed and links accept web URLs only',()=>{
  assert.throws(()=>normalize(feed('usgs'),{meta:'unknown format'}),/Unexpected feed format/);
  assert.equal(safeUrl('javascript:alert(1)'),null);
  assert.equal(safeUrl('https://user:pass@news.example/'),null);
  assert.equal(coordinates([Infinity,0]),null);
});

test('upstream requests distinguish live data from unreachable providers',async()=>{
  const {fetchProvider,readCached}=await import('../dist/feeds.js');
  const previous={fetch:globalThis.fetch,location:globalThis.location,storage:globalThis.localStorage};
  const storage=new Map();
  try{
    globalThis.location=new URL('https://godview.example/');
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
      getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)
    }});
    let count=0;
    globalThis.fetch=async()=>{
      if(count++===0)return new Response('<html>Site</html>',{headers:{'Content-Type':'text/html'}});
      return Response.json({features:[]});
    };
    const cached=await fetchProvider(feed('usgs'));
    assert.equal(count,2);
    assert.deepEqual(cached.events,[]);
    assert.deepEqual(readCached(feed('usgs')),cached);
    globalThis.fetch=async()=>new Response('{}',{status:503});
    await assert.rejects(fetchProvider(feed('usgs')),/503/);
    assert.deepEqual(readCached(feed('usgs')),cached);
  }finally{
    globalThis.fetch=previous.fetch;
    if(previous.location)globalThis.location=previous.location;else delete globalThis.location;
    if(previous.storage)Object.defineProperty(globalThis,'localStorage',{configurable:true,value:previous.storage});else delete globalThis.localStorage;
  }
});
