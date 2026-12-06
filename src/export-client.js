// Local import session. Download tokens live only in this page's manifest state.
let exportSession={manifest:null,packages:[],topics:[],artifacts:[],users:[],logins:[],revision:0,errors:[],associations:{}},exportQueue=Promise.resolve(),exportViewVersion=0,exportPage=0,exportFreshSelection=false;
function cleanupExportVisuals(){for(const id of Object.keys(VISUALURLS)){URL.revokeObjectURL(VISUALURLS[id]);delete VISUALURLS[id];}for(const id of Object.keys(VISUALDOCS))delete VISUALDOCS[id];}
const exportFormat=exportFormatCore();
Object.assign(EN,{
  '导入下载清单':'Import download manifest','打开下载页':'Open download page','下载清单':'Download manifest','追加分包':'Add packages','打开新档案':'Open new archive','作品':'Artifacts','账户资料':'Account data','尚未导入':'Not imported','已导入':'Imported','链接不可用':'Invalid download link','链接可能在 24 小时内或使用后提前失效。请在登录 Claude 的浏览器中下载，再批量选择 ZIP。':'Links may expire within 24 hours or after use. Download in your signed-in Claude browser, then select the ZIP files together.','分包导入失败；已导入的数据仍然保留。':'Package import failed; previously imported data is preserved.','来源':'Source','版本':'Version','待关联项目':'Unlinked project','全局记忆':'Global memory','主题记忆':'Topic memories','记忆格式异常，保留原文':'Unrecognized memory header; original text preserved','当前活动版本不可用，显示最新可用版本':'Active version unavailable; showing latest available version','版本文件缺失':'Version file missing','这是当前作品版本，不代表消息当时的版本。':'This is the current artifact version, not necessarily its version at the time of this message.','账户':'Account','登录历史':'Login history','同一标识存在不同内容，已保留来源版本':'Conflicting content for the same ID; source variants preserved','部分文件或记录已跳过':'Some files or records were skipped','部分元数据已降级跳过':'Some metadata files were degraded and skipped','导入告警':'Import warnings','隐藏':'Hidden','截断':'Truncated','摘要':'Summary','注入上下文':'Injected context','无导出的思考正文':'No exported thinking text','导出包含隐藏状态标记':'Export includes a hidden-state flag','未识别内容':'Unrecognized content','重新选择 ZIP 重试':'Select ZIP again to retry','当前档案':'Current archive','重复包，已跳过':'Duplicate package skipped','导入中':'Importing','分包':'Package','无可用下载链接':'No valid download link','匹配文件名后仍会校验实际内容':'File names are matched; package contents are also validated','重复或无效的分包':'Duplicate or invalid package','账户不匹配，请打开新档案':'Account mismatch; open as a new archive','下载清单版本不支持':'Unsupported manifest version','记忆':'Memory','元数据':'Metadata','对话':'Conversations','项目':'Projects','其他':'Other','不关联':'Unassigned','清除档案':'Clear archive'
});
function exportLabel(category){return t(({conversations:'对话',projects:'项目',memories:'记忆',frames:'作品',light_metadata:'元数据'})[category]||'其他');}
function exportMediaKey(name){
  const source=currentConv?._sourcePackage;
  const candidates=[...zipEntries].filter(([,entry])=>typeof entry==='object'&&(!source||entry.packageId===source)&&mediaKey(entry.path)===mediaKey(name));
  const unique=[...new Set(candidates.map(([,entry])=>entry.packageId+'/'+entry.path))];
  return unique.length===1?unique[0]:zipEntries.has(mediaKey(name))&&typeof zipEntries.get(mediaKey(name))==='string'?mediaKey(name):'';
}
Object.assign(EN,{'下载与导入':'Import center','导入中心 / Claude 清单':'Import center / Claude manifest','多 AI 导出导入中心':'Multi-AI Export Import Center','支持直接导入 Claude、ChatGPT、Grok、Perplexity、Codex、Claude Code、Antigravity、Gemini CLI 与 Kimi CLI 的 ZIP、解压目录、独立 JSON 或 .jsonl，也支持通过 Claude 新版下载清单逐包获取并混合阅读。':'Import Claude, ChatGPT, Grok, Perplexity, Codex, Claude Code, Antigravity, Gemini CLI, and Kimi CLI ZIPs, extracted folders, standalone JSON, or .jsonl logs directly — or use Claude’s partitioned download manifest checklist and read all platforms together.','直接导入（多平台通用）':'Direct import (all supported platforms)','无需清单，可直接多选或追加导入 Claude、ChatGPT、Grok、Perplexity、Codex、Claude Code、Antigravity、Gemini CLI 与 Kimi CLI 导出包，自动识别平台并混合搜索、筛选与脱敏导出。':'No manifest needed. Select or append Claude, ChatGPT, Grok, Perplexity, Codex, Claude Code, Antigravity, Gemini CLI, and Kimi CLI archives in any order for unified search, filtering, and safe export.','Claude 新版分包下载清单':'Claude partitioned download manifest','仅适用于 Claude 新版分包导出：先导入 manifest JSON 获取官方下载链接，下载完 ZIP 后再批量追加。':'For Claude’s partitioned exports only: open manifest JSON to get official download links, then add the downloaded ZIPs together.','01 · 导入清单':'01 · Choose manifest','02 · 官方下载':'02 · Download from Claude','03 · 批量追加':'03 · Add ZIPs locally','清单只用于展示文件与链接。':'The manifest lists files and download links.','在新标签页完成下载，返回这里继续。':'Download in a new tab, then return here.','批量选择 ZIP，可按任意顺序追加（可与其他平台混合）。':'Select ZIP files in any order (can be mixed with other AI platforms).','尚未选择下载清单':'No Claude download manifest selected','如果你拿到的是完整的 ZIP（Claude / ChatGPT / Grok / Perplexity / Codex / Claude Code / Antigravity / Gemini CLI / Kimi CLI）或解压目录，请直接用上方按钮导入。':'If you already have full ZIP files / session folders (Claude / ChatGPT / Grok / Perplexity / Codex / Claude Code / Antigravity / Gemini CLI / Kimi CLI) or .jsonl files, use the direct import buttons above.','已导入文件':'Imported files','返回对话':'Back to conversations'});
function openDownloadPage(){
  exportViewVersion++;openConversationGeneration++;resetReaderSearch();cancelFeature('reader');
  if(currentView==='analytics')cancelAnalytics();
  if(currentView==='behavior'){cancelFeature('task','behavior');behaviorPromise=null;}
  currentView='downloads';currentConv=null;cleanupExportVisuals();
  document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
  document.getElementById('download-page-btn').setAttribute('aria-current','page');
  document.getElementById('chat-title').textContent=t('导入中心 / Claude 清单');document.getElementById('chat-header-meta').textContent='';
  document.getElementById('chat-header').classList.remove('last-supper');document.getElementById('messages').classList.remove('last-supper-gallery');
  for(const id of ['csearch','csearch-count','cprev','cnext','toggle-summary','quality-btn','tree-mode-btn','remote-resources-btn','quality-panel','export-wrap']){const el=document.getElementById(id);if(el)el.style.display='none';}
  qualityOpen=false;renderExportManifest();
}
function renderExportManifest(){
  if(currentView!=='downloads')return;
  const session=exportSession,host=document.getElementById('messages'),panel=document.createElement('section');panel.id='export-session-panel';panel.className='export-page';host.replaceChildren(panel);
  const make=(tag,cls,text,parent=panel)=>{const node=document.createElement(tag);node.className=cls;node.textContent=text;parent.append(node);return node;};
  const hero=make('header','export-hero','');make('div','export-kicker','Multi-AI Web Export Reader',hero);make('h2','',t('多 AI 导出导入中心'),hero);make('p','export-description',t('支持直接导入 Claude、ChatGPT、Grok、Perplexity、Codex、Claude Code、Antigravity、Gemini CLI 与 Kimi CLI 的 ZIP、解压目录、独立 JSON 或 .jsonl，也支持通过 Claude 新版下载清单逐包获取并混合阅读。'),hero);
  const direct=make('section','export-empty','');direct.style.marginBottom='20px';make('strong','',t('直接导入（多平台通用）'),direct);make('p','export-description',t('无需清单，可直接多选或追加导入 Claude、ChatGPT、Grok、Perplexity、Codex、Claude Code、Antigravity、Gemini CLI 与 Kimi CLI 导出包，自动识别平台并混合搜索、筛选与脱敏导出。'),direct);
  const directBar=make('div','export-toolbar','',direct);for(const [action,label,primary]of [['pick-zip','🗜️ 打开导出 ZIP（多平台）',true],['pick-folder','📂 打开解压目录'],['new-archive','打开新档案'],['clear-archive','清除档案']]){const button=make('button','export-button'+(primary?' primary':action==='clear-archive'?' quiet':''),t(label),directBar);button.type='button';button.dataset.uiClick=action;}
  if(session.packages.length){make('h3','',t('已导入文件'));for(const p of session.packages)make('p','export-meta','✓ '+p.filename);}
  if(session.errors.length){const errors=make('div','export-errors','');errors.setAttribute('role','status');for(const e of session.errors)make('p','',e,errors);}
  make('h3','',t('Claude 新版分包下载清单')).style.marginTop='24px';
  make('p','export-description',t('仅适用于 Claude 新版分包导出：先导入 manifest JSON 获取官方下载链接，下载完 ZIP 后再批量追加。'));
  const toolbar=make('div','export-toolbar','');
  for(const [action,label]of [['pick-manifest','导入下载清单'],['append-packages','追加分包']]){const button=make('button','export-button',t(label),toolbar);button.type='button';button.dataset.uiClick=action;}
  const steps=make('div','export-steps','');for(const [title,body]of [['01 · 导入清单','清单只用于展示文件与链接。'],['02 · 官方下载','在新标签页完成下载，返回这里继续。'],['03 · 批量追加','批量选择 ZIP，可按任意顺序追加（可与其他平台混合）。']]){const step=make('div','export-step','',steps);make('strong','',t(title),step);make('p','export-description',t(body),step);}
  if(session.manifest){
    make('h3','',t('下载清单'));make('p','export-description',session.manifest.created_at+' · '+t('链接可能在 24 小时内或使用后提前失效。请在登录 Claude 的浏览器中下载，再批量选择 ZIP。'));
    const list=make('div','export-list','');
    for(const f of session.manifest.files){
      const row=make('article','export-package','',list),details=make('div','','',row),loaded=session.packages.some(p=>p.filename===f.filename);
      make('span','export-badge',exportLabel(f.category)+(f.category&&!['conversations','projects','memories','frames','light_metadata'].includes(f.category)?' · '+f.category:''),details);make('h3','',f.filename,details);make('div','export-status',t('分包')+' #'+f.part+' · '+t(loaded?'已导入':'尚未导入'),details);
      if(f.url){const link=make('a','export-button',t('打开下载页')+' ↗',row);link.href=f.url;link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';}else make('span','export-status',t('链接不可用'),row);
    }
  }else{const empty=make('div','export-empty','');make('strong','',t('尚未选择下载清单'),empty);make('p','export-description',t('如果你拿到的是完整的 ZIP（Claude / ChatGPT / Grok / Perplexity / Codex / Claude Code / Antigravity / Gemini CLI / Kimi CLI）或解压目录，请直接用上方按钮导入。'),empty);}
}
async function newExportArchive(){
  gptComponentStates.clear();gptDilPrograms.clear();
  exportViewVersion++;exportSession={manifest:null,packages:[],topics:[],artifacts:[],users:[],logins:[],revision:0,errors:[],associations:{}};
  const session=exportSession,generation=++dataLoadGeneration;useDataWorkerGeneration(generation);await dataWorkerRequest('reset',null,[],generation);if(session!==exportSession)return;clearLocalMedia();
  allConvs=[];allDesigns=[];allProjects=[];memoryData=null;currentConv=null;loadedSummary={totalMsgs:0,minDate:'',maxDate:''};
  cleanupExportVisuals();document.getElementById('messages').replaceChildren();switchTab('convs',document.querySelector('.tab-btn[data-ui-value="convs"]'));refreshExportArchive();renderExportManifest();return session;
}
let exportManifestIntent=0;
async function openExportManifest(file){
  const intent=++exportManifestIntent,descriptor=exportFormat.manifest(JSON.parse(await file.text()));if(intent!==exportManifestIntent)return;const session=await newExportArchive();if(intent!==exportManifestIntent||session!==exportSession)return;exportSession.manifest=descriptor;openDownloadPage();
}
function invalidateExportViews(){
  gptComponentStates.clear();
  gptDilPrograms.clear();
  exportViewVersion++;exportSession.revision++;openConversationGeneration++;fullTextSearchGeneration++;projectMapGeneration++;resetReaderSearch();destroyFeature('reader');destroyFeature('task');resetAnalytics();
  for(const [id,pending]of dataWorkerPending)if(['search','projectIndex'].includes(pending.type)){dataWorkerPending.delete(id);pending.reject(abortFeature());}
  currentConv=null;behaviorResult=null;behaviorPromise=null;qualityCache.clear();corpusCache.clear();convProjectMap={};convProjectEvidence={};projectIndexStats={};convProjectMapReady=!allProjects.length;convProjectMapPromise=null;projectConvSearchCache.clear();
  document.getElementById('messages').replaceChildren();
}
function refreshExportArchive(){
  document.getElementById('conv-total').textContent=allConvs.length;if(typeof syncPlatformFilterCounts==='function')syncPlatformFilterCounts();renderConvList(getSortedConvs());renderLoadedSummary();
  for(const [tab,visible]of [['projects',allProjects.length],['memory',memoryData||exportSession.topics.length],['design',allDesigns.length],['artifacts',exportSession.artifacts.length],['account',exportSession.users.length||exportSession.logins.length]]){const button=document.querySelector('.tab-btn[data-ui-value="'+tab+'"]');if(button)button.style.display=visible?'':'none';}
  if(currentView==='downloads')renderExportManifest();else if(currentView==='memory')renderMemoryTab();else if(currentView==='projects')renderProjectList();else if(currentView==='artifacts')renderExportArtifacts();else if(currentView==='account')renderExportAccount();else if(currentView==='analytics'){renderAnalyticsSide();renderAnalyticsPage();}
}
async function appendExportPackage(file,button,files){
  if(!dataWorkerGeneration){const generation=++dataLoadGeneration;useDataWorkerGeneration(generation);await dataWorkerRequest('reset',null,[],generation);}
  const session=exportSession,generation=dataWorkerGeneration;
  const result=await featureRequest('import','package',{file,files:files?.map(f=>({file:f,path:f.webkitRelativePath||f.name}))},progress=>{if(session===exportSession)button.textContent=t('导入中')+' '+Math.round(progress.percent||0)+'%';});
  if(session!==exportSession||generation!==dataWorkerGeneration)return;
  if(result.duplicate||result.parsed?.duplicate){button.textContent=t('重复包，已跳过');return;}
  const parsed=result.parsed,pkgWarnings=Array.isArray(result.warnings)?result.warnings:[],skippedFiles=Array.isArray(result.skippedFiles)?result.skippedFiles:[],degradedMetadata=Array.isArray(result.degradedMetadata)?result.degradedMetadata:[],skippedRecords=Array.isArray(parsed.skipped)?parsed.skipped:[];
  session.packages.push({id:result.id,filename:result.filename,warnings:pkgWarnings,skippedFiles,degradedMetadata,skippedRecords});
  (session.resources??=[]).push(...(result.resources||[]));
  mergeImportedProjects(result.projects,result.filename,session);
  if(result.legacyMemory){(session.legacyMemories??=[]).push({source:result.filename,value:result.legacyMemory});memoryData=memoryData?{...memoryData,conversations_memory:[memoryData.conversations_memory,result.legacyMemory.conversations_memory].filter(Boolean).join('\n\n'),project_memories:{...memoryData.project_memories,...result.legacyMemory.project_memories}}:result.legacyMemory;}
  session.topics.push(...result.memories);session.artifacts.push(...result.artifacts.map(a=>({...a,packageId:result.id,source:result.filename})));session.users.push(...result.users);session.logins.push(...result.logins);
  allConvs=parsed.conversations.filter(c=>!c._design);allDesigns=parsed.conversations.filter(c=>c._design);loadedSummary={totalMsgs:parsed.totalMsgs,minDate:parsed.minDate,maxDate:parsed.maxDate};lastConversationUuid=findLastConversationUuid(allConvs);
  for(const image of result.images){const key=image.packageId+'/'+image.path;zipEntries.set(key,image);const name=mediaKey(image.path);if(!zipEntries.has(name))zipEntries.set(name,image);}
  if(parsed.conflicts.length)session.errors.push(t('同一标识存在不同内容，已保留来源版本')+': '+parsed.conflicts.length);
  if(degradedMetadata.length)session.errors.push(t('部分元数据已降级跳过')+': '+degradedMetadata.length+' ('+degradedMetadata.slice(0,3).map(d=>d.name).join(', ')+(degradedMetadata.length>3?' ...':'')+')');
  const skipTotal=skippedFiles.length+skippedRecords.length;
  if(skipTotal)session.errors.push(t('部分文件或记录已跳过')+': '+skipTotal);
  if(pkgWarnings.length)session.errors.push(t('导入告警')+': '+pkgWarnings.slice(0,4).join('; ')+(pkgWarnings.length>4?' ...':''));
  invalidateExportViews();renderExportManifest();refreshExportArchive();button.textContent='✓ '+t('已导入')+' '+result.filename;
  if(!allConvs.length&&currentView!=='downloads'){const tab=session.topics.length?'memory':session.artifacts.length?'artifacts':session.users.length||session.logins.length?'account':allProjects.length?'projects':allDesigns.length?'design':null;if(tab)switchTab(tab,document.querySelector('.tab-btn[data-ui-value="'+tab+'"]'));}
}
function importExportFiles(files,button=document.getElementById('load-zip-btn'),fresh=false){
  if(fresh)return newExportArchive().then(()=>importExportFiles(files,button));
  // Serialize batches, but a new archive immediately retires the previous source.
  const session=exportSession;
  const run=async()=>{
    if(session!==exportSession&&!fresh)return;
    if(fresh)await newExportArchive();
    let manifestFile=files.find(f=>/^manifest.*\.json$/i.test(f.name));
    if(!manifestFile)for(const f of files.filter(f=>/\.json$/i.test(f.name)&&f.size<1024*1024&&!/(?:^|\/)projects\//.test(f.webkitRelativePath||''))){try{const value=JSON.parse(await f.text());if(value?.version==='1.0'&&Array.isArray(value.data_files)){exportFormat.manifest(value);manifestFile=f;break;}}catch{}}
    if(manifestFile)await openExportManifest(manifestFile);
    const active=exportSession,zips=files.filter(f=>/\.zip$/i.test(f.name));
    if(!zips.length&&manifestFile){button.textContent=t('下载清单');return;}
    const batches=zips.length?zips:[null];
    for(const file of batches){if(active!==exportSession)return;try{await appendExportPackage(file,button,file?undefined:files);}catch(error){if(error.name==='AbortError')return;active.errors.push((file?.name||'folder')+': '+errorMessage(error)+' · '+t('重新选择 ZIP 重试'));button.textContent='ZIP · '+t('分包导入失败；已导入的数据仍然保留。');renderExportManifest();}}
  };
  const job=exportQueue.catch(()=>{}).then(run);exportQueue=job;return job;
}
function memoryProject(topic){
  if(!topic.projectKey)return '';
  if(Object.hasOwn(exportSession.associations,topic.projectKey))return exportSession.associations[topic.projectKey];
  const exact=allProjects.find(p=>p.uuid===topic.projectKey);if(exact)return exact.uuid;
  const candidates=allProjects.filter(p=>p.name===topic.projectKey);return candidates.length===1?candidates[0].uuid:'?'+topic.projectKey;
}
async function renderTopicMemories(){
  const version=++exportViewVersion,session=exportSession,container=document.getElementById('conv-list');container.replaceChildren();
  const groups=new Map();for(const topic of session.topics){const project=memoryProject(topic),key=project+'|'+topic.path.replace(/^projects\/[^/]+\//,'');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(topic);}
  for(const topics of groups.values()){
    topics.sort((a,b)=>(Date.parse(b.updated_at)||0)-(Date.parse(a.updated_at)||0)||session.topics.indexOf(b)-session.topics.indexOf(a));
    const first=topics[0],project=memoryProject(first),card=document.createElement('section');card.className='mem-card';card.style.padding='10px';
    const title=document.createElement('h3');title.textContent=first.name;card.append(title);
    const meta=document.createElement('p');meta.textContent=first.path+' · '+(project?(allProjects.find(p=>p.uuid===project)?.name||t('待关联项目')):t('全局记忆'));card.append(meta);
    if(first.projectKey){const select=document.createElement('select');select.setAttribute('aria-label',t('待关联项目'));for(const [value,label]of [['?'+first.projectKey,t('待关联项目')],['',t('不关联')],...allProjects.map(p=>[p.uuid,p.name])]){const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);}select.value=project;select.onchange=()=>{session.associations[first.projectKey]=select.value;analyticsProjectVersion++;resetAnalytics();void renderTopicMemories();};card.append(select);}
    const selector=document.createElement('select');selector.setAttribute('aria-label',t('版本'));card.append(selector);const description=document.createElement('p'),body=document.createElement('div');card.append(description,body);container.append(card);
    const unique=[],byRaw=new Map();
    for(const topic of topics){const value=await featureRequest('import','resource',{packageId:topic.packageId,memoryId:topic.memoryId});if(version!==exportViewVersion||session!==exportSession)return;const existing=byRaw.get(value.body);if(existing){existing.sources.push(topic.source);continue;}const entry={topic,...value,sources:[topic.source]};byRaw.set(value.body,entry);unique.push(entry);}
    unique.forEach((entry,index)=>{const option=document.createElement('option');option.value=index;option.textContent=t('版本')+' '+(index+1)+' · '+entry.sources.join(', ')+' '+entry.topic.updated_at;selector.append(option);});
    let selection=0;const show=async()=>{const selected=++selection,entry=unique[Number(selector.value)||0];if(!entry)return;description.textContent=entry.topic.description+(entry.topic.warning?' · '+t('记忆格式异常，保留原文'):'');body.textContent=entry.body;try{if(!entry.topic.warning){const rendered=await featureRequest('task','memoryView',{text:entry.body});if(version!==exportViewVersion||selected!==selection)return;body.innerHTML=rendered.html;}}catch(error){if(error.name!=='AbortError')description.textContent+=' · '+errorMessage(error);}if(version!==exportViewVersion||selected!==selection)return;const details=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');summary.textContent=t('元数据');pre.textContent=JSON.stringify(entry.topic.fields,null,2);details.append(summary,pre);body.append(details);};selector.onchange=()=>void show();await show();
  }
  if(memoryData){const legacy=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');summary.textContent=t('记忆')+' · memories.json';pre.style.whiteSpace='pre-wrap';pre.textContent=JSON.stringify(session.legacyMemories||memoryData,null,2);legacy.append(summary,pre);container.append(legacy);}
}
function renderExportArtifacts(){
  exportViewVersion++;const container=document.getElementById('conv-list');container.replaceChildren();document.getElementById('messages').replaceChildren();
  exportSession.artifacts.forEach((artifact,index)=>{const button=document.createElement('button');button.className='conv-item';button.textContent=(artifact.versions.find(v=>v.id===artifact.active_version)?.title||artifact.versions[0]?.title||artifact.id)+' · '+artifact.source;button.onclick=()=>void openExportArtifact(index);container.append(button);});
}
async function openExportArtifact(index,versionId){
  const artifact=exportSession.artifacts[index];if(!artifact)return;const view=++exportViewVersion,generation=dataWorkerGeneration;
  const versions=[...artifact.versions].sort((a,b)=>(Date.parse(b.created_at)||0)-(Date.parse(a.created_at)||0));const active=versions.find(v=>v.id===artifact.active_version&&v.available),selected=versionId?versions.find(v=>v.id===versionId):active||versions.find(v=>v.available);
  const container=document.getElementById('messages');cleanupExportVisuals();container.replaceChildren();const controls=document.createElement('div'),select=document.createElement('select');select.setAttribute('aria-label',t('版本'));
  for(const v of versions){const option=document.createElement('option');option.value=v.id;option.textContent=v.title+' · '+v.created_at+(v.available?'':' · '+t('版本文件缺失'));select.append(option);}select.value=selected?.id||'';select.onchange=()=>void openExportArtifact(index,select.value);controls.append(select);container.append(controls);
  const note=document.createElement('p');note.textContent=t('这是当前作品版本，不代表消息当时的版本。')+(!active?' '+t('当前活动版本不可用，显示最新可用版本'):'');container.append(note);
  if(!selected?.available){const missing=document.createElement('p');missing.textContent=t('版本文件缺失');container.append(missing);return;}
  try{const {blob}=await featureRequest('import','resource',{packageId:artifact.packageId,path:selected.path});const code=await blob.text();if(view!==exportViewVersion||generation!==dataWorkerGeneration)return;const wrapper=document.createElement('div');wrapper.innerHTML=renderVisual({kind:'html',code,title:selected.title});container.append(wrapper);initLazyVisuals(container);}catch(error){if(view===exportViewVersion){const retry=document.createElement('button');retry.textContent=errorMessage(error)+' · '+t('重试');retry.onclick=()=>void openExportArtifact(index,versionId);container.append(retry);}}
}
function renderExportAccount(){
  exportViewVersion++;document.getElementById('messages').replaceChildren();const container=document.getElementById('conv-list');container.replaceChildren();
  const title=document.createElement('h3');title.textContent=t('账户资料');container.append(title);
  for(const user of exportSession.users){const details=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');const platform=typeof platformMeta==='function'?platformMeta(user.sourcePlatform).name:(user.sourcePlatform==='gpt'?'ChatGPT':user.sourcePlatform==='grok'?'Grok':user.sourcePlatform==='perplexity'?'Perplexity':'Claude');summary.textContent='['+platform+'] '+(user.full_name||user.name||user.email||user.uuid||user.id||t('账户'));pre.textContent=JSON.stringify(user,null,2);details.append(summary,pre);container.append(details);}
  const events=[...exportSession.logins].sort((a,b)=>(Date.parse(b.timestamp)||0)-(Date.parse(a.timestamp)||0));exportPage=Math.min(exportPage,Math.max(0,Math.ceil(events.length/50)-1));
  const heading=document.createElement('h4');heading.textContent=t('登录历史')+' ('+events.length+')';container.append(heading);
  for(const event of events.slice(exportPage*50,(exportPage+1)*50)){const pre=document.createElement('pre');pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';pre.textContent=JSON.stringify(event,null,2);container.append(pre);}
  for(const [delta,label]of [[-1,'上一页'],[1,'下一页']]){const button=document.createElement('button');button.textContent=t(label);button.disabled=exportPage+delta<0||(exportPage+delta)*50>=events.length;button.onclick=()=>{exportPage+=delta;renderExportAccount();};container.append(button);}
}
document.getElementById('manifest-input').addEventListener('change',async event=>{const file=event.target.files[0];event.target.value='';if(!file)return;try{await openExportManifest(file);}catch(error){exportSession.errors.push(errorMessage(error));renderExportManifest();}});
