import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

function loadPerplexity(){
  const context=vm.createContext({URL});
  vm.runInContext(fs.readFileSync(new URL('../src/perplexity-format.js',import.meta.url),'utf8'),context);
  return context.perplexityExportCore();
}

function loadWorkerCore(){
  const context=vm.createContext({URL});
  vm.runInContext(fs.readFileSync(new URL('../src/redaction-rules.js',import.meta.url),'utf8'),context);
  vm.runInContext(fs.readFileSync(new URL('../src/worker-core.js',import.meta.url),'utf8'),context);
  return context.workerDomainCore();
}

test('perplexity format detects export wrapper and single conversation',()=>{
  const pplx=loadPerplexity();
  const conv={context_uuid:'ctx-001',context_title:'Synthetic Perplexity',entries:[]};
  assert.equal(pplx.isConversation(conv),true);
  assert.equal(pplx.isConversation({mapping:{}}),false);
  assert.equal(pplx.isExport({conversations:[conv]}),true);
  assert.equal(pplx.isExport({conversations:[]}),false);
});

test('perplexity format converts multi-turn entries into chained human/assistant messages and Markdown',async()=>{
  const pplx=loadPerplexity();
  const core=loadWorkerCore();
  const conv=pplx.convert({
    context_uuid:'ctx-100',
    context_title:'Synthetic Perplexity Thread',
    created_at:'2025-07-01T08:00:00Z',
    updated_at:'2025-07-01T08:05:00Z',
    mode:'CONCISE',
    collection_uuid:'col-uuid-1',
    entries:[
      {
        entry_uuid:'e-1',
        query:'First synthetic question?',
        answer:'First synthetic answer [1].',
        created_at:'2025-07-01T08:00:05.123456',
        query_status:'COMPLETED',
        engine_mode:'pro',
        sources:[{title:'Example Doc',url:'https://example.test/doc'}]
      },
      {
        entry_uuid:'e-2',
        query:'Follow-up question?',
        answer:'',
        created_at:'2025-07-01T08:02:00Z',
        query_status:'FAILED',
        engine_mode:'pro'
      }
    ]
  });

  assert.equal(conv.uuid,'perplexity:ctx-100');
  assert.equal(conv.sourcePlatform,'perplexity');
  assert.equal(conv.collectionUuid,'col-uuid-1');
  assert.equal(conv.chat_messages.length,4);
  assert.deepEqual([...conv.chat_messages.map(m=>m.sender)],['human','assistant','human','assistant']);
  assert.equal(conv.chat_messages[1].parent_message_uuid,conv.chat_messages[0].uuid);
  assert.equal(conv.chat_messages[2].parent_message_uuid,conv.chat_messages[1].uuid);
  assert.equal(conv.chat_messages[1].model,'perplexity-pro');
  assert.equal(conv.chat_messages[1].content.some(b=>b.type==='web_search_tool_result'),true);
  assert.match(conv.chat_messages[3].content[0].text,/\[Status: FAILED\]/);

  const md=await core.markdown(conv,'longest',{},async()=>{});
  assert.match(md,/\*\*Perplexity\*\*/);
});

test('perplexity format parses inlineStr and sharedStrings XLSX workbook sheets',()=>{
  const pplx=loadPerplexity();
  const workbookXml='<workbook><sheets><sheet name="User Profile" sheetId="1"/><sheet name="User Preferences" sheetId="2"/><sheet name="Collections &amp; Shared Content" sheetId="3"/><sheet name="Account Information" sheetId="4"/></sheets></workbook>';
  const sheet1='<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>USER_ID</t></is></c><c r="B1" t="inlineStr"><is><t>USERNAME</t></is></c><c r="C1" t="inlineStr"><is><t>USER_EMAIL</t></is></c></row><row r="2"><c r="A2" t="n"><v>424242</v></c><c r="B2" t="inlineStr"><is><t>demo_user</t></is></c><c r="C2" t="inlineStr"><is><t>demo@example.test</t></is></c></row></sheetData></worksheet>';
  const sheet2='<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>USER_ID</t></is></c><c r="B1" t="inlineStr"><is><t>DEFAULT_MODEL</t></is></c></row><row r="2"><c r="A2" t="n"><v>424242</v></c><c r="B2" t="inlineStr"><is><t>sonar</t></is></c></row></sheetData></worksheet>';
  const sheet3='<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>ID</t></is></c><c r="B1" t="inlineStr"><is><t>COLLECTION_ID</t></is></c><c r="G1" t="inlineStr"><is><t>TITLE</t></is></c><c r="H1" t="inlineStr"><is><t>DESCRIPTION</t></is></c></row><row r="2"><c r="A2" t="n"><v>101</v></c><c r="B2" t="n"><v>9001</v></c><c r="G2" t="inlineStr"><is><t>Synthetic Space</t></is></c><c r="H2" t="inlineStr"><is><t>Research notes</t></is></c></row></sheetData></worksheet>';
  const sheet4='<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>NAME</t></is></c><c r="B1" t="inlineStr"><is><t>EMAIL</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Demo Name</t></is></c><c r="B2" t="inlineStr"><is><t>demo@example.test</t></is></c></row></sheetData></worksheet>';

  const parsed=pplx.parseWorkbook({
    workbookXml,
    sheets:{
      'xl/worksheets/sheet1.xml':sheet1,
      'xl/worksheets/sheet2.xml':sheet2,
      'xl/worksheets/sheet3.xml':sheet3,
      'xl/worksheets/sheet4.xml':sheet4
    }
  });
  assert.deepEqual([...parsed.accounts],['perplexity:424242']);
  assert.equal(parsed.users.length,1);
  assert.equal(parsed.users[0].sourcePlatform,'perplexity');
  assert.equal(parsed.users[0].full_name,'Demo Name');
  assert.equal(parsed.projects.length,1);
  assert.equal(parsed.projects[0].uuid,'perplexity:col:9001');
  assert.equal(parsed.projects[0].name,'Synthetic Space');
});

test('perplexity format resolves swapped XLSX sheets via workbook.xml.rels r:id and reports warnings (#49)',()=>{
  const pplx=loadPerplexity();
  const workbookXml='<workbook><sheets><sheet sheetId="3" name="User Profile" r:id="rId3"/><sheet sheetId="1" name="User Preferences" r:id="rId1"/><sheet sheetId="4" name="Collections &amp; Shared Content" r:id="rId4"/><sheet sheetId="2" name="Account Information" r:id="rId2"/><sheet sheetId="5" name="Chart Sheet" r:id="rId5"/><sheet sheetId="6" name="Missing Sheet" r:id="rId6"/></sheets></workbook>';
  const relsXml='<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="./worksheets/sheet3.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="../xl/worksheets/sheet4.xml"/><Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chartsheet" Target="chartsheets/sheet1.xml"/></Relationships>';
  const sheet1='<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>USER_ID</t></is></c></row><row r="2"><c r="A2" t="n"><v>111111</v></c></row></sheetData></worksheet>';
  const sheet2='<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>NAME</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Reordered Name</t></is></c></row></sheetData></worksheet>';
  const sheet3='<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>USER_ID</t></is></c><c r="B1" t="inlineStr"><is><t>USERNAME</t></is></c></row><row r="2"><c r="A2" t="n"><v>999999</v></c><c r="B2" t="inlineStr"><is><t>correct_profile</t></is></c></row></sheetData></worksheet>';
  const sheet4='<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>COLLECTION_ID</t></is></c><c r="B1" t="inlineStr"><is><t>TITLE</t></is></c></row><row r="2"><c r="A2" t="n"><v>77</v></c><c r="B2" t="inlineStr"><is><t>Rel Space</t></is></c></row></sheetData></worksheet>';
  const parsed=pplx.parseWorkbook({
    workbookXml,
    relsXml,
    sheets:{
      'xl/worksheets/sheet1.xml':sheet1,
      'xl/worksheets/sheet2.xml':sheet2,
      'xl/worksheets/sheet3.xml':sheet3,
      'xl/worksheets/sheet4.xml':sheet4
    }
  });
  assert.deepEqual([...parsed.accounts],['perplexity:999999']);
  assert.equal(parsed.users[0].username,'correct_profile');
  assert.equal(parsed.users[0].full_name,'Reordered Name');
  assert.equal(parsed.projects[0].name,'Rel Space');
  assert.ok(parsed.warnings.includes('xlsx_non_worksheet_skipped:Chart Sheet'));
  assert.ok(parsed.warnings.includes('xlsx_sheet_unmapped:Missing Sheet'));

  const mismatch=pplx.parseWorkbook({
    workbookXml:'<workbook><sheets><sheet name="User Profile" sheetId="1"/><sheet name="Other" sheetId="2"/></sheets></workbook>',
    sheets:{'xl/worksheets/sheet1.xml':'<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>FOO</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>bar</t></is></c></row></sheetData></worksheet>'}
  });
  assert.ok(mismatch.warnings.includes('xlsx_sheet_count_mismatch:2:1'));
  assert.ok(mismatch.warnings.includes('xlsx_sheet_unmapped:Other'));
});

test('perplexity format matches XLSX sheet names case-insensitively (#55)',()=>{
  const pplx=loadPerplexity();
  const workbookXml='<workbook><sheets><sheet sheetId="1" name="User profile" r:id="rId1"/><sheet sheetId="2" name="Account information" r:id="rId2"/><sheet sheetId="3" name="Collections &amp; shared content" r:id="rId3"/></sheets></workbook>';
  const relsXml='<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/></Relationships>';
  const sheet1='<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>USER_ID</t></is></c><c r="B1" t="inlineStr"><is><t>USERNAME</t></is></c></row><row r="2"><c r="A2" t="n"><v>555111</v></c><c r="B2" t="inlineStr"><is><t>lower_case_user</t></is></c></row></sheetData></worksheet>';
  const sheet2='<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>NAME</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Lower Account</t></is></c></row></sheetData></worksheet>';
  const sheet3='<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>COLLECTION_ID</t></is></c><c r="B1" t="inlineStr"><is><t>TITLE</t></is></c></row><row r="2"><c r="A2" t="n"><v>321</v></c><c r="B2" t="inlineStr"><is><t>Lower Space</t></is></c></row></sheetData></worksheet>';
  const parsed=pplx.parseWorkbook({
    workbookXml,
    relsXml,
    sheets:{
      'xl/worksheets/sheet1.xml':sheet1,
      'xl/worksheets/sheet2.xml':sheet2,
      'xl/worksheets/sheet3.xml':sheet3
    }
  });
  assert.deepEqual([...parsed.accounts],['perplexity:555111']);
  assert.equal(parsed.users[0].username,'lower_case_user');
  assert.equal(parsed.users[0].full_name,'Lower Account');
  assert.equal(parsed.projects[0].name,'Lower Space');
  assert.deepEqual([...parsed.warnings],[]);
});

test('perplexity format handles self-closing empty XLSX cells without swallowing or shifting later columns (#82)',()=>{
  const pplx=loadPerplexity();
  const workbookXml='<workbook><sheets><sheet sheetId="1" name="Collections &amp; Shared Content" r:id="rId1"/><sheet sheetId="2" name="Account Information" r:id="rId2"/></sheets></workbook>';
  const relsXml='<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>';
  const sharedStringsXml='<sst><si><t>FirstVal</t></si><si><t>ThirdVal</t></si><si><t>FourthVal</t></si></sst>';
  const sheet1='<worksheet><sheetData>'
    +'<row r="1"><c r="A1" t="inlineStr"><is><t>COLLECTION_ID</t></is></c><c r="B1" t="inlineStr"><is><t>DESCRIPTION</t></is></c><c r="C1" t="inlineStr"><is><t>TITLE</t></is></c><c r="D1" t="inlineStr"><is><t>EXTRA</t></is></c></row>'
    +'<row r="2"><c r="A2" t="n"><v>99</v></c><c r="B2" t="s"/><c r="C2" t="s"><v>1</v></c></row>'
    +'<row r="3"><c r="A3" t="n"><v>100</v></c><c r="B3" s="1"/><c r="C3" t="inlineStr"><is><t>InlineTitle</t></is></c></row>'
    +'<row r="4"><c r="A4" t="n"><v>101</v></c><c r="B4" s="1"/><c r="C4" s="2"/><c r="D4" t="s"><v>2</v></c></row>'
    +'</sheetData></worksheet>';
  const sheet2='<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>USERNAME</t></is></c><c r="B1" t="inlineStr"><is><t>EMAIL</t></is></c></row><row r="2"><c r="A2" t="s"/><c r="B2" t="inlineStr"><is><t>user@example.test</t></is></c></row></sheetData></worksheet>';
  const parsed=pplx.parseWorkbook({
    workbookXml,
    relsXml,
    sharedStringsXml,
    sheets:{
      'xl/worksheets/sheet1.xml':sheet1,
      'xl/worksheets/sheet2.xml':sheet2
    }
  });
  assert.equal(parsed.projects.length,3);
  assert.equal(parsed.projects[0].name,'ThirdVal');
  assert.equal(parsed.projects[0].description,'');
  assert.equal(parsed.projects[1].name,'InlineTitle');
  assert.equal(parsed.projects[2].name,'Perplexity Space 101');
  assert.deepEqual([...parsed.accounts],['perplexity:user@example.test']);
  assert.equal(parsed.users[0].uuid,'perplexity:user@example.test');
  assert.equal(parsed.users[0].username,'');
});
