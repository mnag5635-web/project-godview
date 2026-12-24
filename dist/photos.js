// Pictures of each craft: the exact airframe where Planespotters has it, otherwise its type from Wikipedia.
const planePages={
  A19N:'Airbus A320neo family',A20N:'Airbus A320neo family',A21N:'Airbus A321neo',A318:'Airbus A318',A319:'Airbus A319',A320:'Airbus A320',A321:'Airbus A321',
  A332:'Airbus A330',A333:'Airbus A330',A338:'Airbus A330neo',A339:'Airbus A330neo',A343:'Airbus A340',A346:'Airbus A340',A359:'Airbus A350',A35K:'Airbus A350',A388:'Airbus A380',A306:'Airbus A300',
  B737:'Boeing 737 Next Generation',B738:'Boeing 737 Next Generation',B739:'Boeing 737 Next Generation',B38M:'Boeing 737 MAX',B39M:'Boeing 737 MAX',B37M:'Boeing 737 MAX',B733:'Boeing 737 Classic',B734:'Boeing 737 Classic',
  B744:'Boeing 747-400',B748:'Boeing 747-8',B752:'Boeing 757',B753:'Boeing 757',B762:'Boeing 767',B763:'Boeing 767',B764:'Boeing 767',B772:'Boeing 777',B77L:'Boeing 777',B77W:'Boeing 777',B788:'Boeing 787 Dreamliner',B789:'Boeing 787 Dreamliner',B78X:'Boeing 787 Dreamliner',
  BCS1:'Airbus A220',BCS3:'Airbus A220',E170:'Embraer E-Jet family',E75L:'Embraer E-Jet family',E75S:'Embraer E-Jet family',E190:'Embraer E-Jet family',E195:'Embraer E-Jet family',E290:'Embraer E-Jet E2 family',E295:'Embraer E-Jet E2 family',E145:'Embraer ERJ family',
  CRJ2:'Bombardier CRJ100/200',CRJ7:'Bombardier CRJ700 series',CRJ9:'Bombardier CRJ700 series',CRJX:'Bombardier CRJ700 series',AT72:'ATR 72',AT75:'ATR 72',AT76:'ATR 72',AT45:'ATR 42',DH8D:'De Havilland Canada Dash 8',DH8A:'De Havilland Canada Dash 8',
  MD11:'McDonnell Douglas MD-11',SU95:'Sukhoi Superjet 100',C919:'Comac C919',AJ27:'Comac C909',
  C172:'Cessna 172',C152:'Cessna 152',C182:'Cessna 182 Skylane',C208:'Cessna 208 Caravan',P28A:'Piper PA-28 Cherokee',SR22:'Cirrus SR22',SR20:'Cirrus SR20',DA40:'Diamond DA40 Diamond Star',DA42:'Diamond DA42 Twin Star',PC12:'Pilatus PC-12',PC24:'Pilatus PC-24',BE20:'Beechcraft Super King Air',B350:'Beechcraft Super King Air',BE36:'Beechcraft Bonanza',
  GLF5:'Gulfstream V',GLF6:'Gulfstream G650',GLF4:'Gulfstream IV',GLEX:'Bombardier Global Express',GL7T:'Bombardier Global 7500',CL35:'Bombardier Challenger 300',CL60:'Bombardier Challenger 600 series',E55P:'Embraer Phenom 300',E50P:'Embraer Phenom 100',C56X:'Cessna Citation Excel',C68A:'Cessna Citation Latitude',C25B:'Cessna CitationJet/M2',F2TH:'Dassault Falcon 2000',FA7X:'Dassault Falcon 7X',H25B:'British Aerospace 125',LJ45:'Learjet 45',
  EC35:'Eurocopter EC135',EC45:'Eurocopter EC145',AS50:'Eurocopter AS350 Écureuil',A139:'AgustaWestland AW139',R44:'Robinson R44',R22:'Robinson R22',R66:'Robinson R66',B06:'Bell 206',B407:'Bell 407',S76:'Sikorsky S-76',S92:'Sikorsky S-92',H60:'Sikorsky UH-60 Black Hawk',H47:'Boeing CH-47 Chinook',
  C17:'Boeing C-17 Globemaster III',C130:'Lockheed C-130 Hercules',C30J:'Lockheed Martin C-130J Super Hercules',K35R:'Boeing KC-135 Stratotanker',A400:'Airbus A400M Atlas',P8:'Boeing P-8 Poseidon',E3TF:'Boeing E-3 Sentry',C5M:'Lockheed C-5 Galaxy',V22:'Bell Boeing V-22 Osprey',F16:'General Dynamics F-16 Fighting Falcon',EUFI:'Eurofighter Typhoon',F35:'Lockheed Martin F-35 Lightning II',B52:'Boeing B-52 Stratofortress',TEX2:'Beechcraft T-6 Texan II',Q4:'Northrop Grumman RQ-4 Global Hawk'
};
const planeFallback={airliner:'Airliner',cargo:'Cargo aircraft',business:'Business jet',light:'Light aircraft',heli:'Helicopter',military:'Military aircraft',other:'Aircraft'};
const shipPages={cargo:'Container ship',tanker:'Oil tanker',passenger:'Cruise ship',fishing:'Fishing vessel',service:'Anchor handling tug supply vessel',leisure:'Sailing yacht',fast:'High-speed craft',official:'Patrol boat',other:'Ship'};
const satPages=[
  [/^ISS/,'International Space Station'],[/^(?:CSS|TIANHE|WENTIAN|MENGTIAN)/,'Tiangong space station'],[/^SHENZHOU/,'Shenzhou (spacecraft)'],[/^TIANZHOU/,'Tianzhou (spacecraft)'],[/^SOYUZ/,'Soyuz (spacecraft)'],[/^PROGRESS/,'Progress (spacecraft)'],[/DRAGON/,'SpaceX Dragon 2'],[/^CYGNUS/,'Cygnus (spacecraft)'],
  [/^STARLINK/,'Starlink'],[/^ONEWEB/,'Eutelsat OneWeb'],[/^(?:KUIPER|LEO-|AMAZON)/,'Amazon Leo'],[/^(?:NAVSTAR|GPS)/,'GPS satellite blocks'],[/^(?:GSAT0|GALILEO)/,'Galileo (satellite navigation)'],[/^BEIDOU/,'BeiDou'],[/GLONASS|^COSMOS.*\(\d{3}K?\)/,'GLONASS'],[/^GOES/,'GOES-16'],[/^METEOSAT|^MTG/,'Meteosat'],[/^METOP/,'MetOp'],[/^NOAA/,'NOAA-20'],[/^HIMAWARI/,'Himawari 8'],
  [/^(?:HST|HUBBLE)/,'Hubble Space Telescope'],[/^IRIDIUM/,'Iridium satellite constellation'],[/^SENTINEL/,'Copernicus Programme'],[/^LANDSAT/,'Landsat 9'],[/^(?:FLOCK|DOVE|SKYSAT|PELICAN|TANAGER)/,'Planet Labs'],[/^ICEYE/,'ICEYE'],[/^TERRA$/,'Terra (satellite)'],[/^AQUA$/,'Aqua (satellite)'],[/^TDRS/,'Tracking and data relay satellite'],[/^O3B/,'O3b mPOWER'],[/^YAOGAN/,'Yaogan']
];
const satFallback={navigation:'GPS satellite blocks',weather:'Weather satellite',earth:'Earth observation satellite',comms:'Communications satellite',broadband:'Communications satellite',science:'Space telescope',military:'Reconnaissance satellite',station:'Space station',starlink:'Starlink',other:'CubeSat'};

export function photoPage(item){
  if(item.layer==='aircraft') return planePages[item.type]||planeFallback[item.kind]||'Aircraft';
  if(item.layer==='cruises') return 'Cruise ship';
  if(item.layer==='ships') return shipPages[item.kind]||'Ship';
  return satPages.find(([rule])=>rule.test(item.name))?.[1]||satFallback[item.kind]||'Satellite';
}
const seen=new Map();
async function wiki(title){
  if(!seen.has(title)) seen.set(title,fetch('https://en.wikipedia.org/api/rest_v1/page/summary/'+encodeURIComponent(title.replace(/ /g,'_')),{signal:AbortSignal.timeout(8000)})
    .then(r=>r.ok?r.json():Promise.reject(Error('No page'))).then(d=>({src:d.originalimage&&d.originalimage.width<=1000?d.originalimage.source:d.thumbnail?.source,title:d.title,about:d.extract,url:d.content_urls?.desktop?.page}))
    .catch(()=>{seen.delete(title);return null;}));
  return seen.get(title);
}
// A ship's IMO number never changes, so the page that carries it is about this very ship.
async function shipPage(item){
  if(!item.imo) return null;
  const query=new URLSearchParams({action:'query',format:'json',origin:'*',generator:'search',gsrlimit:'6',gsrsearch:'insource:"'+item.imo+'"',prop:'pageimages|extracts|info',inprop:'url',exintro:'1',explaintext:'1',exlimit:'max',pithumbsize:'800'});
  try{
    const data=await (await fetch('https://en.wikipedia.org/w/api.php?'+query,{signal:AbortSignal.timeout(8000)})).json();
    const page=Object.values(data.query?.pages||{}).sort((a,b)=>a.index-b.index).find(p=>p.title.toLowerCase().includes(item.name.toLowerCase()));
    return page?.thumbnail?{src:page.thumbnail.source,title:page.title,about:page.extract,url:page.fullurl}:null;
  }catch{return null;}
}
export async function photoFor(item){
  const page=wiki(photoPage(item));
  if(item.layer==='aircraft'){
    try{
      const data=await (await fetch('https://api.planespotters.net/pub/photos/hex/'+encodeURIComponent(item.hex),{signal:AbortSignal.timeout(7000)})).json();
      const photo=data.photos?.[0];
      if(photo) return {src:(photo.thumbnail_large||photo.thumbnail).src,exact:true,credit:'© '+photo.photographer+', Planespotters.net',url:photo.link,about:(await page)?.about,aboutUrl:(await page)?.url,aboutTitle:(await page)?.title};
    }catch{}
  }
  const own=item.layer==='cruises'?await shipPage(item):null, found=own||await page, exact=Boolean(own);
  return found&&{src:found.src,exact,credit:found.title+', Wikipedia',url:found.url,about:found.about,aboutUrl:found.url,aboutTitle:found.title};
}
