const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};

function decode(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(entity,key)=>{
    if(key[0]!=='#') return entities[key.toLowerCase()]??entity;
    const hex=key[1].toLowerCase()==='x';
    const code=Number.parseInt(key.slice(hex?2:1),hex?16:10);
    return code>=0&&code<=0x10ffff?String.fromCodePoint(code):'';
  });
}

function element(xml,name) {
  const match=new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+name+'\\s*>','i').exec(xml);
  return decode((match?.[1]||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')).trim();
}

export function rssArticles(xml) {
  if(!/<rss(?:\s|>)/i.test(xml)||!/<channel(?:\s|>)/i.test(xml)) throw Error('Expected RSS channel');
  return {
    articles:Array.from(xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item\s*>/gi),([,item])=>({
      title:element(item,'title').replace(/<[^>]*>/g,'').trim(),
      url:element(item,'link'),
      published:element(item,'pubDate'),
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

export const countryMentions=[
  ['United States',-98.5,38.6,/\b(?:United States|U\.S\.|America)\b/i],['Canada',-106,56],['Mexico',-102,23],['Cuba',-79.4,22],['Haiti',-72.7,19],['Brazil',-53,-10],['Colombia',-73,4],['Venezuela',-66,7],['Argentina',-64,-34],['Chile',-71,-31],['Peru',-75,-10],['Ecuador',-78,-1],['Panama',-80,8.6],['Greenland',-42,73],['United Kingdom',-3,54,/\b(?:United Kingdom|UK|Britain|British government)\b/],['France',2,46.6],['Spain',-4,40],['Germany',10.4,51.1],['Italy',12.6,42.5],['Poland',19.4,52],['Iceland',-19,64.8],['Norway',9,62],['Sweden',15,62],['Finland',26,64],['Ukraine',31.4,49],['Russia',96,60],['Turkey',35,39,/\b(?:Turkey|Türkiye)\b/],['Greece',23,39],['Serbia',21,44,/\bSerbi(?:a|an)\b/i],['Belgium',4.5,50.5,/\bBelg(?:ium|ian)\b/i],['Eritrea',39,15],['Maldives',73.2,3.5],['Czech Republic',15.5,49.8,/\b(?:Czechia|Czech Republic|Czech government)\b/i],['Egypt',30.8,26.6],['Sudan',30,16],['South Sudan',30,7.5],['Ethiopia',40.5,9],['Kenya',38,0.5],['Somalia',46,5],['Nigeria',8.4,9.8],['South Africa',25,-29],['Senegal',-14.5,14.5],['Democratic Republic of the Congo',23,-3,/\b(?:DR Congo|Democratic Republic of the Congo)\b/i],['Iran',53,32],['Iraq',44,33],['Syria',38,35],['Israel',35,31.5],['Lebanon',35.8,33.9],['Saudi Arabia',45,24],['Qatar',51.2,25.4],['Yemen',47,15.5],['Oman',56,21],['Afghanistan',66,34],['Pakistan',70,30],['India',79,22],['Bangladesh',90,24],['Sri Lanka',80.7,7.7],['Nepal',84,28],['China',104,35],['Taiwan',121,23.8],['North Korea',127,40],['South Korea',128,36],['Japan',137,37],['Myanmar',96,21],['Thailand',101,15],['Vietnam',107,16],['Cambodia',105,12.5],['Malaysia',102,4.5],['Philippines',123,12],['Indonesia',118,-2],['Australia',134,-25],['New Zealand',172,-42],['Tonga',-175,-21],['Fiji',178,-17.8]
].map(([label,lon,lat,pattern])=>({label,coords:[lon,lat],match:pattern||new RegExp('\\b'+label+'\\b','i')}));

export function headlineLocation(title,cities){
  const cityHits=cities.filter(p=>p.match.test(title));
  if(cityHits.length===1) return cityHits[0];
  if(cityHits.length>1) return null;
  let countries=countryMentions.filter(p=>p.match.test(title));
  if(countries.some(p=>p.label==='South Sudan')) countries=countries.filter(p=>p.label!=='Sudan');
  return countries.length===1?countries[0]:null;
}
