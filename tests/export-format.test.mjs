import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
const context=vm.createContext({URL});vm.runInContext(fs.readFileSync('src/export-format.js','utf8'),context);const core=vm.runInContext('exportFormatCore()',context);
test('bounded SHA-256 fallback matches standard vectors across block boundaries',()=>{
  for(const text of ['', 'abc', '中文🙂', 'x'.repeat(63),'x'.repeat(64),'x'.repeat(10000)])assert.equal(Buffer.from(core.sha256(Buffer.from(text))).toString('hex'),createHash('sha256').update(text).digest('hex'));
});
test('manifest validates official navigation targets and never interprets instructions',()=>{
  const file={filename:'conversations-000.zip',category:'conversations',batch_index:0,part:0,export_url:'https://claude.ai/export/synthetic/download/example'};
  assert.equal(core.manifest({version:'1.0',total_files:1,instructions:'ignored',data_files:[file]}).files[0].url,file.export_url);
  for(const url of ['https://claude.ai.evil.test/export/x/download/y','https://user@claude.ai/export/x/download/y','https://claude.ai:444/export/x/download/y','https://claude.ai/export/x/download/y?redirect=https://example.com','javascript:alert(1)','https://claude.ai/export/x/download/%2f%2fevil.test'])assert.equal(core.downloadUrl(url),'');
  assert.throws(()=>core.manifest({version:'2.0',data_files:[]}));assert.throws(()=>core.manifest({version:'1.0',total_files:2,data_files:[file,file]}));
});
test('memory keeps Unicode metadata, raw source, logical project scope and malformed headers',()=>{
  const raw='---\nname: "中文主题"\nsources: [chat]\naliases: ["a,b", 中文]\n---\n完整正文';
  const topic=core.memory('/projects/synthetic-project/areas/topic.md',raw,'2026-01-01','synthetic');assert.equal(topic.name,'中文主题');assert.equal(topic.projectKey,'synthetic-project');assert.equal(topic.fields.aliases[0],'a,b');assert.equal(topic.raw,raw);assert.equal(topic.body,'完整正文');
  const nested='---\nname: nested-topic\nmetadata:\n  node_type: memory\n  type: user\n---\nClean body';
  const nestedMem=core.memory('memory/nested-topic.md',nested,'','synthetic');assert.equal(nestedMem.warning,false);assert.equal(nestedMem.fields['metadata.node_type'],'memory');assert.equal(nestedMem.body,'Clean body');
  const malformed='---\nname: !execute dangerous\n---\nbody';assert.equal(core.frontmatter(malformed).body,malformed);assert.equal(core.frontmatter(malformed).warning,true);
  assert.throws(()=>core.memory('../escape.md','body'));assert.equal(core.memory('areas/plain.md','no header').body,'no header');
});

test('frontmatter and memory support YAML literal (|) and folded (>) block scalars (#50)',()=>{
  const lit='---\nname: t\ndescription: |\n  第一行\n  第二行\ntags: [backend]\n---\n正文';
  const m=core.memory('memory/t.md',lit);
  assert.equal(m.warning,false);
  assert.equal(m.body,'正文');
  assert.equal(m.fields.description,'第一行\n第二行');
  assert.deepEqual(Array.from(m.fields.tags),['backend']);

  const folded='---\nname: fold\nsummary: >\n  first line\n  second line\n\n  second para\n    indented line\n---\nBody text';
  const fm=core.frontmatter(folded);
  assert.equal(fm.warning,false);
  assert.equal(fm.body,'Body text');
  assert.equal(fm.fields.summary,'first line second line\nsecond para\n  indented line');

  const plus='---\nname: plus\nnote: |+\n  keep\n\n---\nok';
  assert.equal(core.frontmatter(plus).fields.note,'keep\n\n');
  assert.equal(core.frontmatter(plus).warning,false);

  const nestedBlock='---\nmetadata:\n  detail: |-\n    alpha\n    beta\n---\nAfter';
  const nb=core.frontmatter(nestedBlock);
  assert.equal(nb.warning,false);
  assert.equal(nb.fields['metadata.detail'],'alpha\nbeta');
  assert.equal(nb.body,'After');
});

test('validateZipLimits rejects entry count, size, total size, and compression ratio bombs (#60)',()=>{
  const okEntries={'conversations.json':{dir:false,_data:{uncompressedSize:1024,compressedSize:512}}};
  assert.equal(core.validateZipLimits(okEntries).entries,1);
  // Ignores directories and __MACOSX metadata
  assert.equal(core.validateZipLimits({'dir/':{dir:true},'__MACOSX/x':{dir:false},...okEntries}).entries,1);
  // 16 MiB synthetic repeat fixture stays under ratio threshold
  assert.equal(core.validateZipLimits({'big.json':{dir:false,_data:{uncompressedSize:16*1024*1024,compressedSize:32*1024}}}).entries,1);

  const tooMany={};
  for(let i=0;i<10001;i++)tooMany['f'+i]={dir:false,_data:{uncompressedSize:10,compressedSize:10}};
  assert.throws(()=>core.validateZipLimits(tooMany),/maximum entry limit/);

  assert.throws(()=>core.validateZipLimits({'huge.json':{dir:false,_data:{uncompressedSize:300*1024*1024,compressedSize:10*1024*1024}}}),/uncompressed size limit/);
  assert.throws(()=>core.validateZipLimits({
    'a.json':{dir:false,_data:{uncompressedSize:200*1024*1024,compressedSize:100*1024*1024}},
    'b.json':{dir:false,_data:{uncompressedSize:200*1024*1024,compressedSize:100*1024*1024}},
    'c.json':{dir:false,_data:{uncompressedSize:200*1024*1024,compressedSize:100*1024*1024}}
  }),/total uncompressed size limit/);
  assert.throws(()=>core.validateZipLimits({'bomb.json':{dir:false,_data:{uncompressedSize:100*1024*1024,compressedSize:1024}}}),/compression ratio/);
});
