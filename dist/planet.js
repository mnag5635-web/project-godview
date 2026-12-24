import {
  Scene,PerspectiveCamera,WebGLRenderer,SphereGeometry,ShaderMaterial,Mesh,Points,BufferGeometry,BufferAttribute,InstancedBufferGeometry,InstancedBufferAttribute,
  CylinderGeometry,PlaneGeometry,TextureLoader,CanvasTexture,DataTexture,Vector2,Vector3,Matrix4,Color,LineSegments,LineBasicMaterial,AdditiveBlending,NormalBlending,
  BackSide,DoubleSide,NoColorSpace,LinearFilter,LinearMipmapLinearFilter,DynamicDrawUsage,RedFormat,RepeatWrapping,ColorManagement,LinearSRGBColorSpace
} from './vendor/three.js';

// Colours are authored for the screen and written straight through the shaders.
ColorManagement.enabled=false;
const rad=Math.PI/180, EARTH=6371;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=lon=>((lon+540)%360+360)%360-180;

// Low orbits sit close to the surface and the geostationary belt still fits on screen.
export const orbitRadius=km=>1+.9*Math.log1p(Math.max(0,km)/2000)/Math.log1p(35786/2000);
export function place(lon,lat,r=1){
  const a=lon*rad,b=lat*rad,c=Math.cos(b)*r;
  return [c*Math.cos(a),Math.sin(b)*r,-c*Math.sin(a)];
}
export function unplace([x,y,z]){return [Math.atan2(-z,x)/rad,Math.asin(clamp(y/Math.hypot(x,y,z),-1,1))/rad];}
export function heading(lon,lat,course){
  const a=lon*rad,b=lat*rad,c=course*rad,n=Math.cos(c),e=Math.sin(c);
  const north=[-Math.sin(b)*Math.cos(a),Math.cos(b),Math.sin(b)*Math.sin(a)], east=[-Math.sin(a),0,-Math.cos(a)];
  return north.map((v,i)=>v*n+east[i]*e);
}
export function arcBetween(from,to,lift=.35,steps=64){
  const u=place(...from),v=place(...to);
  const angle=Math.acos(clamp(u[0]*v[0]+u[1]*v[1]+u[2]*v[2],-1,1)), s=Math.sin(angle);
  if(angle<.004||s<1e-5) return [];
  const height=Math.min(lift,angle*lift*.6);
  return Array.from({length:steps+1},(_,i)=>{
    const t=i/steps,p=Math.sin((1-t)*angle)/s,q=Math.sin(t*angle)/s,r=1.003+Math.sin(t*Math.PI)*height;
    return u.map((value,j)=>(value*p+v[j]*q)*r);
  });
}
export function distanceKm(a,b){
  const u=place(...a),v=place(...b);
  return Math.acos(clamp(u[0]*v[0]+u[1]*v[1]+u[2]*v[2],-1,1))*EARTH;
}
export function sunPoint(date=new Date()){
  const days=date.getTime()/86400000-10957.5, g=(357.529+.98560028*days)*rad, q=280.459+.98564736*days;
  const l=(q+1.915*Math.sin(g)+.02*Math.sin(2*g))*rad, e=23.439*rad;
  const ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l))/rad, dec=Math.asin(Math.sin(e)*Math.sin(l))/rad;
  const sidereal=(280.46061837+360.98564736629*days)%360;
  return [wrap(ra-sidereal),dec];
}

const icons={
  plane(c){c.beginPath();c.moveTo(64,6);c.bezierCurveTo(70,12,71,24,71,44);c.lineTo(120,76);c.lineTo(120,86);c.lineTo(71,72);c.lineTo(69,100);c.lineTo(84,112);c.lineTo(84,119);c.lineTo(64,114);c.lineTo(44,119);c.lineTo(44,112);c.lineTo(59,100);c.lineTo(57,72);c.lineTo(8,86);c.lineTo(8,76);c.lineTo(57,44);c.bezierCurveTo(57,24,58,12,64,6);c.fill();},
  ship(c){c.beginPath();c.moveTo(64,6);c.bezierCurveTo(82,26,86,44,86,66);c.lineTo(83,118);c.lineTo(45,118);c.lineTo(42,66);c.bezierCurveTo(42,44,46,26,64,6);c.fill();},
  satellite(c){c.save();c.translate(64,64);c.rotate(-Math.PI/4);c.fillRect(-13,-17,26,34);c.fillRect(-58,-12,38,24);c.fillRect(20,-12,38,24);c.fillRect(-22,-2,44,4);c.restore();}
};
function iconTexture(draw){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const c=canvas.getContext('2d');c.fillStyle='#fff';draw(c);
  const texture=new CanvasTexture(canvas);texture.colorSpace=NoColorSpace;texture.minFilter=LinearMipmapLinearFilter;texture.generateMipmaps=true;
  return texture;
}

const trafficVertex=`
attribute vec3 aVel;attribute float aTime;attribute vec3 aDir;attribute vec3 aColor;attribute float aSize;
uniform float uTime;uniform float uScale;uniform float uAspect;uniform vec3 uEye;
varying vec3 vColor;varying vec2 vDir;varying float vPx;varying float vFade;
void main(){
  if(aSize<=0.0){gl_Position=vec4(2.0,2.0,2.0,1.0);gl_PointSize=0.0;return;}
  vec3 p=position+aVel*(uTime-aTime);
  vec4 clip=projectionMatrix*modelViewMatrix*vec4(p,1.0);
  vDir=vec2(0.0,1.0);
  if(dot(aDir,aDir)>0.0){
    vec4 ahead=projectionMatrix*modelViewMatrix*vec4(p+aDir*0.01,1.0);
    vec2 d=ahead.xy/ahead.w-clip.xy/clip.w;d.x*=uAspect;
    if(dot(d,d)>1e-12) vDir=normalize(d);
  }
  vColor=aColor;vPx=aSize*uScale;gl_PointSize=vPx;gl_Position=clip;
  vFade=length(p)<1.05?smoothstep(0.0,0.16,dot(normalize(uEye-p),normalize(p))):1.0;
}`;
const trafficFragment=`
uniform sampler2D uIcon;uniform float uOpacity;uniform float uDotBelow;
varying vec3 vColor;varying vec2 vDir;varying float vPx;varying float vFade;
void main(){
  vec2 c=vec2(gl_PointCoord.x-0.5,0.5-gl_PointCoord.y);
  float shape;
  float dotShape=1.0-smoothstep(0.28,0.5,length(c));
  vec2 uv=vec2(dot(c,vec2(vDir.y,-vDir.x)),dot(c,vDir))+0.5;
  float icon=texture2D(uIcon,uv).r*step(0.0,uv.x)*step(uv.x,1.0)*step(0.0,uv.y)*step(uv.y,1.0)*texture2D(uIcon,uv).a;
  shape=mix(dotShape,icon,smoothstep(uDotBelow,uDotBelow*1.35,vPx));
  float a=shape*uOpacity*vFade;
  if(a<0.02) discard;
  gl_FragColor=vec4(vColor,a);
}`;

export function createPlanet({canvas,onHover=()=>{},onPick=()=>{},onSurface=()=>{},onMove=()=>{},onFrame=()=>{},assets={}}){
  let renderer;
  try{renderer=new WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}catch{return null;}
  const asset=name=>assets[name]||new URL('./assets/'+name,import.meta.url).href;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const scene=new Scene(), camera=new PerspectiveCamera(34,1,.02,60);
  renderer.outputColorSpace=LinearSRGBColorSpace;
  renderer.setClearColor(0x04050c,1);
  const started=performance.now();
  const clock=()=>(performance.now()-started)/1000;
  const uniforms={time:{value:0},sun:{value:new Vector3(1,0,0)},eye:{value:new Vector3()},pixel:{value:1},aspect:{value:1},viewport:{value:new Vector2(1,1)}};
  const view={lon:20,lat:18,dist:3.9,toLon:20,toLat:18,toDist:3.9,spinLon:0,spinLat:0,idle:true,follow:null,shift:[0,0],toShift:[0,0]};
  let width=1,height=1,dpr=1,dirty=true,last=0,stopped=false,flight=null;

  /* Earth */
  const loader=new TextureLoader();loader.setCrossOrigin('anonymous');
  const load=name=>{const t=loader.load(asset(name),()=>{dirty=true;});t.colorSpace=NoColorSpace;t.anisotropy=8;t.wrapS=RepeatWrapping;return t;};
  const blank=new DataTexture(new Uint8Array([0,0,0,255]),1,1);blank.needsUpdate=true;
  const earth=new ShaderMaterial({uniforms:{uDay:{value:load('earth.webp')},uLights:{value:load('lights.webp')},uRelief:{value:load('relief.webp')},uToday:{value:blank},uTodayMix:{value:0},uSun:uniforms.sun,uEye:uniforms.eye,uNight:{value:1},uContour:{value:1}},
    vertexShader:`varying vec2 vUv;varying vec3 vN;void main(){vUv=uv;vN=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`
uniform sampler2D uDay,uLights,uRelief,uToday;uniform vec3 uSun,uEye;uniform float uTodayMix,uNight,uContour;varying vec2 vUv;varying vec3 vN;
void main(){
  vec3 n=normalize(vN);vec3 toEye=normalize(uEye-n);
  vec3 relief=texture2D(uRelief,vUv).rgb;float water=relief.r;
  float light=dot(n,uSun);float day=mix(1.0,smoothstep(-0.10,0.24,light),uNight);
  vec3 base=texture2D(uDay,vUv).rgb;
  vec3 today=texture2D(uToday,vUv).rgb;float covered=smoothstep(0.015,0.07,dot(today,vec3(0.33)));
  float grey=dot(base,vec3(0.3,0.59,0.11));
  vec3 graded=mix(vec3(grey),base,0.72)*vec3(0.84,0.95,1.10);
  graded=mix(graded,vec3(0.018,0.085,0.17)+base*0.42,water*0.75);
  graded=mix(graded,today*vec3(0.88,0.95,1.05),covered*uTodayMix);
  vec3 lit=graded*(0.34+0.86*max(light,0.0)*uNight+0.62*(1.0-uNight));
  float spec=pow(max(dot(reflect(-uSun,n),toEye),0.0),190.0)*water*step(0.0,light)*uNight;
  lit+=vec3(1.0,0.82,0.55)*spec*0.5*(1.0-uTodayMix*0.7);
  float lamps=max(0.0,texture2D(uLights,vUv).r-0.10-water*0.12)*1.2;
  vec3 night=mix(vec3(0.045,0.066,0.135)+base*vec3(0.10,0.13,0.20),vec3(0.014,0.030,0.082),water)+vec3(1.0,0.74,0.38)*pow(lamps,1.1)*1.9;
  // Elevation contours surface where the sun has gone down.
  float h=relief.g*16.0;float line=1.0-smoothstep(0.0,1.35,abs(fract(h-0.5)-0.5)/max(fwidth(h),0.02));
  night+=vec3(0.20,0.33,0.60)*line*(1.0-water)*0.42*uContour*step(0.35,h);
  vec3 color=mix(night,lit,day);
  float dusk=exp(-pow((light+0.02)/0.09,2.0))*uNight;color+=vec3(0.75,0.26,0.10)*dusk*0.13;
  float rim=pow(1.0-max(dot(n,toEye),0.0),3.2);
  color+=mix(vec3(0.10,0.16,0.42),vec3(0.30,0.60,1.0),day)*rim*0.85;
  gl_FragColor=vec4(color,1.0);
}`});
  scene.add(new Mesh(new SphereGeometry(1,144,96),earth));
  scene.add(new Mesh(new SphereGeometry(1.17,96,64),new ShaderMaterial({side:BackSide,transparent:true,depthWrite:false,blending:AdditiveBlending,uniforms:{uSun:uniforms.sun,uEye:uniforms.eye},
    vertexShader:`varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform vec3 uSun,uEye;varying vec3 vP;void main(){
      vec3 d=normalize(vP-uEye);float t=-dot(uEye,d);vec3 c=uEye+d*t;float r=length(c);
      float a=exp(-max(r-1.0,0.0)*24.0)*smoothstep(1.17,1.06,r);float s=smoothstep(-0.45,0.55,dot(normalize(c),uSun));
      gl_FragColor=vec4(mix(vec3(0.10,0.13,0.42),vec3(0.28,0.60,1.0),s)*a*(0.25+0.75*s),1.0);}`})));

  /* Stars */
  {
    const n=2600,p=new Float32Array(n*3),s=new Float32Array(n);let seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
    for(let i=0;i<n;i++){const z=random()*2-1,a=random()*Math.PI*2,q=Math.sqrt(1-z*z);p.set([q*Math.cos(a)*30,z*30,q*Math.sin(a)*30],i*3);s[i]=.5+Math.pow(random(),7)*2.3;}
    const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(p,3));g.setAttribute('aSize',new BufferAttribute(s,1));
    scene.add(new Points(g,new ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uPixel:uniforms.pixel},vertexShader:`attribute float aSize;uniform float uPixel;varying float v;void main(){v=min(aSize,1.0);gl_PointSize=max(aSize,1.0)*uPixel*1.2;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,fragmentShader:`varying float v;void main(){gl_FragColor=vec4(0.80,0.86,1.0,v*0.62);}`})));
  }

  /* Borders */
  const borders=new LineSegments(new BufferGeometry(),new LineBasicMaterial({color:0x9fb8ea,transparent:true,opacity:.26,depthWrite:false}));
  scene.add(borders);
  let countries=[];
  function setCountries(list){
    countries=list.map(c=>({...c,boxes:c.rings.map(r=>[Math.min(...r.map(p=>p[0])),Math.min(...r.map(p=>p[1])),Math.max(...r.map(p=>p[0])),Math.max(...r.map(p=>p[1]))])}));
    const points=[];
    for(const country of list) for(const ring of country.rings) for(let i=1;i<ring.length;i++){
      const a=ring[i-1],b=ring[i];if(Math.abs(a[0]-b[0])>180||(Math.abs(a[0])>179.9&&Math.abs(b[0])>179.9)||(a[1]<-89&&b[1]<-89)) continue;
      const cuts=Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/4));
      for(let k=0;k<cuts;k++) for(const t of [k/cuts,(k+1)/cuts]) points.push(...place(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,1.0012));
    }
    borders.geometry.dispose();borders.geometry=new BufferGeometry();borders.geometry.setAttribute('position',new BufferAttribute(new Float32Array(points),3));dirty=true;
  }
  function countryAt(lon,lat){
    for(const country of countries) for(let k=0;k<country.rings.length;k++){
      const [x0,y0,x1,y1]=country.boxes[k];if(lon<x0||lon>x1||lat<y0||lat>y1) continue;
      const ring=country.rings[k];let inside=false;
      for(let i=0,j=ring.length-1;i<ring.length;j=i++) if((ring[i][1]>lat)!==(ring[j][1]>lat)&&lon<(ring[j][0]-ring[i][0])*(lat-ring[i][1])/(ring[j][1]-ring[i][1])+ring[i][0]) inside=!inside;
      if(inside) return country.name;
    }
    return null;
  }

  /* Aurora */
  const auroraMaterial=new ShaderMaterial({transparent:true,depthWrite:false,blending:AdditiveBlending,uniforms:{uMap:{value:blank},uOn:{value:0},uTime:uniforms.time,uSun:uniforms.sun},
    vertexShader:`varying vec2 vUv;varying vec3 vN;void main(){vUv=uv;vN=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform sampler2D uMap;uniform float uOn,uTime;uniform vec3 uSun;varying vec2 vUv;varying vec3 vN;void main(){
      float v=texture2D(uMap,vUv).r;float wave=0.78+0.22*sin(vUv.x*150.0+uTime*0.7+sin(vUv.y*60.0));
      float dark=1.0-0.75*smoothstep(-0.1,0.25,dot(normalize(vN),uSun));
      float a=smoothstep(0.02,0.55,v)*wave*uOn*dark;gl_FragColor=vec4(mix(vec3(0.10,0.95,0.55),vec3(0.62,0.30,1.0),smoothstep(0.22,0.8,v))*a,1.0);}`});
  scene.add(new Mesh(new SphereGeometry(1.016,128,96),auroraMaterial));
  function setAurora(grid){
    if(!grid){auroraMaterial.uniforms.uOn.value=0;dirty=true;return;}
    const data=new Uint8Array(360*181);
    for(const [lon,lat,value] of grid) data[(lat+90)*360+(lon+180)%360]=Math.min(255,value*3.4);
    const texture=new DataTexture(data,360,181,RedFormat);texture.magFilter=texture.minFilter=LinearFilter;texture.wrapS=RepeatWrapping;texture.needsUpdate=true;
    auroraMaterial.uniforms.uMap.value=texture;auroraMaterial.uniforms.uOn.value=.95;dirty=true;
  }
  function setToday(url){
    return new Promise((resolve,reject)=>{
      if(!url){earth.uniforms.uTodayMix.value=0;dirty=true;resolve();return;}
      const t=loader.load(url,()=>{earth.uniforms.uToday.value=t;earth.uniforms.uTodayMix.value=1;dirty=true;resolve();},undefined,reject);
      t.colorSpace=NoColorSpace;t.wrapS=RepeatWrapping;
    });
  }

  /* Event beams and ripples */
  const beamMaterial=new ShaderMaterial({transparent:true,depthWrite:false,blending:AdditiveBlending,side:DoubleSide,uniforms:{uTime:uniforms.time,uZoom:{value:1}},
    vertexShader:`attribute vec3 iPos;attribute vec3 iColor;attribute vec4 iData;uniform float uTime,uZoom;varying float vY;varying vec3 vColor;varying float vHot;
      void main(){vec3 up=normalize(iPos);vec3 side=normalize(cross(up,abs(up.y)>0.98?vec3(1.0,0.0,0.0):vec3(0.0,1.0,0.0)));vec3 fwd=cross(side,up);
      vY=position.y+0.5;vColor=iColor;vHot=iData.z;float w=iData.y*uZoom*(1.0-vY*0.55);
      vec3 p=iPos+up*vY*iData.x*uZoom+(side*position.x+fwd*position.z)*w;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,
    fragmentShader:`varying float vY;varying vec3 vColor;varying float vHot;void main(){float a=pow(1.0-vY,1.35);gl_FragColor=vec4(mix(vColor,vec3(1.0),0.35*a+vHot*0.3)*(a*(0.72+vHot*0.5)),1.0);}`});
  const rippleMaterial=new ShaderMaterial({transparent:true,depthWrite:false,blending:AdditiveBlending,side:DoubleSide,uniforms:{uTime:uniforms.time,uZoom:beamMaterial.uniforms.uZoom,uMotion:{value:reduced.matches?0:1}},
    vertexShader:`attribute vec3 iPos;attribute vec3 iColor;attribute vec4 iData;uniform float uZoom;varying vec2 vP;varying vec3 vColor;varying vec4 vData;
      void main(){vec3 up=normalize(iPos);vec3 side=normalize(cross(up,abs(up.y)>0.98?vec3(1.0,0.0,0.0):vec3(0.0,1.0,0.0)));vec3 fwd=cross(side,up);
      vP=position.xy*2.0;vColor=iColor;vData=iData;float s=iData.w*uZoom;gl_Position=projectionMatrix*modelViewMatrix*vec4(iPos*1.0025+(side*position.x+fwd*position.y)*s,1.0);}`,
    fragmentShader:`uniform float uTime,uMotion;varying vec2 vP;varying vec3 vColor;varying vec4 vData;void main(){float r=length(vP);if(r>1.0)discard;
      float core=1.0-smoothstep(0.10,0.17,r);float t=mix(0.55,fract(uTime*0.32+vData.x*9.0),uMotion);
      float ring=(1.0-smoothstep(0.0,0.07,abs(r-t)))*(1.0-t);float hot=vData.z*(1.0-smoothstep(0.0,0.05,abs(r-0.36)));
      gl_FragColor=vec4(vColor*(core*0.95+ring*0.65+hot),1.0);}`});
  let beams=null,ripples=null,pins=[];
  const instanced=(base,list)=>{
    const g=new InstancedBufferGeometry();g.index=base.index;g.setAttribute('position',base.attributes.position);g.instanceCount=list.length;
    const p=new Float32Array(list.length*3),c=new Float32Array(list.length*3),d=new Float32Array(list.length*4);
    list.forEach((pin,i)=>{p.set(pin.vector,i*3);const k=new Color(pin.color);c.set([k.r,k.g,k.b],i*3);d.set([pin.height,.0062,pin.selected?1:0,pin.spread],i*4);});
    g.setAttribute('iPos',new InstancedBufferAttribute(p,3));g.setAttribute('iColor',new InstancedBufferAttribute(c,3));g.setAttribute('iData',new InstancedBufferAttribute(d,4));return g;
  };
  const beamBase=new CylinderGeometry(1,1,1,6,1,true), rippleBase=new PlaneGeometry(1,1);
  function setPins(list){
    pins=list.map(pin=>({...pin,vector:place(...pin.coords)}));
    for(const mesh of [beams,ripples]) if(mesh){scene.remove(mesh);mesh.geometry.dispose();}
    beams=new Mesh(instanced(beamBase,pins),beamMaterial);ripples=new Mesh(instanced(rippleBase,pins),rippleMaterial);
    for(const mesh of [ripples,beams]){mesh.frustumCulled=false;mesh.renderOrder=3;scene.add(mesh);}
    dirty=true;
  }

  /* Ribbons: orbits, routes, wakes, links between places */
  const ribbons=new Map();
  function setRibbon(id,lines){
    const old=ribbons.get(id);if(old){scene.remove(old);old.geometry.dispose();old.material.dispose();ribbons.delete(id);}
    dirty=true;
    lines=lines.filter(l=>l.points.length>1);
    if(!lines.length) return;
    const p=[],n=[],side=[],along=[],color=[],style=[],index=[];
    for(const line of lines){
      const c=new Color(line.color),count=line.points.length,base=p.length/3;
      line.points.forEach((point,i)=>{
        const a=line.points[Math.max(0,i-1)],b=line.points[Math.min(count-1,i+1)];
        for(const s of [-1,1]){p.push(...point);n.push(b[0]-a[0],b[1]-a[1],b[2]-a[2]);side.push(s);along.push(i/(count-1));color.push(c.r,c.g,c.b);style.push(line.width||1.5,line.flow||0,line.opacity??.8,line.fade||0);}
        if(i<count-1){const k=base+i*2;index.push(k,k+1,k+2,k+1,k+3,k+2);}
      });
    }
    const g=new BufferGeometry();
    for(const [name,data,size] of [['position',p,3],['aNext',n,3],['aSide',side,1],['aAlong',along,1],['aColor',color,3],['aStyle',style,4]]) g.setAttribute(name,new BufferAttribute(new Float32Array(data),size));
    g.setIndex(index);
    const mesh=new Mesh(g,new ShaderMaterial({transparent:true,depthWrite:false,side:DoubleSide,blending:AdditiveBlending,uniforms:{uTime:uniforms.time,uView:uniforms.viewport,uPixel:uniforms.pixel},
      vertexShader:`attribute vec3 aNext;attribute float aSide,aAlong;attribute vec3 aColor;attribute vec4 aStyle;uniform vec2 uView;uniform float uPixel;varying float vAlong,vSide;varying vec3 vColor;varying vec4 vStyle;
        void main(){vec4 a=projectionMatrix*modelViewMatrix*vec4(position,1.0);vec4 b=projectionMatrix*modelViewMatrix*vec4(position+aNext*0.05,1.0);
        vec2 d=(b.xy/b.w-a.xy/a.w)*uView;d=dot(d,d)>1e-9?normalize(d):vec2(1.0,0.0);
        a.xy+=vec2(-d.y,d.x)*aSide*aStyle.x*uPixel/uView*a.w;gl_Position=a;vAlong=aAlong;vSide=aSide;vColor=aColor;vStyle=aStyle;}`,
      fragmentShader:`uniform float uTime;varying float vAlong,vSide;varying vec3 vColor;varying vec4 vStyle;void main(){
        float a=vStyle.z*(1.0-smoothstep(0.45,1.0,abs(vSide)));
        if(vStyle.y>0.0){float f=fract(vAlong*vStyle.y-uTime*0.35);a*=0.28+0.72*smoothstep(0.55,1.0,f);}
        if(vStyle.w>0.0) a*=pow(vAlong,1.4);
        gl_FragColor=vec4(vColor*a,1.0);}`}));
    mesh.frustumCulled=false;mesh.renderOrder=2;ribbons.set(id,mesh);scene.add(mesh);
  }

  /* Moving craft */
  const layers=new Map();
  function addTraffic(id,{icon,capacity=30000,near=17,far=4,opacity=.95,farOpacity=opacity,dotBelow=5}){
    const make=size=>{const a=new BufferAttribute(new Float32Array(capacity*size),size);a.setUsage(DynamicDrawUsage);return a;};
    const g=new BufferGeometry(),position=make(3),vel=make(3),time=make(1),dir=make(3),color=make(3),size=make(1);
    for(const [name,attribute] of Object.entries({position,aVel:vel,aTime:time,aDir:dir,aColor:color,aSize:size})) g.setAttribute(name,attribute);
    g.setDrawRange(0,0);
    const material=new ShaderMaterial({transparent:true,depthWrite:false,blending:NormalBlending,vertexShader:trafficVertex,fragmentShader:trafficFragment,
      uniforms:{uTime:uniforms.time,uScale:{value:1},uAspect:uniforms.aspect,uEye:uniforms.eye,uIcon:{value:iconTexture(icons[icon])},uOpacity:{value:opacity},uDotBelow:{value:dotBelow}}});
    const mesh=new Points(g,material);mesh.frustumCulled=false;mesh.renderOrder=4;scene.add(mesh);
    const layer={
      id,count:0,visible:true,
      begin(count){layer.count=Math.min(count,capacity);g.setDrawRange(0,layer.count);},
      motion(i,p,v,at,d){position.setXYZ(i,...p);vel.setXYZ(i,...v);time.setX(i,at);if(d) dir.setXYZ(i,...d);},
      paint(i,rgb,scale){color.setXYZ(i,...rgb);size.setX(i,scale);},
      show(i,scale){size.setX(i,scale);},
      flush(...names){dirty=true;for(const name of names.length?names:['position','aVel','aTime','aDir','aColor','aSize']) g.attributes[name].needsUpdate=true;},
      flushRange(start,count){
        for(const [name,k] of [['position',3],['aVel',3],['aTime',1]]){const a=g.attributes[name];a.addUpdateRange(start*k,count*k);a.needsUpdate=true;}
      },
      setVisible(on){layer.visible=on;mesh.visible=on;dirty=true;},
      positionOf(i,t=clock()){const dt=t-time.getX(i);return [position.getX(i)+vel.getX(i)*dt,position.getY(i)+vel.getY(i)*dt,position.getZ(i)+vel.getZ(i)*dt];},
      shown:i=>size.getX(i)>0,
      zoom(z){const px=(far+(near-far)*z);material.uniforms.uScale.value=px*dpr;material.uniforms.uOpacity.value=farOpacity+(opacity-farOpacity)*z;material.uniforms.uDotBelow.value=dotBelow*dpr;},
      reach:()=>Math.max(9,(far+(near-far)*closeness())*.7)
    };
    layers.set(id,layer);return layer;
  }

  /* Camera */
  const closeness=()=>clamp(1-(view.dist-1.12)/2.5,0,1)**1.7;
  const matrix=new Matrix4();
  function aim(){
    const p=place(view.lon,view.lat,view.dist);
    camera.position.set(...p);camera.up.set(0,1,0);camera.lookAt(0,0,0);
    const [sx,sy]=view.shift;
    camera.setViewOffset(width,height,-sx*width,-sy*height,width,height);
    camera.updateMatrixWorld();matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    uniforms.eye.value.copy(camera.position);
    const zoom=closeness();
    for(const layer of layers.values()) layer.zoom(zoom);
    beamMaterial.uniforms.uZoom.value=clamp((view.dist-1)/2.4,.05,1.15);
    borders.material.opacity=.2+.25*zoom;
  }
  function project([x,y,z]){
    const e=matrix.elements,w=e[3]*x+e[7]*y+e[11]*z+e[15];
    if(w<=0) return null;
    return {x:((e[0]*x+e[4]*y+e[8]*z+e[12])/w*.5+.5)*width,y:(.5-(e[1]*x+e[5]*y+e[9]*z+e[13])/w*.5)*height,hidden:occluded(x,y,z)};
  }
  function occluded(x,y,z){
    const c=camera.position,dx=x-c.x,dy=y-c.y,dz=z-c.z,l=dx*dx+dy*dy+dz*dz,t=-(c.x*dx+c.y*dy+c.z*dz)/l;
    if(t<=0||t>=1) return false;
    const a=c.x+dx*t,b=c.y+dy*t,d=c.z+dz*t;return a*a+b*b+d*d<.998;
  }
  function surfaceAt(px,py){
    const v=new Vector3(px/width*2-1,1-py/height*2,.5).unproject(camera).sub(camera.position).normalize();
    const c=camera.position,b=c.dot(v),q=b*b-(c.lengthSq()-1);
    if(q<0) return null;
    const t=-b-Math.sqrt(q);return t>0?unplace([c.x+v.x*t,c.y+v.y*t,c.z+v.z*t]):null;
  }
  function pick(px,py){
    let best=null,score=Infinity;
    pins.forEach((pin,index)=>{
      const base=project(pin.vector),k=1+pin.height*beamMaterial.uniforms.uZoom.value,top=project(pin.vector.map(v=>v*k));
      if(!base||base.hidden) return;
      const vx=(top?.x??base.x)-base.x,vy=(top?.y??base.y)-base.y,l=vx*vx+vy*vy||1,t=clamp(((px-base.x)*vx+(py-base.y)*vy)/l,0,1);
      const d=Math.hypot(px-base.x-vx*t,py-base.y-vy*t)-2;
      if(d<11&&d<score){score=d;best={type:'pin',index,pin};}
    });
    const t=clock();
    for(const layer of layers.values()){
      if(!layer.visible) continue;
      const reach=layer.reach();
      for(let i=0;i<layer.count;i++){
        if(!layer.shown(i)) continue;
        const p=layer.positionOf(i,t),e=matrix.elements,w=e[3]*p[0]+e[7]*p[1]+e[11]*p[2]+e[15];
        if(w<=0) continue;
        const x=((e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12])/w*.5+.5)*width-px;
        if(x>reach||x<-reach) continue;
        const y=(.5-(e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13])/w*.5)*height-py,d=Math.hypot(x,y);
        if(d<reach&&d+1<score&&!occluded(...p)){score=d+1;best={type:layer.id,index:i};}
      }
    }
    return best;
  }

  function resize(){
    const box=canvas.parentElement.getBoundingClientRect();width=Math.max(1,box.width);height=Math.max(1,box.height);
    dpr=Math.min(devicePixelRatio||1,width<700?2:1.75);renderer.setPixelRatio(dpr);renderer.setSize(width,height,false);
    camera.aspect=width/height;camera.fov=width<height?46:34;camera.updateProjectionMatrix();
    uniforms.pixel.value=dpr;uniforms.aspect.value=camera.aspect;uniforms.viewport.value.set(width*dpr,height*dpr);dirty=true;
  }
  new ResizeObserver(resize).observe(canvas.parentElement);
  const minDist=1.12,maxDist=7.5;
  const touch=()=>{view.idle=false;view.follow=null;flight=null;onMove();};
  const pointers=new Map();let moved=0,pinch=0,hoverAt=0,velocity=[0,0],lastDrag=0;
  const local=e=>{const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top];};
  canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,local(e));if(pointers.size===1)moved=0;velocity=[0,0];pinch=0;view.toLon=view.lon;view.toLat=view.lat;canvas.classList.add('dragging');});
  canvas.addEventListener('pointermove',e=>{
    const now=local(e),before=pointers.get(e.pointerId);
    if(!before){
      if(e.pointerType==='mouse'&&performance.now()-hoverAt>50){hoverAt=performance.now();onHover(pick(...now),now);}
      return;
    }
    pointers.set(e.pointerId,now);
    if(pointers.size===2){
      const [a,b]=[...pointers.values()],gap=Math.hypot(a[0]-b[0],a[1]-b[1]);
      if(pinch) {view.toDist=clamp(1+(view.toDist-1)*pinch/gap,minDist,maxDist);touch();}
      pinch=gap;moved=99;return;
    }
    const dx=now[0]-before[0],dy=now[1]-before[1];moved+=Math.hypot(dx,dy);
    if(moved<5) return;
    const k=Math.min(.42,(view.dist-1)*.155)*(700/Math.min(width,height))**.6/Math.max(.35,Math.cos(view.lat*rad)*.5+.5);
    velocity=[-dx*k,dy*k];lastDrag=performance.now();
    view.toLon-=dx*k;view.toLat=clamp(view.toLat+dy*k,-86,86);view.lon=view.toLon;view.lat=view.toLat;touch();onHover(null);
  });
  const release=e=>{
    if(!pointers.delete(e.pointerId)) return;
    if(!pointers.size) canvas.classList.remove('dragging');
    if(e.type==='pointerup'&&moved<5&&!pointers.size){
      const p=local(e),hit=pick(...p);
      if(hit) onPick(hit);else onSurface(surfaceAt(...p));
    }else if(moved>=5&&!reduced.matches&&performance.now()-lastDrag<60){view.toLon+=velocity[0]*9;view.toLat=clamp(view.toLat+velocity[1]*9,-86,86);}
    pinch=0;
  };
  canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);canvas.addEventListener('pointerleave',()=>onHover(null));
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();const follow=view.follow;const step=clamp(e.deltaY*(e.deltaMode?16:1),-160,160);
    const anchor=surfaceAt(...local(e)),before=view.toDist;
    view.toDist=clamp(1+(view.toDist-1)*Math.exp(step*.0016),minDist,maxDist);touch();view.follow=follow;
    if(anchor&&!follow&&view.toDist<before){const pull=(1-(view.toDist-1)/(before-1))*.8;view.toLon+=wrap(anchor[0]-view.toLon)*pull;view.toLat+=(anchor[1]-view.toLat)*pull;}
  },{passive:false});
  canvas.addEventListener('keydown',e=>{
    const k=clamp((view.dist-1)*5,1,14),move={ArrowLeft:[-k,0],ArrowRight:[k,0],ArrowUp:[0,k],ArrowDown:[0,-k]}[e.key];
    if(move){touch();view.toLon+=move[0];view.toLat=clamp(view.toLat+move[1],-86,86);e.preventDefault();}
    else if(e.key==='+'||e.key==='=') zoomBy(1.3);else if(e.key==='-') zoomBy(1/1.3);
  });
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();stopped=true;});
  canvas.addEventListener('webglcontextrestored',()=>{stopped=false;dirty=true;});

  function zoomBy(k){const follow=view.follow;touch();view.follow=follow;view.toDist=clamp(1+(view.toDist-1)/k,minDist,maxDist);}
  function fly(coords,{dist,instant=false}={}){
    view.idle=false;view.follow=null;
    const lon=view.lon+wrap(coords[0]-view.lon),lat=clamp(coords[1],-86,86),to=dist??view.toDist;
    if(instant||reduced.matches){Object.assign(view,{lon,lat,dist:to,toLon:lon,toLat:lat,toDist:to});flight=null;return;}
    const far=Math.hypot(lon-view.lon,lat-view.lat);
    flight={t:0,length:clamp(.7+far/90,.7,2.1),lon:view.lon,lat:view.lat,dist:view.dist,toLon:lon,toLat:lat,toDist:to,hop:Math.min(1.1,far/100)};
  }
  function follow(getter){view.follow=getter;view.idle=false;}

  function frame(now){
    requestAnimationFrame(frame);
    if(stopped||document.hidden) {last=now;return;}
    const dt=Math.min(.1,(now-last)/1000);
    const active=flight||pointers.size||dirty||Math.abs(view.toLon-view.lon)+Math.abs(view.toLat-view.lat)>.002||Math.abs(view.toDist-view.dist)>.0005;
    if(!active&&now-last<30) return;
    last=now;dirty=false;
    if(flight){
      flight.t=Math.min(1,flight.t+dt/flight.length);
      const s=flight.t<.5?4*flight.t**3:1-(-2*flight.t+2)**3/2;
      if(view.follow){const g=view.follow();if(g){flight.toLon=flight.lon+wrap(g[0]-flight.lon);flight.toLat=clamp(g[1],-86,86);}}
      view.lon=flight.lon+(flight.toLon-flight.lon)*s;view.lat=flight.lat+(flight.toLat-flight.lat)*s;
      view.dist=flight.dist+(flight.toDist-flight.dist)*s+Math.sin(s*Math.PI)*flight.hop;
      Object.assign(view,{toLon:view.lon,toLat:view.lat,toDist:view.dist});
      if(flight.t>=1){view.toDist=view.dist=flight.toDist;flight=null;}
    }else{
      if(view.follow){const g=view.follow();if(g){view.toLon=view.lon+wrap(g[0]-view.lon);view.toLat=clamp(g[1],-86,86);}}
      else if(view.idle&&!reduced.matches) view.toLon+=dt*1.1;
      const ease=1-Math.exp(-dt*9);
      view.lon+=(view.toLon-view.lon)*ease;view.lat+=(view.toLat-view.lat)*ease;view.dist+=(view.toDist-view.dist)*ease;
    }
    const slide=1-Math.exp(-dt*7);
    for(const i of [0,1]){const gap=view.toShift[i]-view.shift[i];view.shift[i]+=Math.abs(gap)<.0005?gap:gap*slide;if(Math.abs(gap)>.0005)dirty=true;}
    uniforms.time.value=clock();
    aim();onFrame(uniforms.time.value,dt);
    renderer.render(scene,camera);
  }
  const setSun=()=>uniforms.sun.value.set(...place(...sunPoint()));
  setSun();setInterval(()=>{setSun();dirty=true;},30000);
  resize();aim();requestAnimationFrame(frame);

  return {
    addTraffic,setPins,setRibbon,setCountries,countryAt,setAurora,setToday,project,pick,clock,fly,follow,zoomBy,surfaceAt,
    get view(){return {lon:wrap(view.lon),lat:view.lat,dist:view.dist,idle:view.idle};},
    set rest(on){view.idle=on;},
    shift(x,y){view.toShift=[x,y];dirty=true;},
    borders(on){borders.visible=on;dirty=true;},
    night(on){earth.uniforms.uNight.value=on?1:0;dirty=true;},
    pins:()=>pins,draw(){dirty=true;},
    colour:hex=>{const c=new Color(hex);return [c.r,c.g,c.b];}
  };
}
