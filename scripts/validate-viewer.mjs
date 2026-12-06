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
const cdnChecks=[
  ['marked','node_modules/marked/lib/marked.umd.js',`https://cdn.jsdelivr.net/npm/marked@${pkg.devDependencies.marked}/lib/marked.umd.js`],
  ['jszip','node_modules/jszip/dist/jszip.min.js',`https://cdn.jsdelivr.net/npm/jszip@${pkg.devDependencies.jszip}/dist/jszip.min.js`],
  ['@highlightjs/cdn-assets','node_modules/@highlightjs/cdn-assets/highlight.min.js',`https://cdnjs.cloudflare.com/ajax/libs/highlight.js/${pkg.devDependencies['@highlightjs/cdn-assets']}/highlight.min.js`],
  ['@highlightjs/cdn-assets (light CSS)','node_modules/@highlightjs/cdn-assets/styles/github.min.css',`https://cdnjs.cloudflare.com/ajax/libs/highlight.js/${pkg.devDependencies['@highlightjs/cdn-assets']}/styles/`],
  ['@highlightjs/cdn-assets (dark CSS)','node_modules/@highlightjs/cdn-assets/styles/github-dark.min.css',`https://cdnjs.cloudflare.com/ajax/libs/highlight.js/${pkg.devDependencies['@highlightjs/cdn-assets']}/styles/`],
  ['mermaid','node_modules/mermaid/dist/mermaid.min.js',`https://cdn.jsdelivr.net/npm/mermaid@${pkg.devDependencies.mermaid}/dist/mermaid.min.js`]
];
for(const [label,filePath,urlToken]of cdnChecks){
  if(!html.includes(urlToken))fail(`Viewer CDN URL version out of sync for ${label}: expected ${urlToken}`);
  const expectedSri='sha384-'+createHash('sha384').update(fs.readFileSync(filePath)).digest('base64');
  if(!html.includes(expectedSri))fail(`Viewer SRI hash out of sync for ${label}: expected ${expectedSri}`);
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
