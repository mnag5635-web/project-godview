import { readFile, writeFile } from 'node:fs/promises';

// Builds one HTML file with every module, picture and font inside it.
const read=(path,type='utf8')=>readFile(new URL('./dist/'+path,import.meta.url),type);
const dataUri=async(path,mime)=>`data:${mime};base64,`+(await read(path,null)).toString('base64');
const order=['config.js','vendor/three.js','vendor/satellite.js','vendor/mvt.js','cases.js','news.js','feeds.js','planet.js','traffic.js','photos.js','fleet.js','app.js'];
const modules=Object.fromEntries(await Promise.all(order.map(async path=>[path,await read(path)])));
for(const [path,code] of Object.entries(modules)) for(const [,from] of code.matchAll(/^(?:import|\}) .*?from '\.\/([^']+)'/gm)) if(!order.includes(from)||order.indexOf(from)>=order.indexOf(path)) throw Error(path+' needs '+from+' earlier in the bundle order');
const assets={countries:JSON.parse(await read('assets/countries.json'))};
for(const name of ['earth.webp','lights.webp','relief.webp']) assets[name]=await dataUri('assets/'+name,'image/webp');
let css=await read('styles.css');
for(const name of ['saira','marcellus']) css=css.replace(`assets/fonts/${name}.woff2`,await dataUri(`assets/fonts/${name}.woff2`,'font/woff2'));
const safe=value=>JSON.stringify(value).replace(/</g,'\\u003c');
const boot=`globalThis.GODVIEW_ASSETS=${safe(assets)};
const modules=${safe(modules)},urls={};
for(const [path,code] of Object.entries(modules)){
  const linked=code.replace(/(from\\s*')\\.\\/([^']+)'/g,(all,start,name)=>urls[name]?start+urls[name]+"'":all).replaceAll('import.meta.url','document.baseURI');
  urls[path]=URL.createObjectURL(new Blob([linked],{type:'text/javascript'}));
}
import(urls['app.js']);`;
const html=(await read('index.html')).replace('<link rel="stylesheet" href="styles.css">',()=>'<style>\n'+css+'\n</style>')
  .replace('<script type="module" src="app.js"></script>','').replace('</body>',()=>'<script>\n'+boot+'\n</script>\n</body>');
await writeFile(process.argv[2]||'Project_Godview.html',html);
