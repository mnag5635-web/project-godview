import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const commit = process.env.GITHUB_SHA;
if (!/^[0-9a-f]{40}$/.test(commit || '')) throw Error('Expected the full GitHub commit SHA.');

const output = new URL('../dist/', import.meta.url);
const release = new URL('release/' + commit + '/', output);
const assets = ['app.js','cases.js','config.js','feeds.js','fleet.js','news.js','photos.js','planet.js','traffic.js','styles.css','vendor','assets'];
await mkdir(release,{recursive:true});
await Promise.all(assets.map(asset=>cp(new URL(asset,output),new URL(asset,release),{recursive:true})));

const index = new URL('index.html',output);
const html = await readFile(index,'utf8');
const prefix='release/'+commit+'/';
const versioned=html.replace('href="styles.css"','href="'+prefix+'styles.css"')
  .replace('src="app.js"','src="'+prefix+'app.js"');
if(!versioned.includes(prefix+'app.js')||!versioned.includes(prefix+'styles.css')) throw Error('Could not version the Godview assets.');
await writeFile(index,versioned);
await writeFile(new URL('version.json',output),JSON.stringify({commit,generatedAt:new Date().toISOString()}));
