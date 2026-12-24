const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};

function decode(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(entity,key)=>{
    if(key[0]!=='#') return entities[key.toLowerCase()]??entity;
    const hex=key[1].toLowerCase()==='x';
    const code=Number.parseInt(key.slice(hex?2:1),hex?16:10);
    return code>=0&&code<=0x10ffff?String.fromCodePoint(code):'';
  });
}

export const decodeText=text=>decode(String(text||'')).replace(/<[^>]*>/g,'').trim();

function element(xml,name) {
  const match=new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+name+'\\s*>','i').exec(xml);
  return decode((match?.[1]||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')).trim();
}

function rssImage(item) {
  const tags=item.match(/<(?:media:(?:thumbnail|content)|enclosure)\s[^>]*>/gi)||[];
  let best=null,width=-1;
  for(const tag of tags){
    const url=decode(/\surl=["']([^"']+)["']/i.exec(tag)?.[1]||'');
    if(!/^https:\/\//i.test(url)||/\s(?:type|medium)=["'](?:video|audio)/i.test(tag)) continue;
    const size=Number(/\swidth=["'](\d+)/i.exec(tag)?.[1]||0);
    // Prefer the largest picture that is still a sensible thumbnail.
    if(size>width&&(size<=1100||!best)){best=url;width=size;}
  }
  return best;
}

export function rssArticles(xml) {
  if(!/<(?:rss|rdf:RDF)(?:\s|>)/i.test(xml)||!/<channel(?:\s|>)/i.test(xml)) throw Error('Expected RSS channel');
  return {
    articles:Array.from(xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item\s*>/gi),([,item])=>({
      title:element(item,'title').replace(/<[^>]*>/g,'').trim(),
      url:element(item,'link'),
      published:element(item,'pubDate')||element(item,'dc:date'),
      image:rssImage(item),
      geo:element(item,'georss:point'), country:element(item,'gdacs:country'),
      alertLevel:element(item,'gdacs:alertlevel'), eventType:element(item,'gdacs:eventtype')
    })).filter(a=>a.title&&/^https?:\/\//i.test(a.url)&&Number.isFinite(Date.parse(a.published))).slice(0,100)
  };
}

const topicRules=[
  ['cyber',/\b(?:ransomware|data breaches?|cyberattacks?|cyber[ -]attacks?|cyber(?:security)? breach(?:es)?|hacked|malware)\b/i],
  ['nature',/\b(?:earthquakes?|earth tremor|wildfires?|volcanic eruption|volcano erupts|tsunamis?|(?<!election )landslides?)\b/i],
  ['weather',/\b(?:hurricanes?|cyclones?|typhoons?|blizzards?|tornadoe?s?|flooding|heatwave|winter storm)\b/i],
  ['geopolitics',/\b(?:ceasefires?|sanctions|elections?|air[ -]?strikes?|peace talks|military|government shutdown|G20|prime minister resigns|under siege|invasion|diplomatic)\b/i],
  ['economy',/\b(?:central banks?|interest rates?|tariffs?|recession|inflation|oil prices?|stock markets?)\b/i],
  ['transport',/\b(?:passenger jet|plane crash|train crash|flight cancellation|port strike|shipping disruption)\b/i],
  ['infrastructure',/\b(?:power outage|internet outage|undersea cable|blackouts?|power grid|dam breach)\b/i]
];

export const classifyHeadline=(headline,fallback='news')=>topicRules.find(([,pattern])=>pattern.test(headline))?.[0]??fallback;

const demonyms={
  Canada:['Canadian'],Mexico:['Mexican'],Cuba:['Cuban'],Haiti:['Haitian'],Brazil:['Brazilian'],Colombia:['Colombian'],Venezuela:['Venezuelan'],Argentina:['Argentine','Argentinian'],Chile:['Chilean'],Peru:['Peruvian'],Ecuador:['Ecuadorian'],
  France:['French'],Spain:['Spanish'],Germany:['German'],Italy:['Italian'],Norway:['Norwegian'],Sweden:['Swedish'],Finland:['Finnish'],Ukraine:['Ukrainian'],Russia:['Russian','Kremlin'],Greece:['Greek'],Egypt:['Egyptian'],Sudan:['Sudanese'],
  Ethiopia:['Ethiopian'],Kenya:['Kenyan'],Somalia:['Somali'],Nigeria:['Nigerian'],Iran:['Iranian'],Iraq:['Iraqi'],Syria:['Syrian'],Israel:['Israeli'],Lebanon:['Lebanese'],'Saudi Arabia':['Saudi'],Yemen:['Yemeni','Houthis?'],Afghanistan:['Afghan','Taliban'],
  Pakistan:['Pakistani'],India:['Indian(?! Ocean)'],Bangladesh:['Bangladeshi'],'Sri Lanka':['Sri Lankan'],Nepal:['Nepali','Nepalese'],China:['Chinese'],Taiwan:['Taiwanese'],Japan:['Japanese'],Myanmar:['Burmese'],Thailand:['Thai'],Vietnam:['Vietnamese'],
  Cambodia:['Cambodian'],Malaysia:['Malaysian'],Philippines:['Philippine','Filipino'],Indonesia:['Indonesian'],Australia:['Australian'],Netherlands:['Dutch'],Hungary:['Hungarian'],Romania:['Romanian'],Denmark:['Danish'],Libya:['Libyan'],Switzerland:['Swiss']
};

export const countryMentions=[
  ['United States',-98.5,38.6,/\b(?:United States|America(?!n (?:Samoa|football))|US|USA|Pentagon|White House)\b|\bU\.S\./],['Canada',-106,56],['Mexico',-102,23],['Cuba',-79.4,22],['Haiti',-72.7,19],['Brazil',-53,-10],['Colombia',-73,4],['Venezuela',-66,7],['Argentina',-64,-34],['Chile',-71,-31],['Peru',-75,-10],['Ecuador',-78,-1],['Panama',-80,8.6],['Greenland',-42,73],['United Kingdom',-3,54,/\b(?:United Kingdom|UK|Britain|British government)\b/],['France',2,46.6],['Spain',-4,40],['Germany',10.4,51.1],['Italy',12.6,42.5],['Poland',19.4,52],['Iceland',-19,64.8],['Norway',9,62],['Sweden',15,62],['Finland',26,64],['Ukraine',31.4,49],['Russia',96,60],['Turkey',35,39,/\b(?:Turkey|Türkiye)\b/],['Greece',23,39],['Serbia',21,44,/\bSerbi(?:a|an)\b/i],['Belgium',4.5,50.5,/\bBelg(?:ium|ian)\b/i],['Eritrea',39,15],['Maldives',73.2,3.5],['Czech Republic',15.5,49.8,/\b(?:Czechia|Czech Republic|Czech government)\b/i],['Egypt',30.8,26.6],['Sudan',30,16],['South Sudan',30,7.5],['Ethiopia',40.5,9],['Kenya',38,0.5],['Somalia',46,5],['Nigeria',8.4,9.8],['South Africa',25,-29],['Senegal',-14.5,14.5],['Democratic Republic of the Congo',23,-3,/\b(?:DR Congo|Democratic Republic of the Congo)\b/i],['Iran',53,32],['Iraq',44,33],['Syria',38,35],['Israel',35,31.5],['Lebanon',35.8,33.9],['Saudi Arabia',45,24],['Qatar',51.2,25.4],['Yemen',47,15.5],['Oman',56,21],['Afghanistan',66,34],['Pakistan',70,30],['India',79,22],['Bangladesh',90,24],['Sri Lanka',80.7,7.7],['Nepal',84,28],['China',104,35],['Taiwan',121,23.8],['North Korea',127,40],['South Korea',128,36],['Japan',137,37],['Myanmar',96,21],['Thailand',101,15],['Vietnam',107,16],['Cambodia',105,12.5],['Malaysia',102,4.5],['Philippines',123,12],['Indonesia',118,-2],['Australia',134,-25],['New Zealand',172,-42],['Tonga',-175,-21],['Fiji',178,-17.8]
,['Portugal',-8,39.5],['Ireland',-8,53,/\b(?<!Northern )(?:Ireland|Irish)\b/],['Netherlands',5.3,52.2],['Switzerland',8.2,46.8],['Austria',14.5,47.5],['Hungary',19.5,47.2],['Romania',25,46],['Bulgaria',25.4,42.7],['Denmark',9.5,56],['Croatia',16,45.3],['Slovakia',19.5,48.7],['Moldova',28.5,47.2],['Belarus',28,53.7],['Lithuania',24,55.3],['Latvia',25,57],['Estonia',25.8,58.7],['Kosovo',20.9,42.6],['Albania',20,41],['Armenia',45,40.2],['Azerbaijan',47.7,40.4],['Kazakhstan',67,48],['Uzbekistan',63.5,41.5],['Kyrgyzstan',74.6,41.4],['Tajikistan',71,38.8],['Mongolia',103.8,46.8],['Jordan',36.5,31.2,/\b(?:Jordan(?:ian)?)\b(?! (?:Peterson|Bardella|Henderson))/],['Kuwait',47.7,29.3],['Bahrain',50.5,26],['United Arab Emirates',54,24,/\b(?:UAE|United Arab Emirates|Emirati)\b/],['Libya',17,27],['Tunisia',9.5,34],['Algeria',2.6,28],['Morocco',-6.5,32],['Mali',-4,17],['Niger',9,17,/\bNiger\b/],['Burkina Faso',-1.7,12.3],['Ghana',-1.2,7.9],['Ivory Coast',-5.5,7.5],['Cameroon',12.7,5.7],['Chad',18.7,15.4,/\bChad\b/],['Rwanda',30,-2],['Uganda',32.4,1.3],['Tanzania',35,-6.3],['Mozambique',35,-17],['Zambia',28,-14],['Zimbabwe',29.8,-19],['Angola',17.5,-12.3],['Namibia',17,-22],['Botswana',24,-22],['Madagascar',46.7,-19.4],['Guatemala',-90.3,15.7],['Honduras',-86.6,14.8],['Nicaragua',-85,12.9],['El Salvador',-88.9,13.7],['Costa Rica',-84,9.9],['Jamaica',-77.3,18.1],['Dominican Republic',-70.5,18.9],['Trinidad',-61.3,10.4],['Bolivia',-64.7,-16.7],['Paraguay',-58.4,-23.2],['Uruguay',-56,-32.8],['Guyana',-58.9,4.9],['Papua New Guinea',145,-6.5],['Vanuatu',167,-16],['Samoa',-172.1,-13.8],['Laos',103.8,18.2],['Brunei',114.7,4.5],['Bhutan',90.4,27.5],['Cyprus',33.2,35]
].map(([label,lon,lat,pattern])=>({label,coords:[lon,lat],match:pattern||new RegExp('\\b(?:'+[label,...(demonyms[label]||[])].join('|')+')\\b','i')}));

// Every distinct place named in a headline. A city replaces its own country.
export function headlinePlaces(title,cities){
  const found=cities.filter(p=>p.match.test(title));
  let countries=countryMentions.filter(p=>p.match.test(title));
  if(countries.some(p=>p.label==='South Sudan')) countries=countries.filter(p=>p.label!=='Sudan');
  const near=(a,b)=>Math.hypot((a.coords[0]-b.coords[0])*Math.cos(a.coords[1]*Math.PI/180),a.coords[1]-b.coords[1])<9;
  return [...found,...countries.filter(c=>!found.some(city=>near(city,c)))].slice(0,3).map(({label,coords})=>({label,coords}));
}

export function headlineLocation(title,cities){
  const cityHits=cities.filter(p=>p.match.test(title));
  if(cityHits.length===1) return cityHits[0];
  if(cityHits.length>1) return null;
  let countries=countryMentions.filter(p=>p.match.test(title));
  if(countries.some(p=>p.label==='South Sudan')) countries=countries.filter(p=>p.label!=='Sudan');
  return countries.length===1?countries[0]:null;
}
