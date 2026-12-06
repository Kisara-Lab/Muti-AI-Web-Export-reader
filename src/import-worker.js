function importWorkerMain(){
  let zip=null,generation=0,port=null,sequence=0,operation=0,attachmentQueue=Promise.resolve();
  const pending=new Map(),core=workerDomainCore(),format=exportFormatCore(),packages=new Map();
  const rpc=(type,payload,transfer=[])=>new Promise((resolve,reject)=>{const requestId=++sequence;pending.set(requestId,{resolve,reject});port.postMessage({type,payload,requestId,generation},transfer);});
  const emit=(type,request,extra={})=>self.postMessage({type,generation:request.generation,requestId:request.requestId,...extra});
  const check=async current=>{if(current!==operation)throw Object.assign(new Error('Canceled'),{canceled:true});await new Promise(resolve=>setTimeout(resolve,0));if(current!==operation)throw Object.assign(new Error('Canceled'),{canceled:true});};
  const digest=async bytes=>self.crypto?.subtle?new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)):format.sha256(bytes);
  async function fileHeader(entry){
    if(entry.file)return new Uint8Array(await entry.file.slice(0,16).arrayBuffer());
    return new Promise((resolve,reject)=>{const stream=entry.internalStream('uint8array');stream.on('data',chunk=>{stream.pause();resolve(chunk.slice(0,16));});stream.on('error',reject);stream.on('end',()=>resolve(new Uint8Array()));stream.resume();});
  }
  async function packageFingerprint(inputs,current,request){
    let hash=new Uint8Array(32),done=0;const total=inputs.reduce((n,item)=>n+item.file.size,0);
    for(const item of inputs){
      if(item.path){const label=new TextEncoder().encode(item.path+':'+item.file.size),input=new Uint8Array(hash.length+label.length);input.set(hash);input.set(label,hash.length);hash=await digest(input);}
      for(let offset=0;offset<item.file.size;offset+=1024*1024){await check(current);const bytes=new Uint8Array(await item.file.slice(offset,offset+1024*1024).arrayBuffer()),input=new Uint8Array(hash.length+bytes.length);input.set(hash);input.set(bytes,hash.length);hash=await digest(input);done+=bytes.length;emit('progress',request,{progress:{phase:'fingerprint',percent:total?100*done/total:100}});}
    }
    return [...hash].map(b=>b.toString(16).padStart(2,'0')).join('');
  }
  async function extractConversation(entry,request,current){
    await rpc('ingestStart');
    if(entry.file){
      const reader=entry.file.stream().getReader();try{for(;;){const {done,value}=await reader.read();if(done)break;await check(current);for(let offset=0;offset<value.length;offset+=4*1024*1024){const chunk=value.slice(offset,offset+4*1024*1024);await rpc('ingestChunk',chunk.buffer,[chunk.buffer]);}emit('progress',request,{progress:{phase:'extract'}});}}finally{reader.releaseLock();}
      return rpc('ingestEnd');
    }
    await new Promise((resolve,reject)=>{
      const stream=entry.internalStream('uint8array');let chunks=[],bytes=0,queued=0,ended=false,decompressedBytes=0,chain=Promise.resolve();
      const flush=percent=>{
        if(!bytes)return;const buffer=new Uint8Array(bytes);let at=0;for(const chunk of chunks){buffer.set(chunk,at);at+=chunk.length;}chunks=[];bytes=0;queued++;stream.pause();
        // Pako may emit several output chunks before a compressed input chunk finishes, even after pause.
        // Detach each bounded batch now; serialize sends and resume only after every queued batch is acknowledged.
        chain=chain.then(async()=>{if(current!==operation)throw Object.assign(new Error('Canceled'),{canceled:true});await rpc('ingestChunk',buffer.buffer,[buffer.buffer]);emit('progress',request,{progress:{phase:'extract',percent}});queued--;if(!queued&&!ended)stream.resume();});chain.catch(reject);
      };
      stream.on('data',(chunk,metadata)=>{
        if(current!==operation){stream.pause();reject(Object.assign(new Error('Canceled'),{canceled:true}));return;}
        decompressedBytes+=chunk.byteLength;
        if(decompressedBytes>format.ZIP_LIMITS.maxEntryUncompressed){stream.pause();reject(new Error('ZIP entry exceeds uncompressed size limit'));return;}
        for(let offset=0;offset<chunk.byteLength;){const size=Math.min(chunk.byteLength-offset,4*1024*1024-bytes);chunks.push(chunk.subarray(offset,offset+size));bytes+=size;offset+=size;if(bytes===4*1024*1024)flush(metadata.percent);}
      });
      stream.on('error',reject);stream.on('end',()=>{ended=true;flush(100);chain.then(resolve,reject);});stream.resume();
    });
    await check(current);return rpc('ingestEnd');
  }
  self.onmessage=event=>{
    const request=event.data||{};
    if(request.type==='init'){
      operation++;generation=request.generation;port?.close();port=request.port;
      port.onmessage=event=>{const message=event.data,p= pending.get(message.requestId);if(!p)return;pending.delete(message.requestId);message.type==='error'?p.reject(new Error(message.error)):p.resolve(message.result);};port.start();emit('ready',request);return;
    }
    if(request.generation!==generation)return;
    if(request.type==='cancel'){operation++;return;}
    if(request.type==='release'){operation++;zip=null;packages.clear();port?.close();port=null;return;}
    const current=request.type==='open'||request.type==='package'?++operation:operation;
    core.configure(request.context);
    Promise.resolve().then(async()=>{
      if(request.type==='resource'){
        const pkg=packages.get(request.payload.packageId);if(!pkg)throw new Error('Package not available; select its ZIP again');
        if(request.payload.memoryId!==undefined){const topic=pkg.memories[request.payload.memoryId];if(!topic)throw new Error('Memory not found');return{body:topic.body,raw:topic.raw};}
        const path=format.logicalPath(request.payload.path),file=pkg.files[path];if(!file)throw new Error('Resource not found');const blob=await file.async('blob');return{blob:pkg.mime?.[path]?new Blob([blob],{type:pkg.mime[path]}):blob};
      }
      if(request.type==='package'){
        const file=request.payload.file;let id='',files;
        const detectMagicMime=header=>{
          if(!header||header.length<4)return null;
          if([137,80,78,71,13,10,26,10].every((b,i)=>header[i]===b))return 'image/png';
          if(header[0]===255&&header[1]===216&&header[2]===255)return 'image/jpeg';
          if(header[0]===71&&header[1]===73&&header[2]===70&&header[3]===56)return 'image/gif';
          if(header.length>=12&&header[0]===82&&header[1]===73&&header[2]===70&&header[3]===70){
            if(header[8]===87&&header[9]===69&&header[10]===66&&header[11]===80)return 'image/webp';
            if(header[8]===87&&header[9]===65&&header[10]===86&&header[11]===69)return 'audio/wav';
          }
          if(header[0]===37&&header[1]===80&&header[2]===68&&header[3]===70)return 'application/pdf';
          if(header[0]===73&&header[1]===68&&header[2]===51)return 'audio/mpeg';
          return null;
        };
        const parseJsonText=text=>JSON.parse(String(text||'').replace(/^\uFEFF/,''));
        const normalizeEntryPaths=rawFiles=>{
          const normalized=Object.create(null);
          for(const [rawKey,entry]of Object.entries(rawFiles)){
            if(entry.dir||rawKey.startsWith('__MACOSX/'))continue;
            const cleanKey=rawKey.replace(/\\/g,'/').replace(/\/+/g,'/');
            if(!normalized[cleanKey])normalized[cleanKey]=entry;
          }
          return normalized;
        };
        const stripWrapperRoot=rawFiles=>{
          let currentFiles=normalizeEntryPaths(rawFiles);
          const reserved=['areas','projects','artifacts','memories','memory','sessions','archived_sessions','dalle-generations','sites','prod-mc-asset-server','brain','annotations','conversations','tmp','antigravity','antigravity-cli','antigravity-ide','jetski','.kimi','.kimi-code','kimi','subagents','plans','user-history','logs','agents'];
          for(let depth=0;depth<6;depth++){
            const names=Object.keys(currentFiles);
            if(!names.length)break;
            const root=names[0].split('/')[0];
            if(!root||reserved.includes(root)||!names.every(p=>p.startsWith(root+'/')))break;
            const next=Object.create(null);
            for(const name of names){next[name.slice(root.length+1)]=currentFiles[name];}
            currentFiles=next;
          }
          return currentFiles;
        };
        const importWarnings=[],skippedFiles=[],degradedMetadata=[],mergedManifestMaps=new Map();
        const gpt=gptExportCore(),grok=typeof grokExportCore==='function'?grokExportCore():null,pplx=typeof perplexityExportCore==='function'?perplexityExportCore():null,codex=typeof codexExportCore==='function'?codexExportCore():null,claudeCode=typeof claudeCodeExportCore==='function'?claudeCodeExportCore():null,antigravity=typeof antigravityExportCore==='function'?antigravityExportCore():null,geminiCli=typeof geminiCliExportCore==='function'?geminiCliExportCore():null,kimiCli=typeof kimiCliExportCore==='function'?kimiCliExportCore():null;
        if(file){
          id=await packageFingerprint([{file}],current,request);
          if(packages.has(id))return{duplicate:true,id,filename:file.name};
          const archive=await JSZip.loadAsync(file);
          const topStats=format.validateZipLimits(archive.files);
          let rawFiles=stripWrapperRoot(archive.files);
          const rawNames=Object.keys(rawFiles).filter(n=>!rawFiles[n].dir&&!n.startsWith('__MACOSX/'));
          const innerZips=rawNames.filter(n=>/\.zip$/i.test(n));
          let hasTopPrimaryExport=false;
          if(innerZips.length){
            if(rawNames.some(n=>!/\.zip$/i.test(n)&&/(^|\/)conversations(?:-\d+)?\.json$/i.test(n))){
              hasTopPrimaryExport=true;
            }else{
              const topManifest=rawNames.find(n=>!/\.zip$/i.test(n)&&/(^|\/)export_manifest\.json$/i.test(n)&&!/(^|\/)sites\/export_manifest\.json$/i.test(n));
              if(topManifest){
                try{
                  const m=parseJsonText(await rawFiles[topManifest].async('text'));
                  const prefix=topManifest.includes('/')?topManifest.slice(0,topManifest.lastIndexOf('/')+1):'';
                  const rel=prefix?rawNames.filter(e=>e.startsWith(prefix)).map(e=>e.slice(prefix.length)):rawNames;
                  if(gpt.manifest(m,rel)?.length)hasTopPrimaryExport=true;
                }catch{}
              }
            }
            if(!hasTopPrimaryExport){
              for(const n of rawNames.filter(p=>!/\.zip$/i.test(p)&&/\.jsonl$/i.test(p)).slice(0,20)){
                if(/(?:^|\/)(?:context(?:_\d+)?|wire)\.jsonl$/i.test(n)){hasTopPrimaryExport=true;break;}
                try{
                  const sample=(await rawFiles[n].async('text')).slice(0,65536);
                  if(codex?.isRolloutText(sample)||claudeCode?.isClaudeCodeText(sample)||antigravity?.isAntigravityTranscriptText(sample)||geminiCli?.isGeminiCliJsonlText(sample)||kimiCli?.isKimiContextJsonlText(sample)||kimiCli?.isKimiWireJsonlText(sample)){hasTopPrimaryExport=true;break;}
                }catch{}
              }
            }
          }
          if(!hasTopPrimaryExport&&innerZips.length){
            if(innerZips.length>32)throw new Error('ZIP archive contains too many nested ZIP files');
            const merged=Object.create(null);
            for(const [k,v]of Object.entries(rawFiles)){if(!v.dir&&!k.startsWith('__MACOSX/')&&!/\.zip$/i.test(k))merged[k]=v;}
            let usedEntries=topStats.entries,usedBytes=topStats.totalUncompressed,convShardSuffix=1,renamedCount=0;
            for(const zipName of innerZips){
              await check(current);
              const sub=await JSZip.loadAsync(await rawFiles[zipName].async('arraybuffer'));
              const subStats=format.validateZipLimits(sub.files,{
                maxEntries:Math.max(0,format.ZIP_LIMITS.maxEntries-usedEntries),
                maxTotalUncompressed:Math.max(0,format.ZIP_LIMITS.maxTotalUncompressed-usedBytes)
              });
              usedEntries+=subStats.entries;usedBytes+=subStats.totalUncompressed;
              const subFiles=stripWrapperRoot(sub.files);
              const zipPrefix=zipName.replace(/\.zip$/i,'').replace(/^\/+|\/+$/g,'')||'part';
              const subPathMap=new Map();
              for(const [k,v]of Object.entries(subFiles)){
                if(v.dir||k.startsWith('__MACOSX/')||/\.zip$/i.test(k))continue;
                let target=k;
                if(innerZips.length>1&&/(^|\/)export_manifest\.json$/i.test(k)){
                  target=zipPrefix+'/'+k;let suffixIdx=2;
                  while(merged[target])target=zipPrefix+'-'+(suffixIdx++)+'/'+k;
                  renamedCount++;
                }else if(merged[k]){
                  if(/(^|\/)conversations(?:-\d+)?\.json$/i.test(k)){
                    const slash=k.lastIndexOf('/'),dir=slash>=0?k.slice(0,slash+1):'';
                    do{target=dir+'conversations-'+(convShardSuffix++)+'.json';}while(merged[target]);
                  }else{
                    target=zipPrefix+'/'+k;let suffixIdx=2;
                    while(merged[target])target=zipPrefix+'-'+(suffixIdx++)+'/'+k;
                  }
                  renamedCount++;
                }
                merged[target]=v;
                subPathMap.set(k,target);
                if(/(^|\/)export_manifest\.json$/i.test(k)&&!/(^|\/)sites\/export_manifest\.json$/i.test(k)){
                  mergedManifestMaps.set(target,subPathMap);
                }
              }
            }
            if(innerZips.length>1||renamedCount>0)importWarnings.push('nested_zip_merged:'+innerZips.length+(renamedCount?':renamed='+renamedCount:''));
            rawFiles=merged;
          }
          files=rawFiles;
        }else{
          const selected=request.payload.files||[],paths=selected.map(f=>String(f.path||f.webkitRelativePath||f.name).replace(/\\/g,'/').replace(/\/+/g,'/'));
          const rawMap=Object.create(null);
          for(const [index,item]of selected.entries()){
            const f=item.file||item,name=paths[index];
            if(rawMap[name])throw new Error('Duplicate export path');
            rawMap[name]={file:f,async:type=>type==='blob'?Promise.resolve(f):f.text()};
          }
          files=stripWrapperRoot(rawMap);
          id=await packageFingerprint(Object.keys(files).sort().map(path=>({path,file:files[path].file})),current,request);
          if(packages.has(id))return{duplicate:true,id,filename:'folder'};
        }
        const entries=Object.keys(files).filter(n=>!files[n].dir&&!n.startsWith('__MACOSX/'));for(const name of entries){if(/^\/|^[A-Za-z]:/.test(name))throw new Error('Invalid export path');format.logicalPath(String(files[name].unsafeOriginalName||name).replace(/\\/g,'/').replace(/\/+/g,'/'));}
        let convs=entries.filter(n=>/(^|\/)conversations(?:-\d+)?\.json$/i.test(n)).sort((a,b)=>{const na=Number(/(\d+)\.json$/i.exec(a)?.[1]??-1),nb=Number(/(\d+)\.json$/i.exec(b)?.[1]??-1);return na-nb||a.localeCompare(b);});
        const projects=[],memories=[],artifacts=[],users=[],logins=[],accounts=new Set(),mime=Object.create(null),resources=[];let legacyMemory=null,gptManifest=false,sawZst=false,agPbSkipped=0,kimiCredsSkipped=0;const designs=[],codexConvs=[],codexProjects=new Map(),ccMetaByPath=new Map(),agPbtxtTitles=new Map(),agHistoryMap=new Map(),agBundles=new Map(),geminiSlugCwd=new Map(),geminiDirRoot=new Map(),kimiWorkDirMap=new Map(),kimiPlans=new Map(),kimiBundles=new Map();let kimiFallbackWorkDir='',kimiConfigSafe={},kimiLogParsed=null;
        const getAgBundle=cid=>{if(!agBundles.has(cid))agBundles.set(cid,{conversationId:cid,fullTexts:[],compactTexts:[],fullPath:'',compactPath:'',artifacts:new Map(),urls:new Map(),images:[],resolved:new Map(),metadata:new Map()});return agBundles.get(cid);};
        const getKimiBundle=(key,workDirHash='',sessionId='',agentId='')=>{if(!kimiBundles.has(key))kimiBundles.set(key,{key,workDirHash,sessionId,agentId,path:'',contextText:'',rotatedContexts:[],wireText:'',stateObj:null,workDir:''});return kimiBundles.get(key);};
        const brainIdFromPath=p=>{
          const m=/(?:^|\/)brain\/(?:.*?\/)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{8}-[0-9a-f-]{12,})\/([^]*)$/i.exec(p);
          if(m)return {cid:m[1],rel:m[2]};
          const m2=/(?:^|\/)brain\/([^/]+)\/(\.system_generated\/[^]*|(?:task|implementation_plan|walkthrough)[^/]*|[^/]+\.(?:md|url\.json|metadata\.json|resolved(?:\.\d+)?))$/i.exec(p);
          return m2?{cid:m2[1],rel:m2[2]}:null;
        };
        for(const name of entries){
          if(/\.meta\.json$/i.test(name)){
            try{ccMetaByPath.set(name.replace(/\.meta\.json$/i,''),parseJsonText(await files[name].async('text')));}catch{}
          }else if(kimiCli&&/(?:^|\/)kimi\.json$/i.test(name)){
            try{const kw=kimiCli.indexWorkDirs(await files[name].async('text'));for(const [h,wd]of kw.byHash)kimiWorkDirMap.set(h,wd);if(!kimiFallbackWorkDir&&kw.workDirs[0]?.path)kimiFallbackWorkDir=kw.workDirs[0].path;}catch{}
          }else if(kimiCli&&/(?:^|\/)config\.toml$/i.test(name)){
            try{kimiConfigSafe={...kimiConfigSafe,...kimiCli.parseKimiTomlSafe(await files[name].async('text'))};}catch{}
          }else if(kimiCli&&/(?:^|\/)(?:logs\/)?kimi(?:-code)?\.log$/i.test(name)){
            try{kimiLogParsed=kimiCli.parseKimiLog(await files[name].async('text'));}catch{}
          }else if(kimiCli&&/(?:^|\/)plans\/([^/]+)\.md$/i.test(name)){
            try{const slug=name.split('/').pop().replace(/\.md$/i,'');kimiPlans.set(slug,await files[name].async('text'));}catch{}
          }else if(/(?:^|\/)(?:credentials|mcp-oauth)\/[^/]+$/i.test(name)){
            kimiCredsSkipped++;
          }else if(antigravity&&/(?:^|\/)annotations\/([^/]+)\.pbtxt$/i.test(name)){
            const cid=name.split('/').pop().replace(/\.pbtxt$/i,'');
            try{const ttl=antigravity.parsePbtxtTitle(await files[name].async('text'));if(ttl)agPbtxtTitles.set(cid,ttl);}catch{}
          }else if(antigravity&&/(?:^|\/)history\.jsonl$/i.test(name)){
            try{const hm=antigravity.inspectHistoryJsonl(await files[name].async('text'));for(const [cid,info]of hm)agHistoryMap.set(cid,info);}catch{}
          }else if(/(?:^|\/)projects\.json$/i.test(name)){
            try{
              const pv=parseJsonText(await files[name].async('text'));
              const mapObj=pv&&typeof pv.projects==='object'&&!Array.isArray(pv.projects)?pv.projects:pv;
              if(mapObj&&typeof mapObj==='object'){
                for(const [absPath,slug]of Object.entries(mapObj)){
                  if(typeof slug==='string'&&slug)geminiSlugCwd.set(slug,absPath);
                }
              }
            }catch(error){const reason=error?.message||'Invalid JSON';degradedMetadata.push({name,reason});importWarnings.push('degraded_metadata:'+name+':'+reason);}
          }else if(/(?:^|\/)\.project_root$/i.test(name)){
            try{
              const rootTxt=String(await files[name].async('text')||'').trim();
              if(rootTxt){
                const prefix=name.slice(0,-'.project_root'.length).replace(/\/$/,'');
                geminiDirRoot.set(prefix,rootTxt);
                const slugPart=prefix.split('/').pop();
                if(slugPart&&!geminiSlugCwd.has(slugPart))geminiSlugCwd.set(slugPart,rootTxt);
              }
            }catch{}
          }else if(/(?:^|\/)(?:conversations|implicit)\/[^/]+\.pb$/i.test(name)){
            agPbSkipped++;
          }
        }
        const manifestEntries=entries.filter(n=>/(^|\/)export_manifest\.json$/i.test(n)&&!/(^|\/)sites\/export_manifest\.json$/i.test(n));
        const manifestShards=[];
        for(const mName of manifestEntries){
          const manifest=parseJsonText(await files[mName].async('text'));
          if(mergedManifestMaps.has(mName)){
            const subMap=mergedManifestMaps.get(mName);
            const shards=gpt.manifest(manifest,[...subMap.keys()]);
            if(shards)for(const p of shards)manifestShards.push(subMap.get(p));
          }else{
            const dirPrefix=mName.includes('/')?mName.slice(0,mName.lastIndexOf('/')+1):'';
            const relEntries=dirPrefix?entries.filter(e=>e.startsWith(dirPrefix)).map(e=>e.slice(dirPrefix.length)):entries;
            const shards=gpt.manifest(manifest,relEntries);
            if(shards)for(const p of shards)manifestShards.push(dirPrefix+p);
          }
        }
        if(manifestShards.length){
          if(manifestEntries.length===1&&!mergedManifestMaps.size){convs=manifestShards;gptManifest=true;}
          else{const mergedConvs=new Set(manifestShards);for(const c of convs)mergedConvs.add(c);convs=[...mergedConvs];gptManifest=true;}
        }
        if(files['library_files.json']){
          const library=parseJsonText(await files['library_files.json'].async('text'));for(const item of Array.isArray(library)?library:[]){await check(current);const path=String(item.file_id||'')+'.dat';if(!files[path])continue;const declared=String(item.mime_type||''),header=await fileHeader(files[path]);const detected=detectMagicMime(header);mime[path]=detected||(/^(?:text\/plain|text\/markdown|application\/pdf|audio\/|image\/)/.test(declared)?declared==='text/plain'&&String(item.file_extension).toLowerCase()==='md'?'text/markdown':declared:'application/octet-stream');resources.push({packageId:id,path,name:String(item.file_name||path),mime:mime[path],fileId:String(item.file_id||''),altId:String(item.library_file_id||'')});}
        }
        const indexedPaths=new Set(resources.map(r=>r.path));
        for(const name of entries){
          if(indexedPaths.has(name))continue;
          const grokAssetMatch=/^(?:.*\/)?prod-mc-asset-server\/([^/]+)\/content$/i.exec(name);
          if(grokAssetMatch){
            await check(current);
            const assetId=grokAssetMatch[1],header=await fileHeader(files[name]);
            const detected=detectMagicMime(header);
            mime[name]=detected||(header.length&&!header.includes(0)?'text/plain':'application/octet-stream');
            resources.push({packageId:id,path:name,name:assetId,mime:mime[name],fileId:assetId,altId:''});
            indexedPaths.add(name);
            continue;
          }
          const mediaMatch=/^(?:dalle-generations\/|user-[^/]+\/|[^/]+\/audio\/)?(file[-_][A-Za-z0-9_-]+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[-_.][^/]+)?\.(png|jpe?g|gif|webp|avif|wav|mp3|pdf|txt|md)$/i.exec(name);
          if(mediaMatch){
            const ext=mediaMatch[2].toLowerCase();
            const extMime=({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',avif:'image/avif',wav:'audio/wav',mp3:'audio/mpeg',pdf:'application/pdf',txt:'text/plain',md:'text/markdown'})[ext]||'application/octet-stream';
            mime[name]=extMime;
            const rawId=mediaMatch[1],cleanId=rawId.replace(/-sanitized$/i,'');
            resources.push({packageId:id,path:name,name:name.split('/').pop(),mime:extMime,fileId:cleanId,altId:rawId});
          }
        }
        const filename=file?.name||'folder';
        const auxSkip=new Set(['export_manifest.json','library_files.json','sites/export_manifest.json','ads.json','user_settings.json','sectioned_conversations.json','message_feedback.json','model_comparisons.json','shared_conversations.json','group_chats.json','prod-mc-billing.json','sessions-index.json','projects.json','history.jsonl','logs.json','kimi.json','mcp.json']);
        for(const name of entries){await check(current);
          const baseName=name.split('/').pop();
          if(convs.includes(name)||auxSkip.has(name)||auxSkip.has(baseName)||/\.meta\.json$/i.test(name)||/(?:\.kimi(?:-code)?\/(?:credentials|mcp-oauth|user-history|logs|plans)\/[^]*|(?:^|\/)(?:annotations\/[^/]+\.pbtxt|(?:conversations|implicit)\/[^/]+\.pb|\.project_root|(?:credentials|mcp-oauth|user-history)\/[^]*|logs\/[^/]*\.log|plans\/[^/]+\.md|device_id|config\.toml))$/i.test(name))continue;
          const agPart=antigravity?brainIdFromPath(name):null;
          if(agPart){
            const b=getAgBundle(agPart.cid),rel=agPart.rel;
            if(/^\.system_generated\/logs\/(?:chunks\/)?transcript_full(?:\/[^/]+)?\.jsonl$/i.test(rel)){
              b.fullTexts.push(await files[name].async('text'));if(!b.fullPath)b.fullPath=name;continue;
            }
            if(/^\.system_generated\/logs\/(?:chunks\/)?transcript(?:\/[^/]+)?\.jsonl$/i.test(rel)){
              b.compactTexts.push(await files[name].async('text'));if(!b.compactPath)b.compactPath=name;continue;
            }
            if(!rel.includes('/')&&/\.url\.json$/i.test(rel)){
              try{const u=parseJsonText(await files[name].async('text'));b.urls.set(rel,{name:rel,url:u.url,title:u.title,description:u.description});}catch{}
              continue;
            }
            if(!rel.includes('/')&&/\.metadata\.json$/i.test(rel)){
              try{b.metadata.set(rel.slice(0,-'.metadata.json'.length),parseJsonText(await files[name].async('text')));}catch{}
              continue;
            }
            if(!rel.includes('/')&&/\.md\.resolved(?:\.\d+)?$/i.test(rel)){
              const origName=rel.replace(/\.resolved(?:\.\d+)?$/i,'');
              const label=rel.slice(origName.length+1);
              if(!b.resolved.has(origName))b.resolved.set(origName,[]);
              b.resolved.get(origName).push({label,content:await files[name].async('text')});
              continue;
            }
            if(!rel.includes('/')&&/\.md$/i.test(rel)){
              b.artifacts.set(rel,{name:rel,path:name,content:await files[name].async('text')});
              continue;
            }
            if(/\.(?:png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(rel)){
              const imgExt=rel.split('.').pop().toLowerCase();
              mime[name]=({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',svg:'image/svg+xml',bmp:'image/bmp',avif:'image/avif'})[imgExt]||'image/png';
              b.images.push({name:rel.split('/').pop(),path:name});
              continue;
            }
            if(/^\.system_generated\//.test(rel))continue;
          }
          const kimiSessM=kimiCli&&!/(?:^|\/)\.(?:claude|codex|gemini)\//i.test(name)?/(?:^|\/)(?:imported_sessions\/|sessions\/([^/]+)\/)?(?:session_)?([^/]+)\/(?:(subagents|agents)\/([^/]+)\/)?(context(?:_(\d+))?\.jsonl|wire\.jsonl|state\.json|meta\.json|prompt\.txt|output)$/i.exec(name):null;
          if(kimiSessM&&(kimiSessM[1]||kimiSessM[3]||/\.kimi(?:-code)?\//i.test(name)||kimiSessM[5].toLowerCase()==='state.json'||kimiSessM[5].toLowerCase()==='wire.jsonl'||/^context(?:_\d+)?\.jsonl$/i.test(kimiSessM[5]))){
            const wdHash=kimiSessM[1]||'',rawSid=kimiSessM[2],subKind=kimiSessM[3]||'',subId=kimiSessM[4]&&kimiSessM[4]!=='main'?kimiSessM[4]:'';
            const fileName=kimiSessM[5].toLowerCase();
            if(fileName==='meta.json'||fileName==='prompt.txt'||fileName==='output')continue;
            const bKey=wdHash+'/'+rawSid+(subId?('/'+subId):'');
            const kb=getKimiBundle(bKey,wdHash,rawSid,subId);
            if(!kb.path||fileName==='context.jsonl'||fileName==='wire.jsonl')kb.path=name;
            if(fileName==='state.json'){
              try{kb.stateObj=parseJsonText(await files[name].async('text'));if(kb.stateObj?.workDir||kb.stateObj?.work_dir)kb.workDir=kb.stateObj.workDir||kb.stateObj.work_dir;}catch{}
            }else if(fileName==='context.jsonl'){
              kb.contextText=await files[name].async('text');
            }else if(/^context_\d+\.jsonl$/i.test(fileName)){
              kb.rotatedContexts.push({name:fileName,text:await files[name].async('text')});
            }else if(fileName==='wire.jsonl'){
              kb.wireText=await files[name].async('text');
            }
            continue;
          }
          if(pplx&&/^(?:.*\/)?user-data-[^/]+\.xlsx$/i.test(name)){
            try{
              const wbBuf=files[name].file?await files[name].file.arrayBuffer():await files[name].async('arraybuffer');
              const wbZip=await JSZip.loadAsync(wbBuf);
              format.validateZipLimits(wbZip.files,{maxEntries:500,maxTotalUncompressed:64*1024*1024,maxEntryUncompressed:32*1024*1024,ratioMinUncompressed:16*1024*1024});
              const workbookXml=wbZip.files['xl/workbook.xml']?await wbZip.files['xl/workbook.xml'].async('text'):'';
              const relsXml=wbZip.files['xl/_rels/workbook.xml.rels']?await wbZip.files['xl/_rels/workbook.xml.rels'].async('text'):'';
              const sharedStringsXml=wbZip.files['xl/sharedStrings.xml']?await wbZip.files['xl/sharedStrings.xml'].async('text'):'';
              const sheets=Object.create(null);
              for(const sname of Object.keys(wbZip.files)){
                if(/^xl\/worksheets\/[^/]+\.xml$/i.test(sname))sheets[sname]=await wbZip.files[sname].async('text');
              }
              const parsedWb=pplx.parseWorkbook({workbookXml,relsXml,sharedStringsXml,sheets});
              users.push(...parsedWb.users);projects.push(...parsedWb.projects);for(const acc of parsedWb.accounts)accounts.add(acc);
              if(Array.isArray(parsedWb.warnings)&&parsedWb.warnings.length)for(const w of parsedWb.warnings)importWarnings.push(name+': '+w);
            }catch(error){if(error?.canceled||/ZIP .* limit|safe compression ratio|too many nested/i.test(error?.message||''))throw error;const reason=error?.message||String(error);skippedFiles.push({name,reason});importWarnings.push('xlsx_parse_failed:'+name+':'+reason);}
            continue;
          }
          if(/\.jsonl\.zst$/i.test(name)){sawZst=true;continue;}
          if((claudeCode||codex||antigravity||geminiCli||kimiCli)&&/\.jsonl$/i.test(name)){
            try{
              const jsonlText=await files[name].async('text');
              let handled=false;
              if(antigravity&&antigravity.isAntigravityTranscriptText(jsonlText)){
                const parsedAg=await antigravity.parseTranscriptAsync(jsonlText,{path:name},()=>check(current));
                if(parsedAg&&parsedAg.conversation){
                  codexConvs.push(parsedAg.conversation);
                  if(parsedAg.project&&!codexProjects.has(parsedAg.project.uuid))codexProjects.set(parsedAg.project.uuid,parsedAg.project);
                }
                handled=true;
              }
              if(!handled&&kimiCli&&(kimiCli.isKimiContextJsonlText(jsonlText)||kimiCli.isKimiWireJsonlText(jsonlText))){
                const parsedKm=await kimiCli.parseSessionAsync(jsonlText,{path:name,configSafe:kimiConfigSafe,workDir:kimiFallbackWorkDir},()=>check(current));
                if(parsedKm&&parsedKm.conversation){
                  codexConvs.push(parsedKm.conversation);
                  if(parsedKm.project&&!codexProjects.has(parsedKm.project.uuid))codexProjects.set(parsedKm.project.uuid,parsedKm.project);
                }
                handled=true;
              }
              if(!handled&&geminiCli&&geminiCli.isGeminiCliJsonlText(jsonlText)){
                const slugM=/tmp\/([^/]+)\/chats\//i.exec(name);
                const dirPrefix=name.replace(/\/chats\/[^]*$/i,'');
                const knownCwd=geminiDirRoot.get(dirPrefix)||(slugM?geminiSlugCwd.get(slugM[1]):'')||'';
                const parsedGem=await geminiCli.parseSessionAsync(jsonlText,{path:name,cwd:knownCwd},()=>check(current));
                if(parsedGem&&parsedGem.conversation){
                  codexConvs.push(parsedGem.conversation);
                  if(parsedGem.project&&!codexProjects.has(parsedGem.project.uuid))codexProjects.set(parsedGem.project.uuid,parsedGem.project);
                }
                handled=true;
              }
              if(!handled&&claudeCode&&claudeCode.isClaudeCodeText(jsonlText)){
                const sidecarMeta=ccMetaByPath.get(name.replace(/\.jsonl$/i,''))||null;
                const parsedCc=await claudeCode.parseTranscriptAsync(jsonlText,{path:name,meta:sidecarMeta},()=>check(current));
                if(parsedCc&&parsedCc.conversation){
                  codexConvs.push(parsedCc.conversation);
                  if(parsedCc.project&&!codexProjects.has(parsedCc.project.uuid))codexProjects.set(parsedCc.project.uuid,parsedCc.project);
                }
                handled=true;
              }
              if(!handled&&codex){
                const parsedCodex=await codex.parseRolloutAsync(jsonlText,{path:name},()=>check(current));
                if(parsedCodex&&parsedCodex.conversation){
                  codexConvs.push(parsedCodex.conversation);
                  if(parsedCodex.project&&!codexProjects.has(parsedCodex.project.uuid))codexProjects.set(parsedCodex.project.uuid,parsedCodex.project);
                  handled=true;
                }
              }
              if(!handled&&jsonlText.trim()){
                skippedFiles.push({name,reason:'unrecognized_jsonl'});
                importWarnings.push('jsonl_unrecognized:'+name);
              }
            }catch(error){if(error?.canceled)throw error;const reason=error?.message||String(error);skippedFiles.push({name,reason});importWarnings.push('jsonl_parse_failed:'+name+':'+reason);}
            continue;
          }
          if(/\.md$/i.test(name)){
            const logical=name.replace(/^.*?(?=(?:areas|projects|memories|memory)\/)/,'');
            if(/^(?:areas\/|projects\/[^/]+\/|memories\/|memory\/)/.test(logical)){memories.push(format.memory(logical,await files[name].async('text'),'',filename));continue;}
            if(/^GEMINI\.md$/i.test(baseName)){memories.push(format.memory('gemini/'+name,await files[name].async('text'),'GEMINI.md ('+name+')',filename));continue;}
            if(/^(?:AGENTS|kimi(?:\.work)?)\.md$/i.test(baseName)){memories.push(format.memory('kimi/'+name,await files[name].async('text'),'Kimi Memory ('+name+')',filename));continue;}
            continue;
          }
          if(!/\.json$/i.test(name))continue;
          let value;try{value=parseJsonText(await files[name].async('text'));}catch(error){if(/(^|\/)(?:users\.json|login_history\.json)$/i.test(name))throw new Error('Invalid JSON: '+name);if(/(^|\/)(?:projects\/|artifacts\/)/i.test(name)){const reason=error?.message||('Invalid JSON: '+name);degradedMetadata.push({name,reason});importWarnings.push('degraded_metadata:'+name+':'+reason);}continue;}
          if(geminiCli&&geminiCli.isGeminiCliJson(value)){
            const slugM=/tmp\/([^/]+)\/chats\//i.exec(name);
            const dirPrefix=name.replace(/\/chats\/[^]*$/i,'');
            const knownCwd=geminiDirRoot.get(dirPrefix)||(slugM?geminiSlugCwd.get(slugM[1]):'')||'';
            const parsedGem=await geminiCli.parseSessionAsync(value,{path:name,cwd:knownCwd},()=>check(current));
            if(parsedGem&&parsedGem.conversation){
              codexConvs.push(parsedGem.conversation);
              if(parsedGem.project&&!codexProjects.has(parsedGem.project.uuid))codexProjects.set(parsedGem.project.uuid,parsedGem.project);
            }
            continue;
          }
          if(pplx&&(pplx.isExport(value)||pplx.isConversation(value)||Array.isArray(value)&&value.length&&value.every(item=>pplx.isConversation(item)))){convs.push(name);continue;}
          if(grok&&grok.isBackendExport(value)){
            if(Array.isArray(value.projects))projects.push(...grok.convertProjects(value.projects));
            if(Array.isArray(value.conversations)&&value.conversations.length)convs.push(name);
            continue;
          }
          if(grok&&(grok.isConversation(value)||Array.isArray(value)&&value.length&&value.every(item=>grok.isConversation(item)))){convs.push(name);continue;}
          if(grok&&grok.isAuthExport(value)){
            const auth=grok.convertAuth(value);users.push(...auth.users);logins.push(...auth.logins);for(const acc of auth.accounts)accounts.add(acc);continue;
          }
          if(gpt.isConversation(value)||Array.isArray(value)&&value.length&&value.every(item=>gpt.isConversation(item))){if(gptManifest)throw new Error('GPT conversations outside declared shards');convs.push(name);continue;}
          if(/(^|\/)user\.json$/i.test(name)&&value&&typeof value==='object'&&!Array.isArray(value)){users.push({...value,sourcePlatform:'gpt'});if(value.id)accounts.add('gpt:'+value.id);continue;}
          if(/(^|\/)projects\/[^/]+\.json$/i.test(name)){if(!value||typeof value.uuid!=='string'||!value.uuid||typeof value.name!=='string'){const reason='Invalid project metadata';degradedMetadata.push({name,reason});importWarnings.push('degraded_metadata:'+name+':'+reason);continue;}projects.push(value);continue;}
          if(value?.memory_files){memories.push(...format.memoryFiles(value,filename));if(value.account_uuid)accounts.add(value.account_uuid);continue;}
          if(/(^|\/)memories\.json$/i.test(name)){legacyMemory=(Array.isArray(value)?value[0]:value)||null;continue;}
          if(/(^|\/)users\.json$/i.test(name)){if(!Array.isArray(value)||value.some(u=>!u||typeof u!=='object'))throw new Error('Invalid account metadata');users.push(...value);for(const user of users)if(user.uuid)accounts.add(user.uuid);continue;}
          if(/(^|\/)login_history\.json$/i.test(name)){if(!Array.isArray(value?.login_events)||value.login_events.some(l=>!l||typeof l!=='object'))throw new Error('Invalid login metadata');logins.push(...value.login_events);for(const login of logins)if(login.account_uuid)accounts.add(login.account_uuid);continue;}
          if(/(^|\/)artifacts\/[^/]+\/artifact\.json$/i.test(name)){
            if(!value||!value.id||!Array.isArray(value.versions)||value.versions.some(v=>!v||typeof v.id!=='string'||!/^[\w-]+$/.test(v.id))){const reason='Invalid artifact metadata';degradedMetadata.push({name,reason});importWarnings.push('degraded_metadata:'+name+':'+reason);continue;}
            const base=name.slice(0,-'artifact.json'.length);artifacts.push({...value,versions:(value.versions||[]).map(v=>({...v,path:base+'versions/'+v.id+'.html',available:!!files[base+'versions/'+v.id+'.html']}))});continue;
          }
          designs.push(...core.parseDesignExports([JSON.stringify(value)]));
        }
        if(antigravity&&agBundles.size){
          for(const [cid,bundle]of agBundles){
            await check(current);
            try{
              const mergedText=[...bundle.fullTexts,...bundle.compactTexts].join('\n');
              const useFull=bundle.fullTexts.length>0;
              const hist=agHistoryMap.get(cid);
              const pbTitle=agPbtxtTitles.get(cid)||hist?.display||'';
              let parsedAg=mergedText.trim()?await antigravity.parseTranscriptAsync(mergedText,{path:useFull?bundle.fullPath:bundle.compactPath,sourceVariant:useFull?(bundle.fullPath.includes('chunks/')?'chunks':'full'):'compact',conversationId:cid,title:pbTitle,workspace:hist?.workspace||''},()=>check(current)):null;
              const artList=[...bundle.artifacts.values()].map(a=>({
                name:a.name,
                path:a.path,
                content:a.content,
                metadata:bundle.metadata.get(a.name)||null,
                versions:bundle.resolved.get(a.name)||[]
              }));
              const urlList=[...bundle.urls.values()].map(u=>({...u,metadata:bundle.metadata.get(u.name)||null}));
              const finalAg=antigravity.mergeBrainBundle(parsedAg,{conversationId:cid,artifacts:artList,urlBookmarks:urlList,images:bundle.images,title:pbTitle,workspace:hist?.workspace||''});
              if(finalAg&&finalAg.conversation){
                if(agPbSkipped>0){
                  finalAg.conversation.importWarnings=finalAg.conversation.importWarnings||[];
                  if(!finalAg.conversation.importWarnings.includes('antigravity_encrypted_pb_skipped:'+agPbSkipped))finalAg.conversation.importWarnings.push('antigravity_encrypted_pb_skipped:'+agPbSkipped);
                  if(finalAg.conversation.antigravityTelemetry)finalAg.conversation.antigravityTelemetry.pbSkipped=agPbSkipped;
                }
                codexConvs.push(finalAg.conversation);
                if(finalAg.project&&!codexProjects.has(finalAg.project.uuid))codexProjects.set(finalAg.project.uuid,finalAg.project);
              }
            }catch(error){
              if(error?.canceled)throw error;
              const bName=bundle.fullPath||bundle.compactPath||cid,reason=error?.message||String(error);
              skippedFiles.push({name:bName,reason});
              importWarnings.push('bundle_failed:'+bName+':'+reason);
            }
          }
        }
        if(kimiCli&&kimiBundles.size){
          for(const kb of kimiBundles.values()){
            await check(current);
            try{
              const wdEntry=kb.workDirHash?(kimiWorkDirMap.get(kb.workDirHash)||null):null;
              const resolvedWorkDir=kb.workDir||wdEntry?.path||kimiFallbackWorkDir||'';
              const planSlug=kb.stateObj?.plan_slug||'';
              const planDoc=planSlug?(kimiPlans.get(planSlug)||''):'';
              const logEntry=kimiLogParsed?.sessions?.get(kb.sessionId)||(kimiLogParsed?.globalWarnings?.length?{sessionId:kb.sessionId,createdAt:'',warnings:kimiLogParsed.globalWarnings,loadedTools:[],skillsCount:0}:null);
              const parsedKm=await kimiCli.parseSessionAsync({
                contextText:kb.contextText,
                rotatedContexts:kb.rotatedContexts,
                wireText:kb.wireText,
                stateObj:kb.stateObj,
                planDoc
              },{
                path:kb.path,
                workDirHash:kb.workDirHash,
                sessionId:kb.sessionId,
                agentId:kb.agentId,
                workDir:resolvedWorkDir,
                configSafe:kimiConfigSafe,
                logInfo:logEntry
              },()=>check(current));
              if(parsedKm&&parsedKm.conversation){
                if(kimiCredsSkipped>0){
                  parsedKm.conversation.importWarnings=parsedKm.conversation.importWarnings||[];
                  if(!parsedKm.conversation.importWarnings.includes('kimi_credentials_skipped:'+kimiCredsSkipped))parsedKm.conversation.importWarnings.push('kimi_credentials_skipped:'+kimiCredsSkipped);
                }
                codexConvs.push(parsedKm.conversation);
                if(parsedKm.project&&!codexProjects.has(parsedKm.project.uuid))codexProjects.set(parsedKm.project.uuid,parsedKm.project);
              }
            }catch(error){
              if(error?.canceled)throw error;
              const kName=kb.path||kb.sessionId||'kimi_bundle',reason=error?.message||String(error);
              skippedFiles.push({name:kName,reason});
              importWarnings.push('bundle_failed:'+kName+':'+reason);
            }
          }
        }
        for(const p of codexProjects.values())projects.push(p);
        if(!convs.length&&!codexConvs.length&&!projects.length&&!memories.length&&!artifacts.length&&!users.length&&!logins.length&&!legacyMemory&&!designs.length){
          if(sawZst)throw new Error('Codex .jsonl.zst (Zstd) compressed files are not supported yet; decompress with zstd -d first');
          if(agPbSkipped>0)throw new Error('Antigravity .pb protobuf files are encrypted; include brain/<conversation-id>/.system_generated/logs/ or Markdown artifacts alongside them');
          throw new Error('No supported export data in package');
        }
        await check(current);await rpc('packageStart',{id,filename,accounts:[...accounts]});
        try{
          let succeededShards=0,firstShardError=null;
          for(const name of convs){
            await check(current);
            try{
              const ingestRes=await extractConversation(files[name],request,current);
              succeededShards++;
              if(Array.isArray(ingestRes?.skipped)&&ingestRes.skipped.length){
                for(const s of ingestRes.skipped)importWarnings.push('record_skipped:'+name+'#'+s.index+':'+s.reason);
              }
            }catch(error){
              if(error?.canceled)throw error;
              if(!firstShardError)firstShardError=error;
              const reason=error?.message||String(error);
              skippedFiles.push({name,reason});
              importWarnings.push('shard_failed:'+name+':'+reason);
            }
          }
          if(convs.length&&!succeededShards&&!codexConvs.length&&!designs.length&&!projects.length&&!memories.length&&!artifacts.length&&!users.length&&!logins.length&&!legacyMemory){
            throw firstShardError||new Error('No supported export data in package');
          }
          if(codexConvs.length){
            for(const conv of codexConvs){
              await check(current);await rpc('ingestStart');
              const bytes=new TextEncoder().encode(JSON.stringify(conv));
              for(let at=0;at<bytes.length;at+=4*1024*1024){const batch=bytes.slice(at,at+4*1024*1024);await rpc('ingestChunk',batch.buffer,[batch.buffer]);}
              await rpc('ingestEnd');
            }
          }
          // Design records use the same atomic append transaction as conversations.
          if(designs.length){await rpc('ingestStart');const bytes=new TextEncoder().encode(JSON.stringify(designs));for(let at=0;at<bytes.length;at+=4*1024*1024){const batch=bytes.slice(at,at+4*1024*1024);await rpc('ingestChunk',batch.buffer,[batch.buffer]);}await rpc('ingestEnd');}
          await check(current);const parsed=await rpc('packageCommit');packages.set(id,{files,memories,mime});
          return{id,filename,parsed,projects,legacyMemory,users,logins,artifacts,resources,warnings:importWarnings,skippedFiles,degradedMetadata,memories:memories.map(({body,raw,...topic},memoryId)=>({...topic,memoryId,packageId:id})),images:[...entries.filter(n=>/\.(?:png|jpe?g|gif|webp|bmp|svg|avif|heic|tiff?)$/i.test(n)).map(path=>({packageId:id,path})),...resources.filter(resource=>resource.mime.startsWith('image/'))]};
        }catch(error){await rpc('packageAbort').catch(()=>{});throw error;}
      }
      if(request.type==='attachment'){
        const job=attachmentQueue.catch(()=>{}).then(async()=>{await check(current);const file=zip?.file(request.payload.name);if(!file)throw new Error('Attachment not found');const blob=await file.async('blob');await check(current);return{blob,name:request.payload.name};});attachmentQueue=job;return job;
      }
      if(request.type!=='open')throw new Error('Unknown import request');
      zip=await JSZip.loadAsync(request.payload.file);await check(current);
      format.validateZipLimits(zip.files);
      const entries=Object.keys(zip.files).filter(name=>!name.startsWith('__MACOSX/')&&!zip.files[name].dir);
      const conv=entries.find(name=>/(^|\/)conversations\.json$/i.test(name)),memory=entries.find(name=>/(^|\/)memories\.json$/i.test(name));
      const projects=entries.filter(name=>/(^|\/)projects\/[^/]+\.json$/i.test(name)),known=new Set([conv,memory,...projects]),designs=entries.filter(name=>/\.json$/i.test(name)&&!known.has(name));
      const file=request.payload.file,sample=new Uint8Array(await new Blob([String(file.size)+':'+String(file.lastModified),file.slice(0,65536),file.slice(Math.max(0,file.size-65536))]).arrayBuffer());
      let fingerprint=2166136261;for(const byte of sample){fingerprint^=byte;fingerprint=Math.imul(fingerprint,16777619);}
      const digest=self.crypto?.subtle?[...new Uint8Array(await crypto.subtle.digest('SHA-256',sample))].map(byte=>byte.toString(16).padStart(2,'0')).join(''):(fingerprint>>>0).toString(16);
      const key='zip-v2-'+file.size+'-'+digest+'-'+conv;
      const cached=conv?await rpc('cacheLoad',{key}):null;
      const parsed=cached?.hit?cached:conv?await extractConversation(zip.files[conv],request,current):await rpc('ingest','[]');
      if(conv&&!cached?.hit)void rpc('cacheStore',{key}).catch(()=>{});
      const designConversations=[],projectData=[];let memoryData=null;
      for(const name of projects){await check(current);try{projectData.push(JSON.parse(await zip.files[name].async('text')));}catch{}}
      if(memory)try{const value=JSON.parse(await zip.files[memory].async('text'));memoryData=(Array.isArray(value)?value[0]:value)||null;}catch{}
      for(const name of designs){await check(current);try{designConversations.push(...core.parseDesignExports([await zip.files[name].async('text')]));}catch{}}
      const auxiliary=await rpc('auxiliary',designConversations);
      if(!conv&&!auxiliary.conversations.length)throw new Error('conversations.json not found in ZIP');
      const images=entries.filter(name=>/\.(?:png|jpe?g|gif|webp|bmp|svg|avif|heic|tiff?)$/i.test(name));
      await check(current);return{parsed,projects:projectData,memory:memoryData,designs:auxiliary.conversations,images};
    }).then(result=>emit('result',request,{result})).catch(error=>emit(error.canceled?'canceled':'error',request,{error:error.message}));
  };
}
