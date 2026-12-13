import { readFile,writeFile } from 'node:fs/promises';

const read=path=>readFile(new URL('./dist/'+path,import.meta.url),'utf8');
const [html,css,land,cases,feeds,globe,app,news]=await Promise.all(
  ['index.html','styles.css','assets/land.json','cases.js','feeds.js','globe.js','app.js','news.js'].map(read)
);
const strip=code=>code.replace(/^import [^\n]*\n/gm,'').replace(/^export /gm,'');
const globeInline=strip(globe).replace("fetch(new URL('./assets/land.json',import.meta.url)).then(response=>{\n    if (!response.ok) throw Error('Map data unavailable');\n    return response.json();\n  })","Promise.resolve(GODVIEW_LAND)");
if(globeInline.includes('import.meta')) throw Error('Embedded basemap replacement failed');
const scripts=[strip(cases),strip(news),'const feedModule = (()=>{'+strip(feeds)+'\nreturn {fetchProvider, fetchSnapshot, providers, readCached, safeUrl};})();\nconst {fetchProvider, fetchSnapshot, providers, readCached, safeUrl}=feedModule;',globeInline,strip(app)];
const source='(()=>{\nconst GODVIEW_LAND='+land+';\n'+scripts.join('\n')+'\n})();';
const result=html.replace('<link rel="stylesheet" href="styles.css">',()=>'<style>\n'+css.replace(/^@import .*;\r?\n/,'')+'\n</style>')
  .replace('<script type="module" src="app.js"></script>','')
  .replace('</body>',()=>'<script>\n'+source+'\n</script>\n</body>');
await writeFile(process.argv[2]||'Project_Godview.html',result);