const rad = Math.PI / 180;
const tau = 2 * Math.PI;
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const wrap = lon => ((lon + 540) % 360) - 180;
const polar = ([lon,lat]) => [Math.cos(lat * rad) * Math.cos(lon * rad), Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad)];
const stars = Array.from({length:200}, (_,i) => [((i*157.31)%997)/997,((i*83.07)%613)/613, i % 11 === 0 ? 1 : .5]);

function pathBetween(a, b) {
  const u = polar(a), v = polar(b);
  const angle = Math.acos(clamp(u.reduce((s,x,i)=>s+x*v[i],0),-1,1));
  if (angle < .03 || Math.PI - angle < .00001) return [];
  const span = Math.sin(angle);
  return Array.from({length:55}, (_,i) => {
    const t = i/54;
    const va = Math.sin((1-t)*angle)/span, vb = Math.sin(t*angle)/span;
    return [u.map((value,j)=>value*va+v[j]*vb), 1 + Math.sin(t*Math.PI) * Math.min(.19, angle*.095)];
  });
}

export function createGlobe({ canvas, labels, coords, colors, select, mapStatus }) {
  const ctx = canvas.getContext('2d', { alpha:false });
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let lon=-124, lat=-11, zoom=1, scale=1, width=0, height=0, radius=1, frame=0, animation=0;
  let items=[], edges=[], selected, markerLayer=new Map(), rings=[], dots=[];
  let dragging=null;

  const grids=[];
  for(let y=-60;y<=60;y+=30) grids.push(Array.from({length:121},(_,i)=>polar([i*3-180,y])));
  for(let x=-180;x<180;x+=30) grids.push(Array.from({length:61},(_,i)=>polar([x,i*3-90])));

  if (!ctx) {
    mapStatus('Canvas rendering is unavailable. Explore events in the signal feed.');
    return { update(){}, move(){}, zoomBy(){} };
  }

  fetch(new URL('./assets/land.json',import.meta.url)).then(response=>{
    if (!response.ok) throw Error('Map data unavailable');
    return response.json();
  }).then(data=>{
    rings=data.rings.map(r=>r.map(polar));
    dots=data.grid.map(polar);
    requestDraw();
  }).catch(()=>mapStatus('Basemap unavailable. Event markers remain active.'));

  function makeProjection() {
    const centerLon = lon * rad, centerLat = lat * rad;
    const sl=Math.sin(centerLon), cl=Math.cos(centerLon), sb=Math.sin(centerLat), cb=Math.cos(centerLat);
    return ([u,v,w], lift=1) => {
      const rotated = cl*u + sl*v;
      const x = width/2+radius*(cl*v-sl*u)*lift;
      const y = height/2-radius*(cb*w-sb*rotated)*lift;
      return { x, y, z:cb*rotated+sb*w };
    };
  }

  function trace(points, project, lifts) {
    ctx.beginPath();
    let previous;
    for(let i=0;i<points.length;i++){
      const p=project(points[i],lifts?.[i]);
      if (!previous && p.z >= 0) ctx.moveTo(p.x,p.y);
      if(previous) {
        if (p.z >= 0 && previous.z >= 0) ctx.lineTo(p.x,p.y);
        else if((p.z >= 0)!==(previous.z >= 0)){
          const f=previous.z/(previous.z-p.z);
          const x=previous.x + f*(p.x-previous.x),y=previous.y+f*(p.y-previous.y);
          if(p.z>=0){ctx.moveTo(x,y);ctx.lineTo(p.x,p.y);}else ctx.lineTo(x,y);
        }
      }
      previous=p;
    }
    ctx.stroke();
  }

  function requestDraw(){ if(!frame) frame=requestAnimationFrame(draw); }

  function draw() {
    frame=0;
    if(!width || !height) return;
    const cx=width/2, cy=height/2;
    radius=Math.min(width,height)*.458*zoom;
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.fillStyle='#080f18';ctx.fillRect(0,0,width,height);
    const background=ctx.createRadialGradient(cx,cy,4,cx,cy,Math.max(width,height)*.7);
    background.addColorStop(0,'#152a3b'); background.addColorStop(1,'#080e16');
    ctx.fillStyle=background;ctx.fillRect(0,0,width,height);
    for(const [x,y,r] of stars){ctx.fillStyle=r>0.6?'#526f88a0':'#3a52697a';ctx.fillRect(x*width,y*height,r,r);}
    const project=makeProjection();
    const glow=ctx.createRadialGradient(cx,cy,radius*.92,cx,cy,radius*1.19);
    glow.addColorStop(0,'#3884ad00'); glow.addColorStop(.27,'#4292bf48'); glow.addColorStop(1,'#1b3b5000');
    ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
    ctx.save();ctx.beginPath();ctx.arc(cx,cy,radius,0,tau);ctx.clip();
    const ocean=ctx.createRadialGradient(cx-radius*.33,cy-radius*.35,0,cx+radius*.10,cy+radius*.2,radius*1.2);
    ocean.addColorStop(0,'#16334a'); ocean.addColorStop(.65,'#0d2131'); ocean.addColorStop(1,'#080f19');
    ctx.fillStyle=ocean;ctx.fillRect(0,0,width,height);
    ctx.lineWidth=.55;ctx.strokeStyle='#5287a349';grids.forEach(g=>trace(g,project));
    for(const dot of dots) {
      const p=project(dot);
      if(p.z<=0 || p.x<0 || p.x>width || p.y<0 || p.y>height) continue;
      const s=clamp(radius/150,1,3.2)*(p.z*.48+.62);
      ctx.fillStyle=p.z>.38?'#6ac8c0a0':'#60a6b970';
      ctx.fillRect(p.x-s/2,p.y-s/2,s,s);
    }
    ctx.lineWidth=.65;ctx.strokeStyle='#72c5cd89';rings.forEach(r=>trace(r,project));
    const shade=ctx.createRadialGradient(cx,cy,radius*.55,cx,cy,radius);
    shade.addColorStop(0,'#04070c00');shade.addColorStop(1,'#03070c43');
    ctx.fillStyle=shade;ctx.fillRect(0,0,width,height);
    ctx.restore();
    ctx.beginPath();ctx.arc(cx,cy,radius,0,tau); ctx.lineWidth=1; ctx.strokeStyle='#65a8c77a';ctx.stroke();
    ctx.beginPath();ctx.arc(cx,cy,radius+7,0,tau); ctx.lineWidth=.7; ctx.strokeStyle='#3a6c8956';ctx.stroke();
    for(const edge of edges) {
      if(!edge.path.length) continue;
      const lift=edge.path.map(pair=>pair[1]), path=edge.path.map(pair=>pair[0]);
      const tint=colors[edge.category] || '#5ce8c5';
      ctx.lineWidth=5;ctx.strokeStyle=tint+'28';trace(path,project,lift);
      ctx.lineWidth=1.5;ctx.strokeStyle=tint;ctx.setLineDash(edge.reported?[5,5]:[]);
      trace(path,project,lift);ctx.setLineDash([]);
    }
    const occupied=[];
    for(const item of items){
      const p=project(item.vector);
      const node=markerLayer.get(item.id);
      if(p.z<=0 || p.x<4 || p.x>width-4 || p.y<4 || p.y>height-4) {node.hidden=true;continue;}
      node.hidden=false;
      let x=p.x,y=p.y;
      const collides=()=>occupied.some(q=>Math.hypot(q.x-x,q.y-y)<19);
      if(collides()){
        for(let attempt=1;attempt<=18;attempt++){
          const angle=attempt*2.39996, offset=13+Math.sqrt(attempt)*7;
          x=clamp(p.x+Math.cos(angle)*offset,12,width-12);y=clamp(p.y+Math.sin(angle)*offset,12,height-12);
          if(!collides()) break;
        }
        ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(x,y);ctx.strokeStyle='#7d9cad85';ctx.lineWidth=.8;ctx.stroke();
      }
      occupied.push({x,y});
      const color=colors[item.category] || '#5ce8c5', active=item.id===selected;
      ctx.fillStyle=color+'30';ctx.beginPath();ctx.arc(x,y,active?13:9,0,tau);ctx.fill();
      ctx.strokeStyle=color+(active?'ff':'a0');ctx.lineWidth=active?1.5:.8;
      ctx.beginPath();ctx.arc(x,y,active?10:7,0,tau);ctx.stroke();
      ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,active?4.7:3.3,0,tau);ctx.fill();
      node.style.left=x+'px';node.style.top=y+'px';
      node.classList.toggle('flip',x>width-125);
    }
    coords.textContent=lat.toFixed(1)+'° '+(lat<0?'S':'N')+'  '+Math.abs(lon).toFixed(1)+'° '+(lon<0?'W':'E');
    coords.textContent=coords.textContent.replace(/^-/,'');
  }

  const resize=new ResizeObserver(()=>{
    const rect=canvas.getBoundingClientRect();
    width=rect.width;height=rect.height;
    scale=Math.min(devicePixelRatio || 1,2);
    canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
    requestDraw();
  });
  resize.observe(canvas);

  function zoomBy(amount){ zoom=clamp(zoom*amount,.65,5.5); requestDraw(); }

  function move(center, options={}) {
    cancelAnimationFrame(animation);
    const old=[lon,lat,zoom];
    const target=[wrap(center[0]),clamp(center[1],-85,85),options.zoom ?? zoom];
    const delta=[wrap(target[0]-old[0]),target[1]-old[1],target[2]-old[2]];
    if(reducedMotion.matches || options.instant){ [lon,lat,zoom]=target;requestDraw();return; }
    const begin=performance.now();
    function step(now){
      const t=Math.min(1,(now-begin)/520), eased=1-(1-t)**3;
      lon=wrap(old[0]+delta[0]*eased);lat=old[1]+delta[1]*eased;zoom=old[2]+delta[2]*eased;
      requestDraw();
      if(t<1) animation=requestAnimationFrame(step);
    }
    animation=requestAnimationFrame(step);
  }

  function update(newItems, newEdges, active) {
    selected=active;
    items=newItems.filter(e=>e.coords).map(e=>({...e,vector:polar(e.coords)}));
    const byId=new Map(items.map(e=>[e.id,e]));
    edges=newEdges.flatMap(edge=>{
      const a=byId.get(edge.from),b=byId.get(edge.to);
      return a&&b?[{path:pathBetween(a.coords,b.coords),category:b.category,reported:edge.label.startsWith('Reported')}]:[];
    });
    for(const [id,button] of markerLayer) if(!byId.has(id)){button.remove();markerLayer.delete(id);}
    for(const item of items) {
      let button=markerLayer.get(item.id);
      if(!button){
        button=document.createElement('button');button.type='button';button.className='map-pin';
        button.setAttribute('aria-label',item.title);
        const title=document.createElement('span');title.textContent=item.short || item.title;button.append(title);
        button.addEventListener('click',()=>select(item.id));
        labels.append(button);markerLayer.set(item.id,button);
      }
      button.classList.toggle('selected',item.id===active);
      button.setAttribute('aria-current',String(item.id===active));
    }
    requestDraw();
  }

  const turn=(dx,dy)=>{
    cancelAnimationFrame(animation);
    lon=wrap(lon+dx);lat=clamp(lat+dy,-85,85);requestDraw();
  };
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    dragging={id:e.pointerId,x:e.clientX,y:e.clientY};
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove',e=>{
    if(dragging?.id!==e.pointerId) return;
    const factor=75/Math.max(75,radius);
    turn((dragging.x-e.clientX)*factor,(e.clientY-dragging.y)*factor);
    dragging.x=e.clientX;dragging.y=e.clientY;
  });
  ['pointerup','pointercancel','lostpointercapture'].forEach(event=>canvas.addEventListener(event,e=>{
    if(dragging?.id!==e.pointerId) return;
    dragging=null;canvas.classList.remove('dragging');
  }));
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoomBy(Math.exp(clamp(-e.deltaY,-200,200)*.0016));},{passive:false});
  canvas.addEventListener('keydown',e=>{
    const action={
      ArrowLeft:()=>turn(-9,0),ArrowRight:()=>turn(9,0),ArrowUp:()=>turn(0,7),ArrowDown:()=>turn(0,-7),
      '+':()=>zoomBy(1.16),'=':()=>zoomBy(1.16),'-':()=>zoomBy(1/1.16)
    }[e.key];
    if(action){e.preventDefault();action();}
  });
  requestDraw();
  return { update, move, zoomBy };
}
