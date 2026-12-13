import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../hosting/worker.mjs';

const request=(path,options)=>new Request('https://godview.example'+path,options);
const ctx={waitUntil(){}};

test('the release endpoint identifies a deployed version and skips caches',async()=>{
  const response=await worker.fetch(request('/api/version'),{VERSION_METADATA:{id:'test-release'}},ctx);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(await response.json(),{app:'project-godview',version:'test-release'});
});

test('static assets stay on the asset binding',async()=>{
  const response=await worker.fetch(request('/assets/land.json'),{
    ASSETS:{fetch:r=>new Response(new URL(r.url).pathname)}
  },ctx);
  assert.equal(await response.text(),'/assets/land.json');
});

test('feed requests have fixed upstreams and reject unsupported operations',async mock=>{
  let calls=0;
  mock.mock.method(globalThis,'fetch',async(url,options)=>{
    calls++;
    assert.equal(url,'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson');
    assert.equal(options.redirect,'error');
    return new Response('{"features":[]}',{headers:{'Content-Type':'application/geo+json; charset=utf-8'}});
  });
  const response=await worker.fetch(request('/api/feeds/usgs?url=https://untrusted.example'),{},ctx);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'application/json; charset=utf-8');
  assert.deepEqual(await response.json(),{features:[]});
  assert.equal((await worker.fetch(request('/api/feeds/arbitrary'),{},ctx)).status,404);
  assert.equal((await worker.fetch(request('/api/feeds/usgs',{method:'POST'}),{},ctx)).status,405);
  assert.equal(calls,1);
});

test('an upstream error or non-JSON response never becomes a successful feed',async context=>{
  const fetchMock=context.mock.method(globalThis,'fetch',async()=>new Response('<html/>'));
  assert.equal((await worker.fetch(request('/api/feeds/gdelt'),{},ctx)).status,502);
  fetchMock.mock.mockImplementation(async()=>{throw Error('Offline');});
  const response=await worker.fetch(request('/api/feeds/nasa'),{},ctx);
  assert.equal(response.status,502);
  assert.equal(response.headers.get('cache-control'),'no-store');
});

test('CISA mirror can serve its JSON file as text/plain',async context=>{
  context.mock.method(globalThis,'fetch',async()=>new Response('{"vulnerabilities":[]}',{
    headers:{'Content-Type':'text/plain; charset=utf-8'}
  }));
  const response=await worker.fetch(request('/api/feeds/cisa'),{},ctx);
  assert.deepEqual(await response.json(),{vulnerabilities:[]});
  assert.equal(response.status,200);
});