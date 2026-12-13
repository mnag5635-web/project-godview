import { cases, categories } from './cases.js';
import { createGlobe } from './globe.js';
import { fetchProvider, fetchSnapshot, providers, readCached, safeUrl } from './feeds.js';

const $=id=>document.getElementById(id);
const node=(tag,cls,text)=>{
  const element=document.createElement(tag);
  if(cls) element.className=cls;
  if(text!=null) element.textContent=text;
  return element;
};
const compact=new Intl.DateTimeFormat('en',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
const withTime=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const timeLabel=value=>value.length===10?compact.format(new Date(value)):withTime.format(new Date(value))+' UTC';
const findCase=id=>cases.find(s=>s.id===id);
const urlParams=new URLSearchParams(location.hash.slice(1));
const initialCase=findCase(urlParams.get('case'))||cases[0];
const initialSelection=initialCase.events.find(e=>e.id===urlParams.get('event'))||initialCase.events[0];
const state={
  mode:'archive', story:initialCase, selected:initialSelection.id, step:initialCase.events.length-1,
  category:'all', search:'', days:7, sort:'priority', results:new Map(), status:new Map(), refreshing:false, timer:0, attempts:new Map()
};
const feedList=$('feedList'), detailBody=$('detailBody');
const controls={
  archive:$('archiveMode'), live:$('liveMode'), types:$('filters'), cases:$('caseSelect'), search:$('search'),
  slider:$('timelineRange'), links:$('showLinks'), play:$('play'), liveRange:$('liveRange')
};

const globe=createGlobe({
  canvas:$('globe'),labels:$('mapLabels'),coords:$('mapCoords'),
  colors:Object.fromEntries(Object.entries(categories).map(([k,v])=>[k,v.color])),
  select:id=>choose(id,false,true),mapStatus:message=>{$('mapHint').textContent=message;}
});

function link(source,label) {
  const url=safeUrl(source.url);
  if(!url) return node('span','hint',label||source.label);
  const anchor=node('a','source-link',label||source.label);
  anchor.href=url;
  anchor.target='_blank';
  anchor.rel='noopener noreferrer';
  return anchor;
}

function badge(category, label) {
  const value=categories[category];
  const element=node('span','category',label||value.label);
  element.style.setProperty('--cat',value.color);
  return element;
}

function priority(event) {
  const base={nature:10,weather:8,geopolitics:19,transport:12,cyber:15,infrastructure:13,economy:11,news:9};
  const magnitude=Number(/Magnitude ([\d.]+)/.exec(event.metric)?.[1]||0);
  const severity={red:25,orange:12,green:0}[event.severity]||0;
  const routineWeather=event.provider==='nws'&&event.metric!=='Extreme'?12:0;
  const regionalDisaster=event.provider==='usgs'&&magnitude<5.5?4:0;
  return (base[event.category]||0)+severity-routineWeather-regionalDisaster+Math.max(0,magnitude-4.5)*8
    +(event.coords?4:0)+(event.metric?.startsWith('Extreme')?15:0)-Math.max(0,(Date.now()-Date.parse(event.time))/3600000)*.75;
}

function currentItems() {
  if(state.mode==='archive') return state.story.events.slice(0,state.step+1);
  const cutoff=Date.now()-state.days*86400000;
  const already=new Set();
  const entries=Array.from(state.results.values()).flatMap(result=>result.events)
    .filter(item=>Date.parse(item.time)>=cutoff)
    .sort((a,b)=>b.time.localeCompare(a.time))
    .filter(item=>{
      const key=item.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
      if(already.has(key)) return false;
      already.add(key);
      return true;
    });
  if(state.sort==='priority') entries.sort((a,b)=>priority(b)-priority(a));
  if(state.sort==='mapped') entries.sort((a,b)=>Number(Boolean(b.coords))-Number(Boolean(a.coords)));
  return entries;
}

function visibleItems() {
  const term=state.search.toLowerCase();
  return currentItems().filter(e=>(state.category==='all'||e.category===state.category)&&
    (!term||[e.title,e.place,e.kind,e.sources?.map(s=>s.label).join(' ')].join(' ').toLowerCase().includes(term)));
}

function filterButtons() {
  const keys=state.mode==='archive'
    ? Object.keys(categories).filter(key=>state.story.events.some(e=>e.category===key))
    : Object.keys(categories);
  controls.types.replaceChildren();
  for(const key of ['all',...keys]){
    const button=node('button',null,key==='all'?'All':categories[key].label);
    button.type='button';button.dataset.category=key;button.setAttribute('aria-pressed',String(state.category===key));
    button.addEventListener('click',()=>{
      state.category=key;
      for(const option of controls.types.children) option.setAttribute('aria-pressed',String(option===button));
      render();
    });
    controls.types.append(button);
  }
}

function syncHash() {
  const params=new URLSearchParams();
  if(state.mode==='archive'){
    params.set('case',state.story.id);
    if(state.selected) params.set('event',state.selected);
  }else params.set('view','live');
  try{history.replaceState(null,'','#'+params);}catch{}
}

function focusDefault(instant=false) {
  globe.move(state.mode==='archive'?state.story.view:[-25,22],{zoom:1,instant});
}

function choose(id,recenter=false,fromList=false) {
  const item=(state.mode==='archive'?state.story.events:currentItems()).find(e=>e.id===id);
  if(!item) return;
  const oldFocus=document.activeElement;
  state.selected=id;
  if(state.mode==='archive') state.step=Math.max(state.step,state.story.events.indexOf(item));
  if(!visibleItems().some(e=>e.id===id)){
    state.category='all';state.search='';controls.search.value='';
    filterButtons();
  }
  if(recenter&&item.coords) globe.move(item.coords);
  render();
  if(!oldFocus?.isConnected){
    const newFocus=Array.from(feedList.children).find(row=>row.dataset.id===id);
    newFocus?.focus({preventScroll:true});
  }
  if(fromList&&matchMedia('(max-width: 600px)').matches) detailBody.scrollIntoView({block:'start'});
  syncHash();
}

function renderFeed(events) {
  const scroll=feedList.scrollTop;
  const focused=document.activeElement?.closest('.event-item')?.dataset.id;
  $('eventCount').textContent=events.length+' '+(events.length===1?'EVENT':'EVENTS');
  const fragment=document.createDocumentFragment();
  for(const item of events){
    const row=node('button','event-item');row.type='button';row.dataset.id=item.id;
    row.setAttribute('aria-current',String(item.id===state.selected));
    row.style.setProperty('--cat',categories[item.category].color);
    row.append(badge(item.category),node('strong',null,item.title),
      node('small',null,timeLabel(item.time)+' · '+item.place));
    row.addEventListener('click',()=>choose(item.id,state.mode==='live',true));
    fragment.append(row);
  }
  if(!events.length){
    const message=state.mode==='live'&&state.refreshing?'Checking public feeds.':
      state.mode==='live'&&!state.results.size?'Feed providers are currently unavailable. Use Sources for status, or open Case studies.':
      'No events match these filters.';
    fragment.append(node('p','empty',message));
  }
  feedList.replaceChildren(fragment);
  feedList.scrollTop=scroll;
  if(focused) Array.from(feedList.children).find(row=>row.dataset.id===focused)?.focus({preventScroll:true});
}

function buildRelations(item) {
  const block=node('section','detail-block');
  block.append(node('p','eyebrow','DOCUMENTED CONNECTIONS'));
  const edges=state.story.edges.filter(e=>e.from===item.id||e.to===item.id);
  if(!edges.length) block.append(node('p','hint','No connections recorded for this event.'));
  for(const edge of edges){
    const incoming=edge.to===item.id;
    const other=state.story.events.find(e=>e.id===(incoming?edge.from:edge.to));
    const row=node('button','relation');
    row.type='button';
    row.append(node('strong',null,other.title),node('small',null,edge.label+' · '+(incoming?'Incoming':'Outgoing')));
    row.addEventListener('click',()=>choose(other.id));
    block.append(row,node('p','edge-note',edge.note),link(edge.source,'Connection evidence'));
  }
  return block;
}

function renderDetail(item) {
  detailBody.replaceChildren();
  if(!item){
    detailBody.append(node('p','description',state.mode==='archive'?state.story.summary:'Select an event to see its source, timestamp, and location details.'));
    return;
  }
  const card=node('section','event-card');
  card.style.setProperty('--cat',categories[item.category].color);
  card.append(badge(item.category),node('h3',null,item.title),
    node('p','place',item.place+' \u00b7 '+timeLabel(item.time)),node('p','description',item.description));
  if(item.kind) card.append(node('p','event-kind',item.kind));
  detailBody.append(card);
  if(item.metric){
    const metric=node('p','stat',item.metric);
    metric.style.setProperty('--cat',categories[item.category].color);
    detailBody.append(metric);
  }
  if(item.coords){
    const locate=node('button','locate','Center on globe');
    locate.type='button';locate.addEventListener('click',()=>globe.move(item.coords));
    detailBody.append(locate);
  }
  const sourceBlock=node('section','detail-block');
  sourceBlock.append(node('p','eyebrow',item.sources.length>1?'SOURCES':'SOURCE'));
  for(const source of item.sources) sourceBlock.append(link(source));
  detailBody.append(sourceBlock);
  if(state.mode==='archive') detailBody.append(buildRelations(item));
  else if(state.status.get(item.provider)?.state==='cached') detailBody.append(node('p','edge-note','Showing the last successful refresh for this provider.'));
  else if(state.status.get(item.provider)?.state==='snapshot') detailBody.append(node('p','edge-note','From the latest publisher snapshot collected by Godview.'));
}

function renderTimeline() {
  const events=state.story.events;
  controls.slider.value=state.step;
  controls.slider.max=events.length-1;
  const date=timeLabel(events[state.step].time);
  controls.slider.setAttribute('aria-valuetext',date+' · '+events[state.step].title);
  $('timelineTime').textContent=date;
  $('timelineStart').textContent=timeLabel(events[0].time);
  $('timelineEnd').textContent=timeLabel(events.at(-1).time);
  controls.play.textContent=state.timer?'Ⅱ':'▶';
  const label=state.timer?'Pause replay':'Play replay';
  controls.play.setAttribute('aria-label',label);
  controls.play.title=label;
}

function renderStatus() {
  const isArchive=state.mode==='archive';
  $('modeLabel').textContent=isArchive?'Historical replay':state.refreshing?'Refreshing feeds':'Live feed monitor';
  const online=[...state.status.values()].filter(s=>s.state==='online').length;
  const cached=[...state.status.values()].filter(s=>s.state==='cached').length;
  const snapshot=[...state.status.values()].filter(s=>s.state==='snapshot').length;
  $('modeMeta').textContent=isArchive?'Documented events and their aftermath':
    (online+snapshot)+' of '+providers.length+' sources available'+(cached?' · '+cached+' cached':'');
  const latest=Math.max(0,...[...state.status.values()].map(s=>s.at||0));
  if(latest) $('liveFreshness').textContent='Source data last retrieved '+timeLabel(new Date(latest).toISOString())+'.';
  $('refresh').disabled=state.refreshing;
  $('refresh').textContent=state.refreshing?'Checking.':'Refresh';
}

function render() {
  const items=visibleItems();
  if(!items.some(e=>e.id===state.selected)) state.selected=items[0]?.id||null;
  renderFeed(items);
  renderDetail(items.find(e=>e.id===state.selected));
  renderTimeline();
  renderStatus();
  const mapped=items.filter(item=>item.coords);
  $('mapLegend').replaceChildren(node('span','map-total',mapped.length+' mapped'),...Object.keys(categories).filter(key=>mapped.some(item=>item.category===key)).map(key=>badge(key)));
  globe.update(items, state.mode==='archive'&&controls.links.checked?state.story.edges:[], state.selected);
}

function setStep(step) {
  state.step=step;
  state.selected=state.story.events[step]?.id;
  render();
  syncHash();
}

function stopReplay() {
  if(state.timer) clearInterval(state.timer);
  state.timer=0;
  renderTimeline();
}

function resetFilters() {
  state.category='all';state.search='';
  controls.search.value='';
  filterButtons();
}

function setMode(mode) {
  stopReplay();
  state.mode=mode;
  const archive=mode==='archive';
  controls.archive.setAttribute('aria-pressed',String(archive));
  controls.live.setAttribute('aria-pressed',String(!archive));
  $('caseShelf').hidden=!archive;
  $('timeline').hidden=!archive;
  $('liveWindow').hidden=archive;
  $('refresh').hidden=archive;
  $('viewOptions').hidden=archive;
  controls.links.parentElement.hidden=!archive;
  $('feedKicker').textContent=archive?'CASE HISTORY':'PUBLIC SOURCES';
  $('timelineLabel').textContent='EVENT REPLAY';
  if(!archive) state.selected=null;
  else if(!state.story.events.some(e=>e.id===state.selected)) state.selected=state.story.events[0].id;
  resetFilters();
  focusDefault();
  render();
  syncHash();
  if(!archive) refresh();
}

function addCache() {
  for(const provider of providers){
    if(state.results.has(provider.id)) continue;
    const cache=readCached(provider);
    if(cache){
      state.results.set(provider.id,cache);
      state.status.set(provider.id,{state:'cached',at:cache.at});
    }
  }
}

async function refresh(force=false) {
  if(state.refreshing) return;
  const now=Date.now();
  const due=providers.filter(p=>force||now-(state.attempts.get(p.id)||0)>=(p.interval||300000));
  if(!due.length) return;
  addCache();
  state.refreshing=true;
  render();
  try{
    await Promise.allSettled(due.map(async provider=>{
      state.attempts.set(provider.id,now);
      const direct=fetchProvider(provider).then(data=>{
        state.results.set(provider.id,data);
        state.status.set(provider.id,{state:'online',at:data.at});
      },()=>null);
      if(location.hostname?.endsWith('.github.io')) {
        const snapshot=await fetchSnapshot(provider);
        const current=state.results.get(provider.id);
        if(snapshot&&(!current||current.at<snapshot.at)){
          state.results.set(provider.id,snapshot);
          state.status.set(provider.id,{state:'snapshot',at:snapshot.at});
          if(state.mode==='live') render();
        }
      }
      await direct;
      const status=state.status.get(provider.id);
      if(!status||(status.state!=='snapshot'&&status.at<now)){
        const cache=state.results.get(provider.id);
        state.status.set(provider.id,cache?{state:'cached',at:cache.at}:{state:'unavailable'});
      }
      if(state.mode==='live') render();
      if($('infoDialog').open&&$('dialogTitle').textContent==='Sources') showSources(false);
    }));
  } finally {
    state.refreshing=false;
    if(state.mode==='live') render();
  }
}

function showSources(open=true) {
  $('dialogTitle').textContent='Sources';
  const body=$('dialogBody');
  const rows=providers.map(provider=>{
    const row=node('div','source-row'), left=node('div'), status=state.status.get(provider.id);
    left.append(link({label:provider.name,url:provider.docs}),node('p',null,provider.about));
    if(status?.at) left.append(node('small',null,'Last successful refresh · '+timeLabel(new Date(status.at).toISOString())));
    const stateLabel={online:'Direct',snapshot:'Publisher snapshot',cached:'Cached',unavailable:'Unavailable'}[status?.state]||(state.refreshing?'Checking':'Unchecked');
    row.append(left,node('span','source-state',stateLabel));
    return row;
  });
  body.replaceChildren(...rows,node('p','hint','Godview checks direct feeds while this tab is visible and shows publisher snapshots when supplied by the host. Source publication times vary.'));
  if(open&&!$('infoDialog').open) $('infoDialog').showModal();
}

for(const story of cases){
  const option=node('option',null,story.title);option.value=story.id;controls.cases.append(option);
}
controls.cases.value=state.story.id;
controls.cases.addEventListener('change',()=>{
  stopReplay();
  state.story=findCase(controls.cases.value);
  state.step=state.story.events.length-1;
  state.selected=state.story.events[0].id;
  resetFilters();focusDefault();render();syncHash();
});
controls.search.addEventListener('input',()=>{state.search=controls.search.value.trim();render();});
controls.archive.addEventListener('click',()=>{if(state.mode!=='archive')setMode('archive');});
controls.live.addEventListener('click',()=>{if(state.mode!=='live')setMode('live');});
controls.links.addEventListener('change',render);
$('liveSort').addEventListener('change',()=>{state.sort=$('liveSort').value;render();});
controls.liveRange.addEventListener('change',()=>{state.days=Number(controls.liveRange.value);render();});
controls.slider.addEventListener('input',()=>{stopReplay();setStep(Number(controls.slider.value));});
controls.play.addEventListener('click',()=>{
  if(state.timer){stopReplay();return;}
  resetFilters();
  if(state.step>=state.story.events.length-1) setStep(0);
  state.timer=setInterval(()=>{
    setStep(state.step+1);
    if(state.step>=state.story.events.length-1) stopReplay();
  },1450);
  renderTimeline();
});
$('zoomIn').addEventListener('click',()=>globe.zoomBy(1.18));
$('zoomOut').addEventListener('click',()=>globe.zoomBy(1/1.18));
$('resetGlobe').addEventListener('click',()=>focusDefault());
$('refresh').addEventListener('click',()=>refresh(true));
$('sourcesButton').addEventListener('click',()=>showSources());
$('closeDialog').addEventListener('click',()=>$('infoDialog').close());
$('aboutButton').addEventListener('click',()=>{
  $('dialogTitle').textContent='How connections work';
  $('dialogBody').replaceChildren(
    node('p',null,'In Case studies, a connection links two events when a cited source documents the relationship. Dashed arcs mark reported contributing factors. Arc geometry is illustrative.'),
    node('p',null,'Replay follows the recorded event sequence. Events sharing a date may have unknown relative timing. Nearby markers spread out for selection, with stems pointing to the recorded location.'),
    node('p',null,'Live feeds show observations, reports, and advisories. Headlines and alerts may use approximate locations. Open the event detail for the location, timestamp, and source.')
  );
  $('infoDialog').showModal();
});
const tick=()=>{
  const now=new Date();$('clock').textContent=now.toISOString().slice(11,19)+' UTC';$('clock').dateTime=now.toISOString();
};
tick();setInterval(tick,1000);
setInterval(()=>{if(state.mode==='live'&&!document.hidden)refresh();},30000);
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&state.mode==='live') refresh();
});
controls.links.parentElement.hidden=false;
focusDefault(true);filterButtons();render();
if(urlParams.get('view')==='live'||(!urlParams.has('case')&&location.hostname?.endsWith('.github.io')))setMode('live');