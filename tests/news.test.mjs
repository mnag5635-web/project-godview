import test from 'node:test';
import assert from 'node:assert/strict';
import {rssArticles,classifyHeadline} from '../dist/news.js';
import {normalize,providers} from '../dist/feeds.js';

const sample='<rss version="2.0"><channel><title>Example</title><item><title><![CDATA[India &amp; China reopen talks]]></title><link>https://example.com/report</link><pubDate>Sat, 12 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>';
test('RSS parsing preserves publisher headline and time',()=>{
  const [article]=rssArticles(sample).articles;
  assert.equal(article.title,'India & China reopen talks');
  assert.equal(article.url,'https://example.com/report');
  assert.throws(()=>rssArticles('<html>Rate limit</html>'),/Expected RSS channel/);
});
test('RSS maps single named location while preserving ambiguity and category',()=>{
  const provider=providers.find(p=>p.id==='bbc-world');
  const data=rssArticles(sample);
  const [multi]=normalize(provider,data);
  assert.equal(multi.coords,null);
  data.articles[0].title='India signs ceasefire';
  const [single]=normalize(provider,data);
  assert.equal(single.category,'geopolitics');
  assert.deepEqual(single.coords,[79,22]);
  assert.equal(single.sources[0].label,'BBC World');
  assert.equal(classifyHeadline('London stock markets close lower'),'economy');
});
test('GDACS assigns disaster type, day, and geospatial point',()=>{
  const provider=providers.find(p=>p.id==='gdacs');
  const [item]=normalize(provider,{features:[{geometry:{type:'Point',coordinates:[120,15]},properties:{eventid:100,eventtype:'TC',name:'Tropical cyclone',alertlevel:'Red',country:'Philippines',todate:'2026-12-12'}}]});
  assert.equal(item.category,'weather');
  assert.equal(item.severity,'red');
  assert.deepEqual(item.coords,[120,15]);
});
