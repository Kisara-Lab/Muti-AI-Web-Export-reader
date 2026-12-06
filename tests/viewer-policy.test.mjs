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

test('online CSP disallows plaintext http: and pins exact script/style URLs (#61)',async()=>{
  const fs=await import('node:fs/promises');
  const {devDependencies:deps}=JSON.parse(await fs.readFile(new URL('../package.json',import.meta.url),'utf8'));
  const online=viewerPolicy(fixture(''),{offline:false}).match(/content="([^"]+)"/)[1];
  const imgSrc=online.split(';').find(d=>d.trim().startsWith('img-src '));
  const scriptSrc=online.split(';').find(d=>d.trim().startsWith('script-src '));
  const styleSrc=online.split(';').find(d=>d.trim().startsWith('style-src '));
  assert.ok(imgSrc&&!imgSrc.includes('http:'));
  assert.ok(imgSrc.includes('https:'));
  const scriptTokens=scriptSrc.trim().split(/\s+/).slice(1);
  const scriptUrls=scriptTokens.filter(t=>/^https?:\/\//i.test(t));
  const scriptNonUrls=scriptTokens.filter(t=>!/^https?:\/\//i.test(t));
  assert.equal(scriptNonUrls.length,3);
  assert.match(scriptNonUrls[0],/^'sha256-[A-Za-z0-9+/=]+'$/);
  assert.match(scriptNonUrls[1],/^'sha256-[A-Za-z0-9+/=]+'$/);
  assert.equal(scriptNonUrls[2],'blob:');
  assert.deepEqual(scriptUrls,[
    `https://cdn.jsdelivr.net/npm/marked@${deps.marked}/lib/marked.umd.js`,
    `https://unpkg.com/marked@${deps.marked}/lib/marked.umd.js`,
    `https://cdn.jsdelivr.net/npm/jszip@${deps.jszip}/dist/jszip.min.js`,
    `https://unpkg.com/jszip@${deps.jszip}/dist/jszip.min.js`,
    `https://cdnjs.cloudflare.com/ajax/libs/highlight.js/${deps['@highlightjs/cdn-assets']}/highlight.min.js`,
    `https://cdn.jsdelivr.net/gh/highlightjs/cdn-release@${deps['@highlightjs/cdn-assets']}/build/highlight.min.js`,
    `https://cdn.jsdelivr.net/npm/mermaid@${deps.mermaid}/dist/mermaid.min.js`,
    `https://unpkg.com/mermaid@${deps.mermaid}/dist/mermaid.min.js`
  ]);
  const styleTokens=styleSrc.trim().split(/\s+/).slice(1);
  assert.deepEqual(styleTokens,[
    "'unsafe-inline'",
    `https://cdnjs.cloudflare.com/ajax/libs/highlight.js/${deps['@highlightjs/cdn-assets']}/styles/github.min.css`,
    `https://cdnjs.cloudflare.com/ajax/libs/highlight.js/${deps['@highlightjs/cdn-assets']}/styles/github-dark.min.css`
  ]);
});

test('every literal UI string passed to t(...) has an EN dictionary entry (#74)',async()=>{
  const fs=await import('node:fs/promises');
  const path=await import('node:path');
  const vm=await import('node:vm');
  const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
  const html=await fs.readFile(path.join(root,'viewer.html'),'utf8');
  const srcDir=path.join(root,'src');
  const srcFiles=(await fs.readdir(srcDir)).filter(f=>f.endsWith('.js')).sort();
  const corpus=[{name:'viewer.html',text:html}];
  for(const f of srcFiles)corpus.push({name:'src/'+f,text:await fs.readFile(path.join(srcDir,f),'utf8')});

  const EN={};
  const extractDictBlock=(text,anchor)=>{
    let idx=0;
    while((idx=text.indexOf(anchor,idx))!==-1){
      const open=text.indexOf('{',idx);if(open===-1)break;
      let depth=0,inStr='',esc=false,end=-1;
      for(let i=open;i<text.length;i++){
        const ch=text[i];
        if(inStr){if(esc)esc=false;else if(ch==='\\')esc=true;else if(ch===inStr)inStr='';}
        else if(ch==="'"||ch==='"'||ch==='`')inStr=ch;
        else if(ch==='{')depth++;
        else if(ch==='}'&&--depth===0){end=i;break;}
      }
      if(end!==-1){
        const slice=text.slice(open,end+1);
        Object.assign(EN,vm.runInNewContext('('+slice+')',{Object}));
        idx=end+1;
      }else idx+=anchor.length;
    }
  };
  for(const item of corpus){
    extractDictBlock(item.text,'const EN={');
    extractDictBlock(item.text,'Object.assign(EN,{');
  }

  const missing=[];
  const callRe=/(?<![.\w$])t\(\s*('(?:\\.|[^'\\])+'|"(?:\\.|[^"\\])+")(?=\s*[,)])/g;
  for(const item of corpus){
    let m;
    while((m=callRe.exec(item.text))!==null){
      const key=vm.runInNewContext(m[1]);
      if(!(key in EN))missing.push(item.name+': '+key);
    }
  }
  assert.deepEqual(missing,[]);
});
