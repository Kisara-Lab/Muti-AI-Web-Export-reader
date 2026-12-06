import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {marked} from 'marked';
import hljs from '@highlightjs/cdn-assets/es/highlight.js';
const load=name=>fs.readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8');
const core=vm.runInNewContext(load('export-format')+'\n'+load('redaction-rules')+'\n'+load('worker-core')+';workerDomainCore()',{marked,hljs,URL,structuredClone,Date,Map,Set,Blob});
core.configure({lang:'en'});
const root='00000000-0000-4000-8000-000000000000';
test('reader canceled open preserves previous conversation and malformed tool content is ignored',async()=>{
  let handle;
  vm.runInNewContext(fs.readFileSync(new URL('../src/reader-worker.js',import.meta.url),'utf8')+';readerWorkerMain()',{workerDomainCore:()=>core,featureWorkerRuntime:(_,handler)=>{handle=handler;},marked});
  const token={checkpoint:async()=>{}};
  await handle('open',{conversation:{uuid:'old',chat_messages:[{uuid:'old-message',text:'previous conversation'}]}},token);
  let checkpoints=0;
  await assert.rejects(handle('open',{conversation:{uuid:'new',chat_messages:[{uuid:'new-message',content:{unexpected:'object'}}]}},{checkpoint:async()=>{if(++checkpoints===1)throw new Error('Canceled');}}),/Canceled/);
  const window=await handle('window',{start:0,end:1},token);
  assert.equal(window.messages[0].text,'previous conversation');
  const malformed=await handle('open',{conversation:{uuid:'malformed',chat_messages:[{uuid:'m',content:{unexpected:'object'}}]}},token);
  assert.equal(malformed.meta.uuid,'malformed');
});
test('iterative tree handles deep chains, duplicate/missing ids, cycles and branch choices',()=>{
  const messages=Array.from({length:12000},(_,i)=>({uuid:String(i),parent_message_uuid:i?String(i-1):root,text:'message'}));
  assert.equal(core.tree({chat_messages:messages}).ids.length,12000);
  const anomalous=[{uuid:'a',parent_message_uuid:'b'},{uuid:'b',parent_message_uuid:'a'},{uuid:'a'},{}];
  assert.equal(new Set(core.tree({chat_messages:anomalous},'full').ids).size,4);
  const conv={chat_messages:[{uuid:'a',parent_message_uuid:root},{uuid:'b',parent_message_uuid:'a',text:'left'},{uuid:'c',parent_message_uuid:'a',text:'right'},{uuid:'d',parent_message_uuid:'b'}]};
  assert.deepEqual(Array.from(core.tree(conv).ids),[0,1,3]);
  assert.deepEqual(Array.from(core.tree(conv,'longest',{a:1}).ids),[0,2]);
});
test('search strips markdown syntax but includes original code, thinking and Unicode',()=>{
  const fields=core.searchFields({content:[{type:'text',text:'**bold** [link](https://example.invalid)\n\n```js\nconst needle = "中文🙂";\n```'},{type:'thinking',thinking:'thought needle'}]});
  assert.ok(fields[0].text.includes('bold'));
  assert.ok(!fields[0].text.includes('**'));
  assert.ok(!fields[0].text.includes('https://'));
  assert.ok(fields[0].text.includes('const needle = "中文🙂";'));
  assert.equal(fields[1].text,'thought needle');
  const duplicate={text:'same body',content:[{type:'text',text:'same body'}]};
  assert.equal(core.searchFields(duplicate).length,1);
  assert.equal(core.prepare(duplicate).text,undefined);
  assert.deepEqual(Array.from(core.matches('İ中文🙂tail','tail'),hit=>[hit.offset,hit.length]),[[5,4]]);
  assert.deepEqual(Array.from(core.matches('İ中文🙂tail','i'),hit=>[hit.offset,hit.length]),[[0,1],[7,1]]);
});
test('preview masks and caps findings; full exports and PDF preserve giant content',async()=>{
  const conv={name:'Synthetic',chat_messages:[{content:[{type:'text',text:Array.from({length:130},(_,i)=>`user${i}@example.invalid`).join('\n')}]}]};
  const preview=await core.redactAsync(structuredClone(conv),'scp',true,async()=>{},true);
  assert.ok(preview.total>=130);assert.equal(preview.matches.length,100);assert.equal('conv' in preview,false);
  assert.ok(!JSON.stringify(preview).includes('user0@example.invalid'));
  const text='```js\n'+'const value=1;\n'.repeat(8000)+'// FINAL_SENTINEL\n```';
  const message={content:[{type:'text',text}]};
  assert.ok(core.prepare(message).content[0].text.length<=32768);
  assert.equal(core.prepare(message,{},true).content[0].text,text);
  assert.ok(core.prepare(message,{},true).content[0]._html.includes('FINAL_SENTINEL'));
  const markdown=await core.markdown({chat_messages:[message]},'longest',{},async()=>{});
  assert.ok(markdown.includes('FINAL_SENTINEL'));
});
test('worker Markdown preserves HTML/link/image security rules',()=>{
  const result=core.prepare({text:'<script>alert(1)</script>\n\n[x](javascript:alert%281%29) ![remote](https://example.invalid/a.png)'})._html;
  assert.ok(!result.includes('<script>'));
  assert.ok(!/href="javascript:/i.test(result));
  assert.ok(!/src="https:\/\/example.invalid/.test(result));
});
test('quality scans keep repetition, missing-parent and empty-message counts',async()=>{
  const result=await core.quality({messages:[{uuid:'a',sender:'assistant',text:'same'},{uuid:'b',parent_message_uuid:'a',sender:'assistant',text:'same'},{uuid:'c',parent_message_uuid:'missing',sender:'human',content:[]}]},async()=>{});
  assert.equal(result.counts.repeated,1);assert.equal(result.counts.orphan,1);assert.equal(result.counts.empty,1);
});

test('markdown exports tool_use inputs and tool_result outputs with error indicator (#34)',async()=>{
  const conv={name:'Tool Test',chat_messages:[
    {uuid:'u1',sender:'human',created_at:'2026-01-01T00:00:00Z',content:[{type:'text',text:'run'}]},
    {uuid:'a1',parent_message_uuid:'u1',sender:'assistant',created_at:'2026-01-01T00:00:01Z',content:[
      {type:'tool_use',name:'bash',input:{cmd:'ls -la'}},
      {type:'server_tool_use',name:'web_search',input:{q:'query'}},
      {type:'tool_result',name:'bash',content:'file1\nfile2',is_error:false},
      {type:'tool_result',name:'lint',content:'syntax error',is_error:true}
    ]}
  ]};
  const md=await core.markdown(conv,'longest',{},async()=>{});
  assert.ok(md.includes('ls -la'));
  assert.ok(md.includes('"q": "query"'));
  assert.ok(md.includes('file1\nfile2'));
  assert.ok(md.includes('❌'));
  assert.ok(md.includes('syntax error'));
});

test('markdown sanitizes URL bookmarks and fences Brain Artifacts / Kimi Plan headings (#44, #46)',async()=>{
  const conv={
    name:'Ag # Injected\nHeading',
    chat_messages:[{uuid:'u1',sender:'human',content:[{type:'text',text:'hi'}]}],
    antigravityMeta:{
      brainArtifacts:[{name:'plan\n## Fake',content:'# Embedded Heading\n```\nunclosed fence'}],
      urlBookmarks:[
        {title:'A]B\nC',url:'https://example.invalid/path(1)%202',description:'desc\nline2'},
        {title:'Space URL',url:'https://example.invalid/with space'},
        {title:'Bad Link',url:'javascript:alert(1)'}
      ]
    },
    kimiCliMeta:{planArtifact:{name:'p#1.md',content:'# Fake Kimi Heading\n````\nunclosed'}}
  };
  const md=await core.markdown(conv,'longest',{},async()=>{});
  assert.ok(!md.includes('javascript:alert'));
  assert.ok(md.includes('https://example.invalid/path(1)%202'));
  assert.ok(md.includes('````markdown')||md.includes('`````markdown'));
  const rendered=marked.parse(md);
  const links=(rendered.match(/<a /g)||[]).length;
  assert.equal(links,1);
  assert.ok(!rendered.includes('<h1>Embedded Heading</h1>'));
  assert.ok(!rendered.includes('<h1>Fake Kimi Heading</h1>'));
});

test('behavior and analytics skip malformed JSON records and count malformedLines (#38)',async()=>{
  const validRaw=JSON.stringify({uuid:'ok-1',chat_messages:[{uuid:'m1',sender:'human',created_at:'2026-01-01T00:00:00Z',content:[{type:'text',text:'hello'}]}]});
  const badRaw='{"uuid":"broken",';
  const beh=await core.behavior([{raw:badRaw},{raw:validRaw}],async()=>{});
  assert.equal(beh.conversations,1);
  assert.equal(beh.malformedLines,1);

  const analysisCtx=vm.createContext({URL});
  vm.runInContext(load('analysis-core'),analysisCtx);
  const analysis=analysisCtx.archiveAnalysisCore();
  const stats=await analysis.calculateAnalytics(
    [{raw:badRaw,meta:{uuid:'bad'}},{raw:validRaw,meta:{uuid:'ok-1'}}],
    r=>JSON.parse(r.raw),
    [],
    async()=>{}
  );
  assert.equal(stats.conversations,1);
  assert.equal(stats.malformedLines,1);
});

test('data worker reset notifies all consumer ports and worker runtime enforces streamTimeoutMs (#42)',async()=>{
  const posted=[];
  const sandbox={
    self:{onmessage:null,postMessage:msg=>posted.push(msg)},
    archiveAnalysisCore:()=>({calculateProjectIndex:async()=>({}),calculateAnalytics:async()=>({})}),
    workerDomainCore:()=>core,
    TextDecoder,TextEncoder,URL,Blob,Map,Set,Array,Object,Promise,performance,setTimeout,clearTimeout
  };
  vm.runInNewContext(load('data-worker')+';dataWorkerMain()',sandbox);
  const ch1=new MessageChannel(),ch2=new MessageChannel();
  const events1=[],events2=[];
  ch1.port2.onmessage=e=>events1.push(e.data);
  ch2.port2.onmessage=e=>events2.push(e.data);
  ch1.port2.start();ch2.port2.start();
  sandbox.self.onmessage({data:{type:'ingest',generation:1,requestId:1,payload:JSON.stringify([{uuid:'c1',chat_messages:[]}])}});
  await new Promise(r=>setTimeout(r,20));
  sandbox.self.onmessage({data:{type:'recordsConnect',generation:1,requestId:2,payload:{id:'p1',port:ch1.port1}}});
  sandbox.self.onmessage({data:{type:'recordsConnect',generation:1,requestId:3,payload:{id:'p2',port:ch2.port1}}});
  await new Promise(r=>setTimeout(r,20));
  sandbox.self.onmessage({data:{type:'reset',generation:2,requestId:4}});
  await new Promise(r=>setTimeout(r,30));
  assert.ok(events1.some(e=>e.type==='sourceChanged'));
  assert.ok(events2.some(e=>e.type==='sourceChanged'));
  sandbox.self.onmessage({data:{type:'debugState',generation:2,requestId:5}});
  await new Promise(r=>setTimeout(r,20));
  const dbg=posted.find(m=>m.requestId===5)?.result;
  assert.equal(dbg.consumers,0);
  ch1.port2.close();ch2.port2.close();

  const rtMessages=[];
  const rtSandbox={
    self:{onmessage:null,postMessage:msg=>rtMessages.push(msg)},
    Error,Number,Promise,performance,setTimeout,clearTimeout
  };
  vm.runInNewContext(load('worker-runtime')+';featureWorkerRuntime({configure(){}},async(_t,_p,token)=>{for await(const r of token.records()){}return {done:true};},{streamTimeoutMs:40})',rtSandbox);
  const rtCh=new MessageChannel();
  rtSandbox.self.onmessage({data:{type:'init',generation:1,requestId:10,port:rtCh.port1}});
  rtSandbox.self.onmessage({data:{type:'scan',generation:1,requestId:11}});
  await new Promise(r=>setTimeout(r,90));
  const errMsg=rtMessages.find(m=>m.requestId===11);
  assert.equal(errMsg?.type,'error');
  assert.match(errMsg?.error||'',/timed out/);
  rtCh.port2.close();
});

test('worker-core sanitizeFilename blocks control chars, illegal separators, trailing dots, and Windows reserved names (#67)',()=>{
  assert.equal(core.sanitizeFilename('hello<world>:a/b\\c?.md'),'hello_world__a_b_c_.md');
  assert.equal(core.sanitizeFilename('CON'),'_CON');
  assert.equal(core.sanitizeFilename('nul.txt'),'_nul.txt');
  assert.equal(core.sanitizeFilename('CON.tar.gz'),'_CON.tar.gz');
  assert.equal(core.sanitizeFilename('LPT9.md'),'_LPT9.md');
  assert.equal(core.sanitizeFilename('   ...report\u0000name...   '),'report name');
  assert.equal(core.sanitizeFilename('...','fallback'),'fallback');
  assert.equal(core.sanitizeFilename('___','fallback'),'fallback');
  assert.equal(core.sanitizeFilename('a'.repeat(50),'fallback',10),'a'.repeat(10));
});

test('analysis-core sets peakHour to null when records are empty or lack valid timestamps (#86)',async()=>{
  const [{default:fs},{default:vm}]=await Promise.all([import('node:fs'),import('node:vm')]);
  const acCtx=vm.createContext({URL});
  vm.runInContext(fs.readFileSync(new URL('../src/analysis-core.js',import.meta.url),'utf8'),acCtx);
  const ac=acCtx.archiveAnalysisCore();
  const empty=await ac.calculateAnalytics([],x=>x);
  assert.equal(empty.messages,0);
  assert.equal(empty.peakHour,null);
  const invalidOnly=await ac.calculateAnalytics([{meta:{uuid:'inv-1',name:'Invalid'},conv:{uuid:'inv-1',name:'Invalid',chat_messages:[{sender:'human',created_at:'not-a-date',content:[{type:'text',text:'hi'}]}]}}],r=>r.conv);
  assert.equal(invalidOnly.messages,1);
  assert.equal(invalidOnly.peakHour,null);
  const timed=await ac.calculateAnalytics([{meta:{uuid:'tm-1',name:'Timed'},conv:{uuid:'tm-1',name:'Timed',chat_messages:[{sender:'human',created_at:'2026-01-10T14:20:00',content:[{type:'text',text:'hi'}]}]}}],r=>r.conv);
  assert.equal(timed.messages,1);
  assert.equal(timed.peakHour,14);
});
