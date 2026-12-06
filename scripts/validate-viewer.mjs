import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {viewerPolicy} from './viewer-policy.mjs';
import {embedFeatures} from './build-worker-assets.mjs';

const html=fs.readFileSync('viewer.html','utf8');
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
const worker=fs.readFileSync('src/analytics-worker.js','utf8').trim();
const dataWorker=fs.readFileSync('src/data-worker.js','utf8').trim();
const core=fs.readFileSync('src/analysis-core.js','utf8').trim();
const failures=[];
const fail=m=>failures.push(m);
if(embedFeatures(html).replace(/\r\n?/g,'\n')!==html.replace(/\r\n?/g,'\n'))fail('Embedded feature workers or libraries differ from their maintained sources');
const sriOf=filePath=>'sha384-'+createHash('sha384').update(fs.readFileSync(filePath)).digest('base64');
const markedVer=pkg.devDependencies.marked,jszipVer=pkg.devDependencies.jszip,hljsVer=pkg.devDependencies['@highlightjs/cdn-assets'],mermaidVer=pkg.devDependencies.mermaid;
const expectedScripts=[
  ['marked','node_modules/marked/lib/marked.umd.js',[`https://cdn.jsdelivr.net/npm/marked@${markedVer}/lib/marked.umd.js`,`https://unpkg.com/marked@${markedVer}/lib/marked.umd.js`]],
  ['JSZip','node_modules/jszip/dist/jszip.min.js',[`https://cdn.jsdelivr.net/npm/jszip@${jszipVer}/dist/jszip.min.js`,`https://unpkg.com/jszip@${jszipVer}/dist/jszip.min.js`]],
  ['highlight.js','node_modules/@highlightjs/cdn-assets/highlight.min.js',[`https://cdnjs.cloudflare.com/ajax/libs/highlight.js/${hljsVer}/highlight.min.js`,`https://cdn.jsdelivr.net/gh/highlightjs/cdn-release@${hljsVer}/build/highlight.min.js`]],
  ['Mermaid','node_modules/mermaid/dist/mermaid.min.js',[`https://cdn.jsdelivr.net/npm/mermaid@${mermaidVer}/dist/mermaid.min.js`,`https://unpkg.com/mermaid@${mermaidVer}/dist/mermaid.min.js`]]
];
const integrityBlock=html.match(/const optionalLibraryIntegrity=\{([\s\S]*?)\};/);
const integrityEntries=integrityBlock?[...integrityBlock[1].matchAll(/'([^']+)'\s*:\s*'([^']+)'/g)].map(m=>[m[1],m[2]]):[];
const integrityMap=new Map(integrityEntries);
if(!integrityBlock||integrityEntries.length!==expectedScripts.length||integrityMap.size!==expectedScripts.length)fail('optionalLibraryIntegrity map in viewer.html is missing or has unexpected entries');
const loaderFnMatch=html.match(/function loadOptionalScript\(name,urls,ready\)\{([\s\S]*?)\r?\n\}/);
if(!loaderFnMatch||!loaderFnMatch[1].includes("script.crossOrigin='anonymous'")||!loaderFnMatch[1].includes('script.integrity=optionalLibraryIntegrity[name]'))fail('loadOptionalScript in viewer.html must bind crossOrigin and optionalLibraryIntegrity[name]');
const totalLoaderCalls=[...html.matchAll(/(?<!function\s)loadOptionalScript\(/g)].length;
const loaderCalls=[...html.matchAll(/loadOptionalScript\(\s*'([^']+)'\s*,\s*\[([^\]]*)\]/g)].map(m=>[m[1],[...m[2].matchAll(/'([^']+)'/g)].map(u=>u[1])]);
if(totalLoaderCalls!==expectedScripts.length||loaderCalls.length!==expectedScripts.length||new Set(loaderCalls.map(([n])=>n)).size!==expectedScripts.length)fail('Unexpected loadOptionalScript invocations in viewer.html');
for(const [name,filePath,expectedUrls]of expectedScripts){
  const expectedSri=sriOf(filePath);
  if(integrityMap.get(name)!==expectedSri)fail(`Viewer SRI hash out of sync for ${name}: expected ${expectedSri}`);
  const call=loaderCalls.find(([n])=>n===name);
  if(!call||call[1].length!==expectedUrls.length||!expectedUrls.every((u,i)=>call[1][i]===u))fail(`Viewer loader URLs out of sync for ${name}: expected ${expectedUrls.join(', ')}`);
}
const themeFnMatch=html.match(/^function ensureHighlightTheme\(\)\{(.+)\}\r?$/m);
const themeStylePrefix=`https://cdnjs.cloudflare.com/ajax/libs/highlight.js/${hljsVer}/styles/`;
if(!themeFnMatch)fail('ensureHighlightTheme() in viewer.html was not found');
else{
  const body=themeFnMatch[1];
  if(!body.includes(`link.href='${themeStylePrefix}'+(dark?'github-dark':'github')+'.min.css'`))fail(`ensureHighlightTheme() URL out of sync: expected ${themeStylePrefix}`);
  if(!body.includes("link.crossOrigin='anonymous'"))fail('ensureHighlightTheme() must bind link.crossOrigin="anonymous"');
  const cssSri=body.match(/link\.integrity=dark\?'(sha384-[^']+)':'(sha384-[^']+)'/);
  const expectedDarkSri=sriOf('node_modules/@highlightjs/cdn-assets/styles/github-dark.min.css');
  const expectedLightSri=sriOf('node_modules/@highlightjs/cdn-assets/styles/github.min.css');
  if(!cssSri||cssSri[1]!==expectedDarkSri||cssSri[2]!==expectedLightSri)fail('ensureHighlightTheme() CSS SRI hashes out of sync with @highlightjs/cdn-assets stylesheets');
}
const allowedCdnUrls=new Set([
  ...expectedScripts.flatMap(([, ,urls])=>urls),
  `${themeStylePrefix}github.min.css`,
  `${themeStylePrefix}github-dark.min.css`,
  themeStylePrefix
]);
for(const match of html.matchAll(/https?:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)[^\s'"`<>);]*/g)){
  if(!allowedCdnUrls.has(match[0]))fail(`Unexpected or stale CDN URL in viewer.html: ${match[0]}`);
}
if(!/<meta http-equiv="Content-Security-Policy" content="[^"]+">/.test(html))fail('Missing viewer content policy');
const verMatch=html.match(/<meta name="app-version" content="([^"]+)">/);
if(!verMatch||verMatch[1]!==pkg.version)fail(`Viewer app-version meta (${verMatch?.[1]||'missing'}) differs from package.json version (${pkg.version})`);
if(viewerPolicy(html)!==html)fail('Content policy hashes differ from the viewer scripts; rebuild the single file');
if(!html.includes('script-src-attr \'none\''))fail('Content policy must prohibit inline event handlers');
const generatedCore=html.match(/\/\/ BEGIN GENERATED ANALYSIS CORE[^\r\n]*\r?\n([\s\S]*?)\r?\n\/\/ END GENERATED ANALYSIS CORE/);
if(!generatedCore||generatedCore[1].trim().replace(/\r\n/g,'\n')!==core.replace(/\r\n/g,'\n'))fail('Embedded analysis core differs from src/analysis-core.js');

if(/^(?:<<<<<<<[^\r\n]*|=======|>>>>>>>[^\r\n]*)\r?$/m.test(html))fail('Git conflict marker found in viewer.html');
for(const marker of['// BEGIN GENERATED DATA WORKER','// END GENERATED DATA WORKER','// BEGIN GENERATED ANALYTICS WORKER','// END GENERATED ANALYTICS WORKER'])if(!html.includes(marker))fail(`Missing generated marker: ${marker}`);
const generatedData=html.match(/\/\/ BEGIN GENERATED DATA WORKER[^\r\n]*\r?\n([\s\S]*?)\r?\n\/\/ END GENERATED DATA WORKER/);
if(!generatedData)fail('Embedded data worker section was not found');
else if(generatedData[1].trim().replace(/\r\n/g,'\n')!==dataWorker.replace(/\r\n/g,'\n'))fail('viewer.html embedded data worker differs from src/data-worker.js');
const generated=html.match(/\/\/ BEGIN GENERATED ANALYTICS WORKER[^\r\n]*\r?\n([\s\S]*?)\r?\n\/\/ END GENERATED ANALYTICS WORKER/);
if(!generated)fail('Embedded analytics worker section was not found');
else if(generated[1].trim().replace(/\r\n/g,'\n')!==worker.replace(/\r\n/g,'\n'))fail('viewer.html embedded worker differs from src/analytics-worker.js');

const ids=[...html.slice(0,html.indexOf('<script>')).matchAll(/\bid=["']([^"']+)["']/g)].map(m=>m[1]);
const duplicateIds=[...new Set(ids.filter((id,i)=>ids.indexOf(id)!==i))];
if(duplicateIds.length)fail(`Duplicate DOM ids: ${duplicateIds.join(', ')}`);
for(const id of['file-input','zip-input','messages','conv-list','drop-overlay','custom-stopwords-input'])if(!ids.includes(id)&&!html.includes('id="'+id+'"'))fail(`Required DOM id missing: ${id}`);

for(const [index,match] of [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)].entries()){
  if(/\bsrc\s*=/.test(match[1]))continue;
  try{new Function(match[2]);}catch(err){fail(`Inline script ${index+1} syntax error: ${err.message}`);}
}

if(failures.length){console.error(failures.map(x=>`- ${x}`).join('\n'));process.exit(1);}
console.log(`viewer validation passed (${ids.length} ids, embedded worker synchronized)`);
