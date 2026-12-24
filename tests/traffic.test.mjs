import test from 'node:test';
import assert from 'node:assert/strict';
import {airHubs,compactAircraft,launchFrom,parseElements,planeFrom,planeKind,satelliteFrom,satellitePosition,ecefToGeo,satKind,shipFrom,shipKind,tilesAround,worldTiles} from '../dist/traffic.js';
import {arcBetween,distanceKm,place,sunPoint,unplace} from '../dist/planet.js';
import {photoPage} from '../dist/photos.js';
import {rssArticles} from '../dist/news.js';
import {normalize,providers} from '../dist/feeds.js';
import {hubIndex} from '../hosting/aircraft.mjs';
import worker from '../hosting/worker.mjs';

const head='OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT';
const row=(name,motion,inclination,ecc='.0005')=>[name,'1998-067A','2026-12-23T12:00:00.000000',motion,ecc,inclination,100,50,30,0,'U',25544,999,1000,'.0001','.00001',0].join();

test('orbit elements give believable altitudes and orbit classes',()=>{
  const [iss,geo]=parseElements([head,row('ISS (ZARYA)',15.5,51.64),row('INTELSAT 39',1.0027,.03)].join('\n')).map(satelliteFrom);
  const now=new Date('2026-12-23T15:00:00Z');
  const low=ecefToGeo(satellitePosition(iss,now)),high=ecefToGeo(satellitePosition(geo,now));
  assert.ok(low.alt>380&&low.alt<450&&Math.abs(low.lat)<=52);
  assert.ok(Math.abs(high.alt-35786)<150);
  assert.deepEqual([iss.orbit,iss.kind,iss.year,geo.orbit,geo.kind],['leo','station','1998','geo','comms']);
  assert.throws(()=>parseElements('GP data has not updated'),/Unexpected orbit format/);
  assert.equal(satKind('STARLINK-1007'),'starlink');
});

test('ship types, unavailable speeds and headings are handled',()=>{
  assert.deepEqual([30,52,60,70,89,undefined].map(shipKind),['fishing','service','passenger','cargo','tanker','other']);
  const ship=shipFrom({mmsi:1,type:70,sog:102.3,cog:360,hdg:511,heading:511,flag:'PA'},[10,20]);
  assert.deepEqual([ship.speed,ship.heading,ship.track,ship.flag],[0,0,0,'PA']);
});

test('tiles cover the world and wrap at the date line',()=>{
  assert.equal(new Set(worldTiles(3).map(String)).size,64);
  assert.ok(tilesAround(179.9,0,3).some(([x])=>x===0));
  assert.ok(tilesAround(0,89,3).every(([,y])=>y>=0&&y<8));
});

test('aircraft rows survive the compact format and skip parked aircraft',()=>{
  const rows=compactAircraft({now:1.8e12,ac:[
    {hex:'~abc',flight:'FDX12 ',t:'B77L',lat:1,lon:2,alt_baro:35000,gs:480,track:90,seen_pos:5},
    {hex:'def',lat:1,lon:2,alt_baro:'ground'},{hex:'fff',flight:'RCH1',dbFlags:1,lat:0,lon:0,alt_baro:100}
  ]});
  assert.equal(rows.length,2);
  const plane=planeFrom(rows[0]);
  assert.deepEqual([plane.hex,plane.name,plane.kind,plane.at],['abc','FDX12','cargo',1.8e12-5000]);
  assert.equal(planeFrom(rows[1]).kind,'military');
  assert.equal(planeKind({t:'EC35'}),'heli');assert.equal(planeKind({t:'B738',category:'A3'}),'airliner');assert.equal(planeKind({t:'C172'}),'light');
  assert.ok(airHubs.every(([lat,lon])=>Math.abs(lat)<90&&Math.abs(lon)<=180));
});

test('launches need an id and a date, and link to a public page',()=>{
  assert.equal(launchFrom({id:'x',net:'soon'}),null);
  const launch=launchFrom({id:'x',slug:'falcon-9',name:'Falcon 9',net:'2026-12-26T19:18:00Z',net_precision:{name:'Month'},pad:{longitude:-120.6,latitude:34.6}});
  assert.equal(launch.precise,false);assert.deepEqual(launch.coords,[-120.6,34.6]);assert.match(launch.url,/falcon-9$/);
});

test('globe geometry round-trips and the sun follows the season',()=>{
  const [lon,lat]=unplace(place(-96.6,33.2));
  assert.ok(Math.abs(lon+96.6)<1e-6&&Math.abs(lat-33.2)<1e-6);
  assert.ok(Math.abs(distanceKm([0,0],[90,0])-10007)<5);
  assert.equal(arcBetween([1,1],[1,1]).length,0);
  assert.ok(sunPoint(new Date('2026-12-21T12:00:00Z'))[1]<-23.3);
  assert.ok(Math.abs(sunPoint(new Date('2026-12-21T12:00:00Z'))[0])<3);
  assert.ok(sunPoint(new Date('2026-06-21T18:00:00Z'))[1]>23.3);
});

test('photos fall back from exact type to a general one',()=>{
  assert.equal(photoPage({layer:'aircraft',type:'A388',kind:'airliner'}),'Airbus A380');
  assert.equal(photoPage({layer:'aircraft',type:'ZZZZ',kind:'heli'}),'Helicopter');
  assert.equal(photoPage({layer:'satellites',name:'STARLINK-5',kind:'starlink'}),'Starlink');
  assert.equal(photoPage({layer:'ships',kind:'tanker'}),'Oil tanker');
});

test('RDF feeds, pictures and headlines naming several places are read',()=>{
  const xml='<rdf:RDF><channel><title>x</title></channel><item><title>Russia and Ukraine hold talks</title><link>https://example.com/a</link><dc:date>2026-12-23T10:00:00Z</dc:date><media:content url="https://img.example/a.jpg?w=1&amp;h=2" width="640"/></item></rdf:RDF>';
  const [event]=normalize(providers.find(p=>p.id==='dw'),rssArticles(xml));
  assert.equal(event.image,'https://img.example/a.jpg?w=1&h=2');
  assert.equal(event.coords,null);
  assert.deepEqual(event.mentions.map(m=>m.label).sort(),['Russia','Ukraine']);
});

test('weather alerts without a shape fall back to their state',()=>{
  const [event]=normalize(providers.find(p=>p.id==='nws'),{features:[{id:'a',geometry:null,properties:{id:'a',sent:'2026-12-23',headline:'High Wind Warning',geocode:{UGC:['TXZ104']}}}]});
  assert.deepEqual(event.coords,[-99.3,31.5]);assert.match(event.description,/middle of the state/);
});

test('the aircraft relay only serves known areas and allows the public site',async context=>{
  assert.equal(hubIndex('/api/aircraft/0'),0);assert.equal(hubIndex('/api/aircraft/999'),null);assert.equal(hubIndex('/api/aircraft/../x'),null);
  const urls=[];
  context.mock.method(globalThis,'fetch',async url=>{urls.push(url);return Response.json({now:1.8e12,ac:[{hex:'abc',lat:1,lon:2,alt_baro:1000}]});});
  const ask=path=>worker.fetch(new Request('https://godview.example'+path),{},{waitUntil(){}});
  const good=await ask('/api/aircraft/0?url=https://untrusted.example');
  assert.equal(good.headers.get('access-control-allow-origin'),'*');assert.equal((await good.json()).rows.length,1);
  assert.equal((await ask('/api/aircraft/999')).status,404);
  assert.ok(urls.length===1&&urls[0].startsWith('https://api.adsb.lol/v2/point/'));
});
