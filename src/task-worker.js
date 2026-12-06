function taskWorkerMain(){
  const core=workerDomainCore(),cache=new Map();let pdf=null;
  const materialize=async(payload,token)=>{
    let conversation=payload.conversation?structuredClone(payload.conversation):null;
    if(!conversation)for await(const record of token.records([payload.uuid])){conversation=core.safeParseRecord(record.raw);break;}
    if(!conversation)throw new Error('Conversation not found');
    const dil=typeof gptDilCore==='function'?gptDilCore():null;
    if(dil)for(const [sourceIndex,message]of (conversation.chat_messages||[]).entries())for(const [blockIndex,block]of (message.content||[]).entries())if(block.gptProgram){const program=block.gptProgram,state=payload.gptStates?.[sourceIndex+':'+blockIndex]||program.initial,result=dil.materialize(program,state);const strip=nodes=>nodes.map(node=>{const {events,locals,...visible}=node;return {...visible,...(node.children?{children:strip(node.children)}:{})};});block.text=dil.summary(result.nodes,program.context);block.gptProgram={version:1,snapshot:true,nodes:strip(result.nodes),declarations:[],initial:{},context:program.context,diagnostics:result.diagnostics};await token.checkpoint();}
    return conversation;
  };
  featureWorkerRuntime(core,async(type,payload,token)=>{
    if(type==='memoryView'){await token.checkpoint();return{html:core.renderMarkdown(payload.text)};}
    if(type==='highlight'){await token.checkpoint();return{html:hljs.getLanguage(payload.language)?hljs.highlight(payload.code,{language:payload.language}).value:core.esc(payload.code)};}
    if(type==='behavior')return core.behavior(token.records(),()=>token.checkpoint({loaded:token.loadedRecords||0,total:token.totalRecords||0}));
    if(type==='preview'){
      const options=core.redactionOptions(payload),dictSig=core.dictionarySignature(options.dictionaryPacks,options.importedTerms),key=JSON.stringify([token.generation,payload.uuid,core.language,payload.style,payload.strict,core.redactionRuleVersion,options.customTerms,options.includeContextCandidates,options.customSimilarity,dictSig,options.allowHashes,options.entropyDetection,payload.gptStates]);
      if(!payload.conversation&&cache.has(key)){const hit=cache.get(key);cache.delete(key);cache.set(key,hit);return hit;}
      const result=await core.redactAsync(await materialize(payload,token),payload.style||'standard',!!payload.strict,token.checkpoint,true,options);
      if(!payload.conversation){cache.set(key,result);while(cache.size>4)cache.delete(cache.keys().next().value);}
      return result;
    }
    if(type==='quality'){
      const conversation=await materialize(payload,token),result=await core.quality({messages:conversation.chat_messages,title:payload.title||conversation.name,sourcePlatform:conversation.sourcePlatform},token.checkpoint);
      result.sensitive=(await core.redactAsync(conversation,'standard',false,token.checkpoint,true)).stats;return result;
    }
    if(type==='projectExport'){
      const p=payload.project,stats=payload.stats,parts=['# '+(p.name||core.t('项目（单数）'))+'\n\n'+(p.description||'')+'\n\n## '+core.t('项目统计')+'\n\n'];
      for(const [label,value]of [['关联对话',stats.conversations],['条消息',stats.messages],['字',stats.chars],['时间范围',stats.range]])parts.push('- '+core.t(label)+': '+value+'\n');
      if(payload.prompt)parts.push('\n## '+core.t('项目自定义指令')+'\n\n'+core.formatFence(payload.prompt,'text')+'\n\n');
      parts.push('\n## '+core.t('项目文档')+'\n\n');for(const d of p.docs||[])parts.push('### '+core.escapeMdHeading(d.filename||core.t('未命名'))+'\n\n'+(d.content||'')+'\n\n');
      parts.push('## '+core.t('关联对话')+'\n\n');let done=0,malformedLines=0;
      for await(const record of token.records(payload.uuids)){
        const c=core.safeParseRecord(record.raw);if(!c){malformedLines++;await token.checkpoint({loaded:++done,total:payload.uuids.length});continue;}parts.push('### '+core.escapeMdHeading(c.name||core.t('无标题'))+'\n\n> UUID: '+(c.uuid||'')+'\n\n');
        let n=0;for(const m of core.tree(c).messages){if(n++%128===0)await token.checkpoint();const roleLabel=m.sender==='human'?core.t('你'):m.sender==='assistant'?(c.sourcePlatform==='gpt'?'ChatGPT':c.sourcePlatform==='grok'?'Grok':c.sourcePlatform==='perplexity'?'Perplexity':c.sourcePlatform==='codex'?'Codex':c.sourcePlatform==='claude_code'?'Claude Code':c.sourcePlatform==='antigravity'?'Antigravity':c.sourcePlatform==='gemini_cli'?'Gemini CLI':c.sourcePlatform==='kimi_cli'?'Kimi CLI':'Claude'):m.sender;parts.push('**'+roleLabel+'** · '+core.fmtTime(m.created_at)+'\n\n');for(const b of m.content||[]){if(b?.type==='text')parts.push((b.text||'')+'\n\n');else if(b?.type==='thinking')parts.push('<details>\n<summary>💭 '+core.t('思考过程')+'</summary>\n\n'+(b.thinking||'')+'\n\n</details>\n\n');else if(b?.type==='tool_use'||b?.type==='server_tool_use')parts.push(core.formatToolUseMd(b));else if(b?.type==='tool_result')parts.push(core.formatToolResultMd(b));}parts.push('---\n\n');}
        await token.checkpoint({loaded:++done,total:payload.uuids.length});
      }
      if(malformedLines>0)parts.push('> ⚠️ '+core.t('跳过损坏的对话记录')+': '+malformedLines+'\n\n');
      return {blob:new Blob(parts,{type:'text/markdown;charset=utf-8'})};
    }
    if(type==='pdfPage'&&pdf?.id===payload.pdfId){const start=payload.start||0,messages=pdf.messages.slice(start,start+50).map(message=>core.prepare(message,{},true)),total=pdf.messages.length;if(start+messages.length>=total)pdf=null;return {messages,total};}
    let conversation=await materialize(payload,token);
    if(payload.safe){const redacted=await core.redactAsync(conversation,payload.style||'standard',!!payload.strict,token.checkpoint,false,payload);if(!redacted.complete)throw new Error(core.t('近似扫描未完成，请关闭近似匹配后重新扫描。'));conversation=redacted.conv;}
    if(type==='export')return{filename:((conversation.name||'conversation').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,80)||'conversation')+(payload.safe?'_safe':'')+'.md',blob:new Blob([await core.markdown(conversation,payload.mode,payload.choices,token.checkpoint)],{type:'text/markdown;charset=utf-8'})};
    if(type==='pdfPage'){
      const selected=core.tree(conversation,payload.mode,payload.choices),start=payload.start||0;
      if(start+50<selected.ids.length)pdf={id:payload.pdfId,messages:selected.messages};else pdf=null;
      return {title:conversation.name||core.t('对话'),messages:selected.messages.slice(start,start+50).map(message=>core.prepare(message,{},true)),total:selected.ids.length};
    }
    throw new Error('Unknown task: '+type);
  });
}
