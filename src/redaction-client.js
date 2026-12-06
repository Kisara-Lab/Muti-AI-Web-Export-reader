Object.assign(EN,{
  '同时遮罩语境候选':'Also redact context candidates','较弱语境默认保留；开启后一起替换，可能误伤。':'Weak context candidates are preserved by default; enabling this may over-redact.',
  '查找近似写法':'Find similar spellings','仅用于自定义词；包括格式变体与受限的错字匹配。短词只做精确匹配。':'For custom terms only: formatting variants and bounded typo matching. Short terms stay exact.',
  '精确规则':'Exact rule','归一化匹配':'Normalized match','近似匹配':'Similar spelling','语境匹配':'Context match','格式变体':'Formatting variant','词典匹配':'Dictionary match','高熵检测':'High-entropy',
  '将替换数量':'Replacements','未纳入的语境候选数量':'Excluded context candidates','明确命中':'Definite match','语境候选':'Context candidate','未纳入替换':'Preserved',
  '近似扫描未完成，请关闭近似匹配后重新扫描。':'Similarity scan incomplete. Disable similar spellings and scan again.',
  '语境句式与类别结构匹配':'Context phrase and category structure','邮箱混淆写法':'Obfuscated email syntax','号码结构与变体匹配':'Phone structure and formatting variant',
  '自定义词归一化等值匹配':'Normalized custom-term match','自定义词二元组与编辑距离匹配':'Custom-term bigram and edit-distance match'
});
Object.assign(EN,{
  'Webhook 令牌':'Webhook tokens',
  '内嵌二进制':'Embedded binary data','二进制内容不做 OCR，安全导出移除原始数据':'Binary data is not OCR-scanned; original data is omitted from safe exports',
  '一致化名':'Consistent aliases','相同内容使用相同代号，仅在本次导出内有效。':'The same value uses the same alias within this export only.',
  '自定义敏感词':'Custom sensitive text','每行一项，区分大小写，按原文精确替换。最多 100 项；仅保留在当前弹窗，不保存。':'One exact, case-sensitive value per line. Up to 100 values; kept only in this dialog, never saved.',
  '规则扫描不等于匿名化；图片内容不做 OCR。安全 PDF 不嵌入原始附件图片。':'Rule-based scanning does not guarantee anonymity. Image contents are not OCR-scanned; safe PDFs omit original attachment images.',
  '重新扫描':'Scan again','认证凭据':'Authentication credentials','JWT 令牌':'JWT tokens','下载令牌':'Download tokens','连接凭据':'Connection credentials','个人信息字段':'Personal data field',
  '敏感字段名与值同时出现':'Sensitive field and value','官方导出下载令牌':'Official export download token','连接地址中的用户名与密码':'Username and password in a connection URL','认证头或 Cookie':'Authentication header or cookie',
  '敏感格式匹配':'Sensitive format match','格式匹配；强力规则可能误伤':'Format match; aggressive rules may over-redact','用户指定的精确文本':'User-specified exact text','附件图片已从安全导出中省略':'Attachment image omitted from safe export',
  '高熵随机密钥识别':'Detect high-entropy random secrets','在赋值上下文（= / : / Bearer）中识别高熵随机字符串，可能误伤哈希或 ID。':'Detect high-entropy random tokens after assignments (= / : / Bearer); may match hashes or IDs.',
  '高熵凭据候选':'High-entropy credential candidate','高熵随机字符串且位于赋值上下文':'High-entropy token in assignment context',
  '密词词典':'Secret-Word Dictionary','内置词包与导入大词典均由 Aho-Corasick 自动机 O(n) 扫描（支持最高 25,000 词条）。':'Built-in packs and imported dictionaries run on an O(n) Aho-Corasick matcher (up to 25,000 terms).',
  '导入词库 (TXT/CSV/JSON)':'Import (TXT/CSV/JSON)','导出词库 (JSON)':'Export (JSON)','清空导入':'Clear imported',
  '本地保存词典与白名单（默认纯临时，不落盘）':'Persist dictionary & allowlist locally (ephemeral by default)',
  '一键清空本地缓存':'Clear saved data','忽略此项':'Ignore','清空白名单':'Clear allowlist',
  '白名单已忽略':'Allowlisted','内网域名':'Internal domain','个人隐私字段':'Personal privacy field','导入密词':'Imported secret term',
  '护照号':'Passport number','港澳台通行证':'HK/Macau/Taiwan Travel Permit','统一社会信用代码':'Unified Social Credit Code','国际银行账号':'IBAN bank account','银行卡安全码':'Card CVV/CVC','银行卡有效期':'Card expiry date','车架号':'Vehicle VIN',
  '学生证号':'Student ID','工号':'Employee ID','邮政编码':'Postal / ZIP code','性别':'Gender','网络端口':'Network port','姓氏与称谓特征匹配':'Surname and honorific feature match',
  '云资源标识':'Cloud resource ID','联系电话':'Phone / Landline','纳税编号':'Taxpayer ID','银行代码':'SWIFT / BIC code','商户或订单标识':'Merchant / Tracking ID','出生日期':'Date of birth','位置坐标':'GPS coordinates','主机与用户标识':'User@host prompt',
  '场景预设':'Presets','平衡标准':'Balanced','日志分享':'Share Logs','全量归档':'Full Privacy Archive',
  '额外匹配姓名、学校、单位、地址、证件、账号、网址、IP、端口与磁盘路径等宽泛信息。':'Also redacts broad personal info, URLs, domains, IPs, ports, and disk paths.',
  '已启用词条':'Active terms','已导入':'Imported','密词词典键值对命中':'Built-in dictionary key-value match','内置内网域名后缀词典命中':'Internal domain suffix match','内置 AI / 云厂商凭据词典命中':'Built-in AI / cloud credential key match','内置研发凭据键名命中':'Built-in dev credential key match','内置个人隐私字段词典命中':'Built-in personal privacy field match','用户导入密词词典':'User-imported dictionary term',
  '命令行密码参数':'CLI password argument','命令行基本认证凭据':'CLI basic-auth credentials','命令认证口令':'Command authentication password',
  '已截断':'Truncated','部分导出详情因长度/层级限制已截断，完整内容见原始导出包。':'Some export details were truncated due to size or depth limits; see the original export package for full data.',
  '部分导出详情已截断，完整数据见原始导出包':'Some export details were truncated; see the original export package for full data','组件详情已截断':'Component details truncated','工具输入':'Tool input','工具输出':'Tool output','错误':'Error','无效链接':'Invalid link','跳过损坏的对话记录':'Skipped malformed conversation records',
  '本地保存词典与白名单（默认纯临时；开启后词条将明文存于本浏览器 localStorage）':'Persist dictionary & allowlist (ephemeral by default; imported terms are stored in plaintext in browser localStorage)',
  '提示：导入词条以明文保存在本浏览器 localStorage 中（上限 {max} 条），共用设备请在使用后点击「一键清空本地缓存」。':'Notice: imported terms are stored in plaintext in this browser\'s localStorage (cap: {max}); click "Clear saved data" before leaving a shared device.',
  '（已仅保存前 {max} 条）':' (saved first {max} terms only)',
  '本地保存失败（浏览器存储配额不足或隐私模式限制），词典仅在本次会话生效。':'Failed to persist locally (storage quota exceeded or private browsing); dictionary remains session-only.',
  '本地保存失败（浏览器存储配额不足或隐私模式限制）。已保留上次保存的词典，本次修改仅在当前会话生效。':'Failed to persist locally (storage quota exceeded or private browsing). Previously saved dictionary was preserved; current changes apply to this session only.',
  '本地保存失败（浏览器存储配额不足或隐私模式限制），本地已保存的词典可能已丢失，请先导出备份后重试。':'Failed to persist locally (storage quota exceeded or private browsing); previously saved dictionary may have been lost. Export a backup before retrying.'
});
const REDACTION_PERSIST_KEY='cv-redaction-persist';
const REDACTION_PACKS_KEY='cv-redaction-dict-packs';
const REDACTION_TERMS_KEY='cv-redaction-dict-terms';
const REDACTION_ALLOW_KEY='cv-redaction-allow-hashes';
const MAX_PERSISTED_TERMS=2000;
const MAX_PERSISTED_ALLOW=2000;
let sessionRedactionState=null;
function getSessionRedactionState(core){
  const packs=core.dictionaryPacks();
  const defaultPackIds=packs.filter(p=>p.defaultEnabled).map(p=>p.id);
  if(sessionRedactionState)return sessionRedactionState;
  let persist=false,enabledPacks=[...defaultPackIds],importedTerms=[],allowHashes=[],storageError='';
  try{
    persist=localStorage.getItem(REDACTION_PERSIST_KEY)==='1';
    if(persist){
      const savedPacks=JSON.parse(localStorage.getItem(REDACTION_PACKS_KEY)||'null');
      if(Array.isArray(savedPacks))enabledPacks=savedPacks.filter(id=>packs.some(p=>p.id===id));
      const savedTerms=JSON.parse(localStorage.getItem(REDACTION_TERMS_KEY)||'null');
      if(Array.isArray(savedTerms))importedTerms=core.parseImportedDictionary(savedTerms).slice(0,MAX_PERSISTED_TERMS);
      const savedAllow=JSON.parse(localStorage.getItem(REDACTION_ALLOW_KEY)||'null');
      if(Array.isArray(savedAllow))allowHashes=savedAllow.filter(s=>typeof s==='string').slice(-MAX_PERSISTED_ALLOW);
    }
  }catch(err){persist=false;storageError=err?.message||String(err);}
  sessionRedactionState={persist,enabledPacks,importedTerms,allowHashes,storageError};
  return sessionRedactionState;
}
function syncPersistedRedactionState(state,opts={}){
  const keys=[REDACTION_PERSIST_KEY,REDACTION_PACKS_KEY,REDACTION_TERMS_KEY,REDACTION_ALLOW_KEY];
  if(!state.persist){
    if(opts.clearIfDisabled===false)return{ok:true,truncated:false,error:''};
    try{
      for(const k of keys)localStorage.removeItem(k);
      return{ok:true,truncated:false,error:''};
    }catch(err){return{ok:false,truncated:false,hadPrevious:false,restored:false,error:err?.message||String(err)};}
  }
  const rawTerms=Array.isArray(state.importedTerms)?state.importedTerms:[];
  const rawAllow=Array.isArray(state.allowHashes)?state.allowHashes:[];
  const toSave=rawTerms.slice(0,MAX_PERSISTED_TERMS);
  const allowToSave=rawAllow.slice(-MAX_PERSISTED_ALLOW);
  const truncated=rawTerms.length>MAX_PERSISTED_TERMS||rawAllow.length>MAX_PERSISTED_ALLOW;
  let backup=null,hadPrevious=false;
  try{
    backup=new Map(keys.map(k=>[k,localStorage.getItem(k)]));
    hadPrevious=[...backup.values()].some(v=>v!==null);
  }catch{backup=new Map();}
  try{
    if(backup.get(REDACTION_TERMS_KEY)!==null)localStorage.removeItem(REDACTION_TERMS_KEY);
    localStorage.setItem(REDACTION_TERMS_KEY,JSON.stringify(toSave));
    localStorage.setItem(REDACTION_ALLOW_KEY,JSON.stringify(allowToSave));
    localStorage.setItem(REDACTION_PACKS_KEY,JSON.stringify(state.enabledPacks));
    localStorage.setItem(REDACTION_PERSIST_KEY,'1');
    return{ok:true,truncated,error:''};
  }catch(err){
    let restored=hadPrevious;
    for(const k of keys){try{localStorage.removeItem(k);}catch{}}
    for(const [k,oldVal]of backup){
      if(oldVal===null)continue;
      try{localStorage.setItem(k,oldVal);}catch{restored=false;}
    }
    return{ok:false,truncated:false,hadPrevious,restored,error:err?.message||String(err)};
  }
}
function redactConversation(conv,style='standard',strict=false,options={}){const core=workerDomainCore();core.configure({lang:currentLang,labels:EN});return core.redactConversation(conv,style,strict,options);}
function redactionDialog(conv){
  const core=workerDomainCore();core.configure({lang:currentLang,labels:EN});
  const packsMeta=core.dictionaryPacks(),store=getSessionRedactionState(core);
  const host=document.getElementById('redaction-modal'),generation=dataWorkerGeneration,previousFocus=document.activeElement;
  let style='standard',strict=false,includeContextCandidates=false,customSimilarity=false,entropyDetection=false,version=0,closed=false,lastScan=null,timer,resolveDialog;
  let enabledPacks=new Set(store.enabledPacks),importedTerms=[...store.importedTerms],allowHashes=[...store.allowHashes],persistLocal=store.persist;
  const promise=new Promise(resolve=>{resolveDialog=resolve;});
  const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
  const button=(text,action,className)=>{const node=el('button',className,text);node.type='button';if(action)node.dataset.action=action;return node;};
  const backdrop=el('div','redaction-backdrop'),dialog=el('section','redaction-dialog');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby','redaction-title');
  const title=el('h2',null,'🔐 '+t('脱敏预览'));title.id='redaction-title';dialog.append(title,el('p',null,t('仅展示遮罩后的片段；原始敏感值不会出现在预览中。')));
  const presets=el('div','redaction-presets');presets.append(el('span','redaction-presets-label',t('场景预设')+':'));
  for(const [id,label]of [['balanced','平衡标准'],['logs','日志分享'],['archive','全量归档']]){
    const pBtn=button(t(label),null,'redaction-preset-chip');pBtn.dataset.preset=id;presets.append(pBtn);
  }
  dialog.append(presets);
  const styles=el('div','redaction-styles');for(const [value,label,example]of [['standard','标准脱敏','[REDACTED:类型]'],['scp','SCP 档案模式','████ / '+t('数据删除')],['pseudonym','一致化名','[ID_1] / [ID_2]']]){const node=button(undefined,null,'redaction-style');node.dataset.style=value;node.append(el('b',null,t(label)),el('span',null,example));styles.append(node);}
  dialog.append(styles,el('p',null,t('相同内容使用相同代号，仅在本次导出内有效。')));
  const strengthButton=button(undefined,'strength','redaction-strength');strengthButton.append(el('b',null,'⚠️ '+t('强力隐私过滤（可能误伤）')),el('span',null,t('额外匹配姓名、学校、单位、地址、证件、账号、网址、IP、端口与磁盘路径等宽泛信息。')));dialog.append(strengthButton);
  for(const [action,label,help]of [['context','同时遮罩语境候选','较弱语境默认保留；开启后一起替换，可能误伤。'],['similarity','查找近似写法','仅用于自定义词；包括格式变体与受限的错字匹配。短词只做精确匹配。'],['entropy','高熵随机密钥识别','在赋值上下文（= / : / Bearer）中识别高熵随机字符串，可能误伤哈希或 ID。']]){const toggle=button(undefined,action,'redaction-strength');toggle.append(el('b',null,t(label)),el('span',null,t(help)));dialog.append(toggle);}

  const dictBox=el('div','redaction-dict');
  const dictHead=el('div','redaction-dict-head'),dictTitle=el('b',null,'📚 '+t('密词词典')),dictStats=el('span','redaction-dict-stats');dictHead.append(dictTitle,dictStats);
  const dictHelp=el('p','redaction-dict-help',t('内置词包与导入大词典均由 Aho-Corasick 自动机 O(n) 扫描（支持最高 25,000 词条）。'));
  const packBar=el('div','redaction-dict-packs');
  for(const p of packsMeta){
    const chip=button(undefined,null,'redaction-pack-chip');
    chip.dataset.pack=p.id;
    chip.title=currentLang==='en'?p.enDescription:p.description;
    chip.append(el('span',null,(currentLang==='en'?p.enName:p.name)+' ('+p.count+')'));
    packBar.append(chip);
  }
  const dictActions=el('div','redaction-dict-actions');
  const fileInput=document.createElement('input');fileInput.type='file';fileInput.accept='.txt,.csv,.json,text/plain,application/json';fileInput.style.display='none';
  const importBtn=button(t('导入词库 (TXT/CSV/JSON)'),'import-dict','redaction-mini-btn');
  const exportBtn=button(t('导出词库 (JSON)'),'export-dict','redaction-mini-btn');
  const clearImportedBtn=button(t('清空导入'),'clear-imported','redaction-mini-btn');
  dictActions.append(fileInput,importBtn,exportBtn,clearImportedBtn);
  const persistRow=el('div','redaction-dict-persist');
  const persistLabel=el('label','redaction-persist-label');
  const persistCb=document.createElement('input');persistCb.type='checkbox';persistCb.checked=persistLocal;
  persistLabel.append(persistCb,el('span',null,t('本地保存词典与白名单（默认纯临时；开启后词条将明文存于本浏览器 localStorage）')));
  const clearSavedBtn=button(t('一键清空本地缓存'),'clear-saved','redaction-mini-btn');
  persistRow.append(persistLabel,clearSavedBtn);
  const persistWarn=el('div','redaction-persist-warn');persistWarn.setAttribute('role','alert');
  dictBox.append(dictHead,dictHelp,packBar,dictActions,persistRow,persistWarn);
  dialog.append(dictBox);

  const custom=el('label','redaction-custom'),input=el('textarea');input.id='redaction-custom';input.rows=3;input.maxLength=8192;input.autocomplete='off';input.spellcheck=false;custom.append(el('b',null,t('自定义敏感词')),input,el('span',null,t('每行一项，区分大小写，按原文精确替换。最多 100 项；仅保留在当前弹窗，不保存。')));
  const statusNode=el('div','redaction-status');statusNode.setAttribute('role','status');const actions=el('div','redaction-actions'),exportButton=button(t('确认安全导出'),'export','primary');exportButton.disabled=true;actions.append(button(t('取消'),'cancel'),exportButton);
  dialog.append(custom,statusNode,el('div','redaction-results'),el('p','redaction-note',t('规则扫描不等于匿名化；图片内容不做 OCR。安全 PDF 不嵌入原始附件图片。')),actions);if(host._closeAnim){try{host._closeAnim.cancel();}catch(e){}host._closeAnim=null;}backdrop.append(dialog);host.replaceChildren(backdrop);host.style.display='';
  const terms=host.querySelector('textarea'),status=host.querySelector('.redaction-status'),results=host.querySelector('.redaction-results'),confirm=host.querySelector('[data-action="export"]');
  const syncStore=(storeOpts={})=>{
    store.persist=persistLocal;
    store.enabledPacks=[...enabledPacks];
    store.importedTerms=[...importedTerms];
    store.allowHashes=[...allowHashes];
    const saveRes=syncPersistedRedactionState(store,{clearIfDisabled:storeOpts.explicitClear===true});
    if(!saveRes.ok){
      persistLocal=false;store.persist=false;persistCb.checked=false;
      const msgKey=saveRes.hadPrevious
        ?(saveRes.restored?'本地保存失败（浏览器存储配额不足或隐私模式限制）。已保留上次保存的词典，本次修改仅在当前会话生效。':'本地保存失败（浏览器存储配额不足或隐私模式限制），本地已保存的词典可能已丢失，请先导出备份后重试。')
        :'本地保存失败（浏览器存储配额不足或隐私模式限制），词典仅在本次会话生效。';
      store.storageError=msgKey;
      persistWarn.textContent='⚠️ '+t(msgKey);
      persistWarn.className='redaction-persist-warn is-error';
      persistWarn.hidden=false;
    }else if(persistLocal){
      store.storageError='';
      persistWarn.textContent='⚠️ '+t('提示：导入词条以明文保存在本浏览器 localStorage 中（上限 {max} 条），共用设备请在使用后点击「一键清空本地缓存」。',{max:MAX_PERSISTED_TERMS})+(saveRes.truncated?t('（已仅保存前 {max} 条）',{max:MAX_PERSISTED_TERMS}):'');
      persistWarn.className='redaction-persist-warn';
      persistWarn.hidden=false;
    }else{
      persistWarn.textContent=store.storageError?('⚠️ '+t(store.storageError)):'';
      persistWarn.className='redaction-persist-warn'+(store.storageError?' is-error':'');
      persistWarn.hidden=!store.storageError;
    }
    const activePackCount=packsMeta.filter(p=>enabledPacks.has(p.id)).reduce((sum,p)=>sum+p.count,0);
    dictStats.textContent=t('已启用词条')+': '+(activePackCount+importedTerms.length)+' · '+t('已导入')+': '+importedTerms.length;
    clearImportedBtn.disabled=importedTerms.length===0;
    host.querySelectorAll('[data-pack]').forEach(b=>{const on=enabledPacks.has(b.dataset.pack);b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
  };
  const close=value=>{if(closed)return;closed=true;version++;clearTimeout(timer);cancelFeature('task','preview');host.removeEventListener('click',click);host.removeEventListener('keydown',key);previousFocus?.focus();const finishClose=()=>{host._closeAnim=null;host.style.display='none';host.replaceChildren();};const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;if(reduced||typeof dialog.animate!=='function'||typeof backdrop.animate!=='function'){finishClose();}else{backdrop.style.pointerEvents='none';backdrop.animate([{opacity:1},{opacity:0}],{duration:140,easing:'ease-out',fill:'forwards'});const anim=dialog.animate([{opacity:1,transform:'translateY(0) scale(1)'},{opacity:0,transform:'translateY(6px) scale(.97)'}],{duration:140,easing:'cubic-bezier(0.2, 0, 0, 1)',fill:'forwards'});host._closeAnim=anim;anim.onfinish=()=>{if(host._closeAnim===anim)finishClose();};}resolveDialog(value);};
  const scan=async request=>{
    try{
      const result=await featureRequest('task','preview',{...conversationTaskPayload(conv),style,strict,includeContextCandidates,customSimilarity,entropyDetection,dictionaryPacks:[...enabledPacks],importedTerms,allowHashes,customTerms:terms.value});
      if(closed||request!==version)return;if(generation!==dataWorkerGeneration){close(null);return;}
      lastScan=result;status.textContent=t('将替换数量')+': '+result.total+' · '+t('未纳入的语境候选数量')+': '+result.candidateTotal+(result.complete?'':' · '+t('近似扫描未完成，请关闭近似匹配后重新扫描。'));
      const summary=el('div','redaction-summary');for(const [label,count]of Object.entries(result.stats))summary.append(el('span','redaction-chip',t(label)+': '+count));
      for(const [label,count]of Object.entries(result.candidateStats))summary.append(el('span','redaction-chip',t('未纳入替换')+' · '+t(label)+': '+count));
      if(allowHashes.length){
        const allowChip=el('span','redaction-chip redaction-allow-chip');
        allowChip.append(el('span',null,t('白名单已忽略')+': '+allowHashes.length+' '));
        const clrAllow=button(t('清空白名单'),'clear-allow','redaction-chip-btn');
        allowChip.append(clrAllow);
        summary.append(allowChip);
      }
      const methodMap={rule:'精确规则',normalized:'归一化匹配',similar:'近似匹配',context:'语境匹配',format:'格式变体',dictionary:'词典匹配',entropy:'高熵检测'};
      const findings=el('div','redaction-findings');for(const m of result.matches){
        const finding=el('div','redaction-finding'),head=el('div','redaction-finding-head'),headInfo=el('span',null,m.path+' · '+t(methodMap[m.method]||'精确规则')+' · '+t(m.evidence==='candidate'?'语境候选':'明确命中')+(m.applied===false?' · '+t('未纳入替换'):''));
        const headLeft=el('div','redaction-finding-title');headLeft.append(el('b',null,t(m.label)),headInfo);
        head.append(headLeft);
        if(m.allowKey){const ignoreBtn=button(t('忽略此项'),'allow','redaction-allow-btn');ignoreBtn.dataset.allowKey=m.allowKey;head.append(ignoreBtn);}
        finding.append(head,el('div','redaction-preview',m.preview),el('div','redaction-reason',t(m.reason)));findings.append(finding);
      }
      if(!result.matches.length)findings.append(el('div','redaction-finding',t('未发现异常')));results.replaceChildren(summary,findings);confirm.disabled=!result.complete;
    }catch(error){if(closed||request!==version)return;if(generation!==dataWorkerGeneration){close(null);return;}status.textContent=error.name==='AbortError'?t('已取消：已选择更新的数据'):error.message;const retry=document.createElement('button');retry.className='export-button';retry.dataset.action='retry';retry.textContent=t('重新扫描');results.replaceChildren(retry);}
  };
  const queue=(delay=0,storeOpts={})=>{
    syncStore(storeOpts);
    const request=++version;clearTimeout(timer);lastScan=null;confirm.disabled=true;cancelFeature('task','preview');status.textContent=t('扫描中…');results.replaceChildren();
    const activePreset=!strict&&!includeContextCandidates&&!entropyDetection&&!enabledPacks.has('pii_personal')?'balanced':strict&&!includeContextCandidates&&entropyDetection&&!enabledPacks.has('pii_personal')?'logs':strict&&includeContextCandidates&&entropyDetection&&enabledPacks.has('pii_personal')?'archive':'';
    host.querySelectorAll('[data-preset]').forEach(b=>{const active=b.dataset.preset===activePreset;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
    host.querySelectorAll('[data-style]').forEach(b=>{const active=b.dataset.style===style;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
    const strength=host.querySelector('[data-action="strength"]');strength.classList.toggle('active',strict);strength.setAttribute('aria-pressed',String(strict));
    for(const [action,active]of [['context',includeContextCandidates],['similarity',customSimilarity],['entropy',entropyDetection]]){const node=host.querySelector('[data-action="'+action+'"]');node.classList.toggle('active',active);node.setAttribute('aria-pressed',String(active));}
    timer=setTimeout(()=>void scan(request),delay);
  };
  fileInput.addEventListener('change',async()=>{
    const f=fileInput.files?.[0];fileInput.value='';if(!f)return;
    try{
      const content=await f.text();
      const parsed=core.parseImportedDictionary(content);
      const mergedMap=new Map(importedTerms.map(e=>[(e.caseSensitive?'1':'0')+':'+e.term.toLowerCase()+':'+e.term,e]));
      for(const e of parsed)mergedMap.set((e.caseSensitive?'1':'0')+':'+e.term.toLowerCase()+':'+e.term,e);
      importedTerms=core.parseImportedDictionary([...mergedMap.values()]);
      queue(0);
    }catch(err){status.textContent=err.message;}
  });
  persistCb.addEventListener('change',()=>{persistLocal=persistCb.checked;syncStore({explicitClear:!persistLocal});});
  const click=event=>{
    const button=event.target.closest('button');if(!button)return;if(generation!==dataWorkerGeneration){close(null);return;}
    if(button.dataset.preset){
      const p=button.dataset.preset;
      if(p==='balanced'){strict=false;includeContextCandidates=false;entropyDetection=false;enabledPacks=new Set(['ai_cloud','dev_infra']);}
      else if(p==='logs'){strict=true;includeContextCandidates=false;entropyDetection=true;enabledPacks=new Set(['ai_cloud','dev_infra']);}
      else if(p==='archive'){strict=true;includeContextCandidates=true;entropyDetection=true;enabledPacks=new Set(['ai_cloud','dev_infra','pii_personal']);}
      queue(100);return;
    }
    if(button.dataset.style){style=button.dataset.style;queue(250);return;}
    if(button.dataset.pack){const id=button.dataset.pack;if(enabledPacks.has(id))enabledPacks.delete(id);else enabledPacks.add(id);queue(150);return;}
    switch(button.dataset.action){
      case 'strength':strict=!strict;queue(250);break;
      case 'context':includeContextCandidates=!includeContextCandidates;queue(250);break;
      case 'similarity':customSimilarity=!customSimilarity;queue(250);break;
      case 'entropy':entropyDetection=!entropyDetection;queue(250);break;
      case 'import-dict':fileInput.click();break;
      case 'export-dict':{
        const payload=JSON.stringify({version:1,packs:[...enabledPacks],terms:importedTerms},null,2);
        downloadBlob(new Blob([payload],{type:'application/json;charset=utf-8'}),'redaction-dictionary.json');
        break;
      }
      case 'clear-imported':importedTerms=[];queue(0);break;
      case 'clear-saved':
        persistLocal=false;persistCb.checked=false;importedTerms=[];allowHashes=[];store.storageError='';
        enabledPacks=new Set(packsMeta.filter(p=>p.defaultEnabled).map(p=>p.id));
        queue(0,{explicitClear:true});break;
      case 'allow':{
        const key=button.dataset.allowKey;
        if(key&&!allowHashes.includes(key)){allowHashes=[...allowHashes,key];queue(0);}
        break;
      }
      case 'clear-allow':allowHashes=[];queue(0);break;
      case 'retry':queue();break;
      case 'cancel':close(null);break;
      case 'export':if(lastScan&&!confirm.disabled)close({...lastScan,safe:true,style,strict,includeContextCandidates,customSimilarity,entropyDetection,dictionaryPacks:[...enabledPacks],importedTerms,allowHashes,customTerms:terms.value});break;
    }
  };
  const key=event=>{if(event.key==='Escape'){event.preventDefault();close(null);}if(event.key==='Tab'){const focusable=[...host.querySelectorAll('button:not(:disabled),textarea,input[type="checkbox"]:not(:disabled)')],first=focusable[0],last=focusable[focusable.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}};
  terms.addEventListener('input',()=>queue(250));host.addEventListener('click',click);host.addEventListener('keydown',key);queue();host.querySelector('[data-style="standard"]').focus();return promise;
}
