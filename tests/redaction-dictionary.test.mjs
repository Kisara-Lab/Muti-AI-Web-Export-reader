import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source =
  fs.readFileSync(new URL('../src/redaction-dictionary.js', import.meta.url), 'utf8') + '\n' +
  fs.readFileSync(new URL('../src/redaction-rules.js', import.meta.url), 'utf8') + '\n' +
  fs.readFileSync(new URL('../src/worker-core.js', import.meta.url), 'utf8') +
  ';({core: workerDomainCore(), dict: redactionDictionaryCore()})';

const {core, dict} = vm.runInNewContext(source, {structuredClone, Map, Set, Blob});
const sample = text => ({name: 'Synthetic', chat_messages: [{uuid: 'm', sender: 'human', content: [{type: 'text', text}]}]});
const outText = res => res.conv.chat_messages[0].content[0].text;

test('built-in dictionary packs load with ai_cloud, dev_infra, and pii_personal', () => {
  const packs = core.dictionaryPacks();
  assert.equal(JSON.stringify(packs.map(p => p.id)), JSON.stringify(['ai_cloud', 'dev_infra', 'pii_personal']));
  assert.equal(packs.find(p => p.id === 'ai_cloud').defaultEnabled, true);
  assert.equal(packs.find(p => p.id === 'dev_infra').defaultEnabled, true);
  assert.equal(packs.find(p => p.id === 'pii_personal').defaultEnabled, false);
  assert.ok(packs.every(p => p.count > 20));
});

test('Aho-Corasick matcher compiles and scans 20,000+ terms in linear time', () => {
  const bigList = Array.from({length: 20000}, (_, i) => `internal_codename_${i}_secret`);
  const parsed = dict.parseImportedDictionary(bigList);
  assert.equal(parsed.length, 20000);
  const t0 = performance.now();
  const compiled = dict.compile(['ai_cloud'], parsed);
  const body = 'ordinary prose '.repeat(500) + ' internal_codename_19999_secret ' + 'more prose '.repeat(500);
  const hits = compiled.matcher.search(body);
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 1500, `Expected <1500ms, got ${elapsed}ms`);
  assert.equal(hits.length, 1);
  assert.equal(body.slice(hits[0].start, hits[0].end), 'internal_codename_19999_secret');
});

test('built-in key_value, internal hostnames, placeholder exclusion, and pii_personal toggle work accurately', () => {
  const input = [
    'DEEPSEEK_API_KEY=synth_secret_987654',
    'OPENAI_API_KEY=your-api-key',
    'endpoint: https://api.staging.internal/v1/health',
    '身份证号: 110101199001011234_synth'
  ].join('\n');

  const defaultRes = outText(core.redactConversation(sample(input)));
  assert.ok(!defaultRes.includes('synth_secret_987654'));
  assert.ok(defaultRes.includes('your-api-key'), 'Placeholder should not be over-redacted');
  assert.ok(!defaultRes.includes('api.staging.internal'));
  assert.ok(defaultRes.includes('[REDACTED:内网域名]'));
  assert.ok(defaultRes.includes('110101199001011234_synth'), 'pii_personal is opt-in by default');

  const piiRes = outText(core.redactConversation(sample(input), 'standard', false, {
    dictionaryPacks: ['ai_cloud', 'dev_infra', 'pii_personal']
  }));
  assert.ok(!piiRes.includes('110101199001011234_synth'));
});

test('expanded AI/cloud token regexes and high-entropy heuristic detect secrets safely', () => {
  const tokens = [
    'hf_' + 'A'.repeat(24),
    'r8_' + 'B'.repeat(24),
    'gsk_' + 'C'.repeat(24),
    'nvapi-' + 'D'.repeat(24),
    'pplx-' + 'E'.repeat(24),
    'CUSTOM_VAR="x9K#mP2$vL8@qR5!wZ3&nB7"'
  ].join('\n');

  const res = core.redactConversation(sample(tokens), 'standard', false, {entropyDetection: true});
  const out = outText(res);
  for (const line of tokens.split('\n')) {
    const val = line.includes('=') ? 'x9K#mP2$vL8@qR5!wZ3&nB7' : line;
    assert.ok(!out.includes(val), `Expected ${val.slice(0, 8)} to be redacted`);
  }
  assert.ok(res.stats['高熵凭据候选'] >= 1);
});

test('allowHashes suppresses false positives without exposing plaintext in preview matches', async () => {
  const conv = sample('Internal host: safe-docs.local and real-secret.internal');
  const first = await core.redactAsync(structuredClone(conv), 'standard', false, async () => {}, true);
  assert.equal(first.total, 2);
  assert.ok(first.matches.every(m => typeof m.allowKey === 'string' && m.allowKey.startsWith('h_')));
  assert.ok(!JSON.stringify(first).includes('safe-docs.local'));

  const allowKey = first.matches[0].allowKey;
  const second = core.redactConversation(conv, 'standard', false, {allowHashes: [allowKey]});
  assert.equal(second.total, 1);
  assert.ok(outText(second).includes('safe-docs.local'));
  assert.ok(!outText(second).includes('real-secret.internal'));
});

test('TXT, CSV, and JSON dictionary parsers respect caseSensitive and wholeWord flags', () => {
  const csv = 'term,label,caseSensitive,wholeWord\n# comment\nAPI,项目缩写,true,true\nProjectOmega,项目代号,false,false';
  const parsed = dict.parseImportedDictionary(csv);
  assert.equal(parsed.length, 2);
  const res = outText(core.redactConversation(sample('RAPID api API projectomega'), 'standard', false, {
    dictionaryPacks: [],
    importedTerms: parsed
  }));
  assert.equal(res, 'RAPID api [REDACTED:项目缩写] [REDACTED:项目代号]');
});

test('expanded domestic AI, SaaS tokens, infra domains, and PII fields are covered without false positives', () => {
  const input = [
    'SILICONFLOW_API_KEY=synth_sf_123456',
    'FEISHU_APP_SECRET=synth_fs_secret',
    'WECHAT_PAY_API_V3_KEY=synth_wx_v3',
    'csk-' + 'X'.repeat(24),
    'lin_api_' + 'Y'.repeat(24),
    'phc_' + 'Z'.repeat(24),
    'redis://cache.prod.internal:6379',
    'consul: auth.service.consul',
    'iban: DE89370400440532013000_synth',
    '病历号: MRN_998877_synth'
  ].join('\n');

  const res = core.redactConversation(sample(input), 'standard', false, {
    dictionaryPacks: ['ai_cloud', 'dev_infra', 'pii_personal']
  });
  const out = outText(res);
  for (const secret of ['synth_sf_123456', 'synth_fs_secret', 'synth_wx_v3', 'csk-' + 'X'.repeat(24), 'lin_api_' + 'Y'.repeat(24), 'phc_' + 'Z'.repeat(24), 'cache.prod.internal', 'auth.service.consul', 'DE89370400440532013000_synth', 'MRN_998877_synth']) {
    assert.ok(!out.includes(secret), `Expected ${secret} to be redacted`);
  }
});

test('18-digit ID card, Luhn bank card, CVV, expiry date, and 9-char passport are redacted in standard mode', () => {
  // Valid GB 11643-1999 checksum synthetic ID: 11010519491231002X
  const input = [
    'ID: 11010519491231002X',
    'Card: 4111111111111111',
    'CVV: 842',
    '有效期: 12/28',
    'Valid Thru: 05/2029',
    '护照号: E12345678',
    'Passport No: G98765432'
  ].join('\n');

  const res = core.redactConversation(sample(input));
  const out = outText(res);
  for (const secret of ['11010519491231002X', '4111111111111111', '842', '12/28', '05/2029', 'E12345678', 'G98765432']) {
    assert.ok(!out.includes(secret), `Expected ${secret} to be redacted`);
  }
  assert.ok(res.stats['身份证件'] >= 1);
  assert.ok(res.stats['银行卡号'] >= 1);
  assert.ok(res.stats['银行卡安全码'] >= 1);
  assert.ok(res.stats['银行卡有效期'] >= 2);
  assert.ok(res.stats['护照号'] >= 2);
});

test('HK/TW IDs, SSN, HK/TW travel permits, USCC, IBAN, VIN, license plate, IMEI, and ICCID are checksum-verified', () => {
  const input = [
    'HKID: C123456(9)',
    'TWID: A123456789',
    'SSN: 123-45-6789',
    'Permit: H12345678',
    'USCC: 91350100M000100Y43',
    'IBAN: DE89 3704 0044 0532 0130 00',
    'CardSpaced: 4111-1111-1111-1111',
    'VIN: 1M8GDM9AXKP042788',
    'Plate: 京AD12345',
    'IMEI: 490154203237518',
    'ICCID: 89860012345678901238',
    '89860012345678901238',
    'InvalidUSCC: 91350100M000100Y44',
    'InvalidVIN: 1M8GDM9A0KP042788'
  ].join('\n');

  const res = core.redactConversation(sample(input));
  const out = outText(res);
  for (const secret of [
    'C123456(9)', 'A123456789', '123-45-6789', 'H12345678',
    '91350100M000100Y43', 'DE89 3704 0044 0532 0130 00', '4111-1111-1111-1111',
    '1M8GDM9AXKP042788', '京AD12345', '490154203237518', '89860012345678901238'
  ]) {
    assert.ok(!out.includes(secret), `Expected ${secret} to be redacted`);
  }
  assert.ok(out.includes('91350100M000100Y44'), 'Invalid USCC checksum should not be redacted');
  assert.ok(out.includes('1M8GDM9A0KP042788'), 'Invalid VIN checksum should not be redacted');
});

test('MAC variants, student/employee IDs, gender, postal codes, honorific names, and strict URL/IP/CIDR/port rules', () => {
  const stdInput = [
    'MAC: a4:83:e7:12:34:56',
    'CiscoMAC: 001b.4411.3ab7',
    '学号: 202601020304',
    '工号: EMP-98765',
    '性别: 女',
    '邮编: 100084',
    'ZIP: 94107-1234',
    '收件人: 李四',
    '李先生请确认'
  ].join('\n');

  const stdRes = core.redactConversation(sample(stdInput), 'standard', false);
  const stdOut = outText(stdRes);
  for (const val of ['a4:83:e7:12:34:56', '001b.4411.3ab7', '202601020304', 'EMP-98765', '100084', '94107-1234', '李四']) {
    assert.ok(!stdOut.includes(val), `Standard mode expected ${val} to be redacted`);
  }
  assert.ok(stdRes.stats['性别'] >= 1);
  assert.ok(stdRes.stats['邮政编码'] >= 2);
  assert.ok(stdRes.candidateTotal >= 1, '李先生 should produce context candidate');

  const strictInput = [
    'endpoint: 192.168.10.25:8080',
    'cidr: 10.20.0.0/16',
    'ipv6port: [2001:db8::1]:8443',
    'localhost:3000/api',
    'redis-master:6379',
    'docker run -p 9090:80 app',
    '监听端口: 6379',
    'wss://socket.example.cloud:8443/stream',
    'sub.domain.tech:8080/health',
    'P.O. Box 45210',
    'time: 12:34:56'
  ].join('\n');

  const strictRes = core.redactConversation(sample(strictInput), 'standard', true);
  const strictOut = outText(strictRes);
  for (const val of ['192.168.10.25', '8080', '10.20.0.0/16', '2001:db8::1', '8443', 'localhost:3000', 'redis-master:6379', '9090:80', '6379', 'socket.example.cloud', 'sub.domain.tech', 'P.O. Box 45210']) {
    assert.ok(!strictOut.includes(val), `Strict mode expected ${val} to be redacted`);
  }
  assert.ok(strictOut.includes('12:34:56'), 'Timestamps must not be redacted by port/IP rules');
});

test('strict mode comprehensively redacts Windows/macOS/Linux disk paths, spaces, UNC, env, tilde, and relative paths', () => {
  const input = [
    'WinSpace: "C:\\Program Files (x86)\\My App\\secret.key"',
    'WinUnquoted: D:\\Work Projects\\Core Repo\\notes.txt',
    'WinEnv: %USERPROFILE%\\.ssh\\config',
    'UNC: \\\\192.168.1.50\\shared\\private\\dump.sql',
    'MacVol: "/Volumes/External SSD/Backups/vault.db"',
    'MacApp: /Applications/SecretTool.app/Contents/MacOS/app',
    'LinuxDir: /nix/store/abcdef-pkg/bin/tool',
    'Tilde: ~/Documents/private_notes.md',
    'HomeVar: $HOME/.aws/credentials',
    'RelPath: ./config/prod.env and ../keys/cert.pem',
    '工作目录: /custom/team-disk/service-repo'
  ].join('\n');

  const res = core.redactConversation(sample(input), 'standard', true);
  const out = outText(res);
  for (const val of [
    'Program Files (x86)', 'My App', 'secret.key',
    'Work Projects', 'Core Repo', 'notes.txt',
    'USERPROFILE', '.ssh', 'shared', 'dump.sql',
    'External SSD', 'Backups', 'vault.db',
    'SecretTool.app', '/nix/store', 'private_notes.md',
    'credentials', 'prod.env', 'cert.pem', 'team-disk', 'service-repo'
  ]) {
    assert.ok(!out.includes(val), `Expected disk path segment ${val} to be redacted`);
  }
});

test('domestic cloud keys, Feishu/DingTalk/WeCom webhooks, SSH/certs, ARN, terminal prompts, landlines, DOB, UK NINO, CA SIN, SWIFT, GPS, and encoded credentials are redacted', () => {
  const stdInput = [
    'LTAI' + 'A1b2C3d4E5f6G7h8',
    'AKID' + 'X9y8Z7w6V5u4T3s2R1',
    'hv' + 's.' + 'A'.repeat(24),
    'https://open.feishu.cn/open-apis/bot/v2/hook/synth-feishu-hook',
    'https://oapi.dingtalk.com/robot/send?access_token=synth_ding_token',
    'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=synth-wecom-key',
    'ssh-ed25519 ' + 'A'.repeat(44) + ' alice@macbook.local',
    'arn:aws:iam::123456789012:user/alice-dev',
    '/subscriptions/11111111-2222-3333-4444-555555555555/resourceGroups/prod-rg',
    '//registry.npmjs.org/:_authToken=npm_synth_token_123456',
    '{"auth": "dXNlcjpzdXBlcnNlY3JldHBhc3N3b3Jk"}',
    '座机: 010-88886666',
    '出生日期: 1995-08-12',
    'UK NINO: AB123456C',
    'SIN: 046 454 286',
    'SWIFT: ICBKCNBJ',
    '运单号: SF1234567890123',
    'encoded=postgresql%3A%2F%2Fadmin%3Asecret%40db.internal%2Fapp'
  ].join('\n');

  const stdRes = core.redactConversation(sample(stdInput), 'standard', false);
  const stdOut = outText(stdRes);
  for (const s of [
    'LTAI' + 'A1b2C3d4E5f6G7h8',
    'AKID' + 'X9y8Z7w6V5u4T3s2R1',
    'hv' + 's.' + 'A'.repeat(24),
    'synth-feishu-hook',
    'synth_ding_token',
    'synth-wecom-key',
    'alice@macbook.local',
    '123456789012',
    '11111111-2222-3333-4444-555555555555',
    'npm_synth_token_123456',
    'dXNlcjpzdXBlcnNlY3JldHBhc3N3b3Jk',
    '010-88886666',
    '1995-08-12',
    'AB123456C',
    '046 454 286',
    'ICBKCNBJ',
    'SF1234567890123',
    'admin%3Asecret'
  ]) {
    assert.ok(!stdOut.includes(s), `Standard mode expected ${s} to be redacted`);
  }

  const strictInput = [
    'alice@MacBook-Pro:~/secret-repo$ ls',
    'git@github.com:private-org/core-app.git',
    '123456789012.dkr.ecr.us-east-1.amazonaws.com/app:v1',
    'GPS: 31.2304, 121.4737',
    'path=file%3A%2F%2F or %2FUsers%2Falice%2Fkeys%2Fid_rsa',
    'winenc=C%3A%5CUsers%5Calice%5Csecret.txt'
  ].join('\n');

  const strictRes = core.redactConversation(sample(strictInput), 'standard', true);
  const strictOut = outText(strictRes);
  for (const s of ['alice@MacBook-Pro', 'private-org/core-app.git', '123456789012.dkr.ecr', '31.2304', '121.4737', '%2FUsers%2Falice', 'C%3A%5CUsers%5Calice']) {
    assert.ok(!strictOut.includes(s), `Strict mode expected ${s} to be redacted`);
  }
});

test('allowHashes suppresses REDACTION_METADATA and SECRET_KEY findings end-to-end (#59)', async () => {
  const conv = {
    uuid: 'meta-allow-1',
    name: 'Metadata Allow Test',
    chat_messages: [{
      uuid: 'm1',
      sender: 'assistant',
      file_path: 'src/app.js',
      tool_input: {cmd: 'echo ok'},
      structured_content: {password: 'my-test-secret'},
      content: [{type: 'text', text: 'Done'}]
    }]
  };
  const scan = await core.redactAsync(structuredClone(conv), 'standard', false, async () => {}, true);
  const metaMatch = scan.matches.find(m => m.label === 'metadata' && m.path.endsWith('.file_path'));
  const secretMatch = scan.matches.find(m => m.label === '凭据或令牌');
  assert.ok(metaMatch && metaMatch.allowKey.startsWith('h_'));
  assert.ok(secretMatch && secretMatch.allowKey.startsWith('h_'));

  const allowRes = core.redactConversation(conv, 'standard', false, {
    allowHashes: [metaMatch.allowKey, secretMatch.allowKey]
  });
  assert.equal(allowRes.conv.chat_messages[0].file_path, 'src/app.js');
  assert.equal(allowRes.conv.chat_messages[0].structured_content.password, 'my-test-secret');
});

test('compileDictionaryCached invalidates when middle imported term changes (#63)', () => {
  const terms = Array.from({length: 20}, (_, i) => ({term: `SecretMidTerm_${i}`, label: '导入密词'}));
  const conv = sample('Text contains ModifiedMidTerm_10 inside.');
  const before = core.redactConversation(conv, 'standard', false, {dictionaryPacks: [], importedTerms: terms});
  assert.equal(outText(before), 'Text contains ModifiedMidTerm_10 inside.');

  const modified = terms.map((item, idx) => idx === 10 ? {term: 'ModifiedMidTerm_10', label: '导入密词'} : item);
  const after = core.redactConversation(conv, 'standard', false, {dictionaryPacks: [], importedTerms: modified});
  assert.equal(outText(after), 'Text contains [REDACTED:导入密词] inside.');
});

test('strict host:port and license plate rules avoid YAML/acronym false positives (#69)', () => {
  const cleanText = 'score:95 timeout:30 Note:2024 version:10 使用云AWSLAMBDA和新CDN2024';
  const cleanRes = core.redactConversation(sample(cleanText), 'standard', true, {dictionaryPacks: []});
  assert.equal(outText(cleanRes), cleanText, 'Benign key:num and tech acronyms must not be redacted');

  const realText = 'db.internal:5432 localhost:3000/api redis-master:6379 plates: 京A88888 沪B1A234 京AD12345 京A·DF1234';
  const realRes = core.redactConversation(sample(realText), 'standard', false);
  const realStrict = core.redactConversation(sample(realText), 'standard', true);
  for (const secret of ['京A88888', '沪B1A234', '京AD12345', '京A·DF1234']) {
    assert.ok(!outText(realRes).includes(secret), `Standard mode missed plate ${secret}`);
  }
  for (const secret of ['db.internal:5432', 'localhost:3000', 'redis-master:6379']) {
    assert.ok(!outText(realStrict).includes(secret), `Strict mode missed host:port ${secret}`);
  }
});

test('CSV dictionary parser strips quotes, unescapes doubled quotes, and keeps unquoted comma phrases (#79)', () => {
  const input = [
    '"北京市,海淀区"',
    '"Alice ""Al"" Smith",姓名,true,true',
    '北京市,海淀区,中关村大街1号',
    'Smith, John'
  ].join('\n');
  const parsed = dict.parseImportedDictionary(input);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].term, '北京市,海淀区');
  assert.equal(parsed[1].term, 'Alice "Al" Smith');
  assert.equal(parsed[1].label, '姓名');
  assert.equal(parsed[1].caseSensitive, true);
  assert.equal(parsed[1].wholeWord, true);
  assert.equal(parsed[2].term, '北京市,海淀区,中关村大街1号');
  assert.equal(parsed[3].term, 'Smith, John');

  const redacted = outText(core.redactConversation(
    sample('住在北京市,海淀区 或 北京市,海淀区,中关村大街1号，联系人 Alice "Al" Smith'),
    'standard',
    false,
    {dictionaryPacks: [], importedTerms: parsed}
  ));
  assert.ok(!redacted.includes('北京市'));
  assert.ok(!redacted.includes('中关村大街1号'));
  assert.ok(!redacted.includes('Alice "Al" Smith'));
});
