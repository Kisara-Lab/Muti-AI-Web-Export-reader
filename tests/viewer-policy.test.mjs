import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {viewerPolicy,viewerPolicySources} from '../scripts/viewer-policy.mjs';

const fixture=extra=>'<meta http-equiv="Content-Security-Policy" content="">\n<script>\nconst artifactBootstrap=String.raw`\nconsole.log("local\\nscript");\n`;\n'+extra+'\n</script>';
const hash=source=>"'sha256-"+createHash('sha256').update(source).digest('base64')+"'";

test('policy hashes exact main and static raw bootstrap bytes across line endings',()=>{
  const html=fixture('const closing="<\\/script>";');
  const [main,bootstrap]=viewerPolicySources(html);
  assert.equal(bootstrap,'\nconsole.log("local\\nscript");\n');
  const policy=viewerPolicy(html);
  assert.ok(policy.includes(hash(main)));
  assert.ok(policy.includes(hash(bootstrap)));
  assert.equal(viewerPolicy(html.replace(/\n/g,'\r\n')).replace(/\r\n/g,'\n'),policy);
  assert.equal(viewerPolicy(policy),policy);
});

test('policy generation fails closed on missing, additional or truncated script blocks',()=>{
  for(const html of [
    fixture('').replace('<script>','<script src="external.js">'),
    fixture('')+'<script></script>',
    fixture('const closing="</script>";'),
    fixture('/* </script> */'),
    fixture('').replace('</script>',''),
    fixture('const broken=;')
  ])assert.throws(()=>viewerPolicy(html),/script/);
});

test('policy rejects missing, duplicate and dynamic Artifact templates and missing CSP',()=>{
  const html=fixture('');
  for(const changed of [
    html.replace('artifactBootstrap','otherBootstrap'),
    fixture('const artifactBootstrap=String.raw`other`;'),
    html.replace('local','${"dynamic"}'),
    html.replace('local','\\`'),
    html.replace('local','` + `'),
    html.replace(/<meta[^>]*>/,'')
  ])assert.throws(()=>viewerPolicy(changed),/bootstrap|Artifact|script syntax|CSP/);
  assert.ok(viewerPolicy(html,{offline:true}).includes("'self'"));
  assert.ok(!viewerPolicy(html,{offline:true}).includes('https://cdn.jsdelivr.net'));
});


test('online and offline parent policies preserve inherited local Artifact script permission',()=>{
  for(const offline of [false,true]){
    const policy=viewerPolicy(fixture(''),{offline}).match(/content="([^"]+)"/)[1];
    assert.ok(policy.split(';').find(d=>d.trim().startsWith('script-src ')).split(/\s+/).includes('blob:'));
    assert.ok(policy.includes('worker-src blob:'));assert.ok(policy.includes('frame-src blob:'));
    assert.ok(policy.includes("script-src-attr 'none'"));assert.ok(!policy.includes("'unsafe-eval'"));
  }
});

test('package.json defines npm test, exact pinned bundled deps, matching viewer meta, and runs all tests (#35, #39, #40)',async()=>{
  const fs=await import('node:fs/promises');
  const pkg=JSON.parse(await fs.readFile(new URL('../package.json',import.meta.url),'utf8'));
  const html=await fs.readFile(new URL('../viewer.html',import.meta.url),'utf8');
  assert.ok(typeof pkg.scripts?.test==='string'&&pkg.scripts.test.length>0);
  assert.equal(pkg.name,'multi-ai-web-export-reader');
  assert.ok(!('highlight.js' in (pkg.devDependencies||{})));
  for(const dep of ['marked','mermaid','@highlightjs/cdn-assets','jszip']){
    assert.match(pkg.devDependencies[dep],/^\d+\.\d+\.\d+$/);
  }
  const metaMatch=html.match(/<meta name="app-version" content="([^"]+)">/);
  assert.ok(metaMatch&&metaMatch[1]===pkg.version);
  const allScripts=Object.values(pkg.scripts).join(' ');
  const testEntries=await fs.readdir(new URL('.',import.meta.url));
  for(const entry of testEntries){
    if(/\.(?:test|spec)\.mjs$/.test(entry)){
      assert.ok(allScripts.includes('tests/'+entry),'unreferenced test file in package.json: '+entry);
    }
  }
});

test('online CSP disallows plaintext http: and pins exact script/style URLs (#61)',()=>{
  const online=viewerPolicy(fixture(''),{offline:false}).match(/content="([^"]+)"/)[1];
  const imgSrc=online.split(';').find(d=>d.trim().startsWith('img-src '));
  const scriptSrc=online.split(';').find(d=>d.trim().startsWith('script-src '));
  const styleSrc=online.split(';').find(d=>d.trim().startsWith('style-src '));
  assert.ok(imgSrc&&!imgSrc.includes('http:'));
  assert.ok(imgSrc.includes('https:'));
  assert.ok(scriptSrc.includes('https://cdn.jsdelivr.net/npm/marked@18.0.11/lib/marked.umd.js'));
  assert.ok(styleSrc.includes('https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.11.1/styles/github.min.css'));
  assert.ok(!/https:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)(?=[\s;])/.test(scriptSrc));
  assert.ok(!/https:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)(?=[\s;])/.test(styleSrc));
});
