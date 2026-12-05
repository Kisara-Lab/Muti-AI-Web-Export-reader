// Shared, dependency-free parsing for Claude export manifests and memory files.
function exportFormatCore(){
  // SHA-256 fallback for HTTP origins without SubtleCrypto. Inputs are bounded chunks.
  function sha256(bytes){
    const primes=[];for(let n=2;primes.length<64;n++){if(primes.every(p=>n%p!==0))primes.push(n);}
    const frac=x=>Math.floor((x-Math.floor(x))*0x100000000)>>>0,k=primes.map(p=>frac(Math.cbrt(p))),h=primes.slice(0,8).map(p=>frac(Math.sqrt(p)));
    const size=Math.ceil((bytes.length+9)/64)*64,data=new Uint8Array(size);data.set(bytes);data[bytes.length]=128;const view=new DataView(data.buffer);view.setUint32(size-8,Math.floor(bytes.length/0x20000000));view.setUint32(size-4,bytes.length*8>>>0);
    const rotate=(x,n)=>(x>>>n)|(x<<(32-n)),w=new Uint32Array(64);
    for(let at=0;at<size;at+=64){
      for(let i=0;i<16;i++)w[i]=view.getUint32(at+i*4);
      for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=(w[i-16]+(rotate(a,7)^rotate(a,18)^(a>>>3))+w[i-7]+(rotate(b,17)^rotate(b,19)^(b>>>10)))>>>0;}
      let [a,b,c,d,e,f,g,j]=h;
      for(let i=0;i<64;i++){const t1=(j+(rotate(e,6)^rotate(e,11)^rotate(e,25))+((e&f)^(~e&g))+k[i]+w[i])>>>0,t2=((rotate(a,2)^rotate(a,13)^rotate(a,22))+((a&b)^(a&c)^(b&c)))>>>0;j=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}
      for(const [i,v]of [a,b,c,d,e,f,g,j].entries())h[i]=(h[i]+v)>>>0;
    }
    const result=new Uint8Array(32),out=new DataView(result.buffer);h.forEach((v,i)=>out.setUint32(i*4,v));return result;
  }
  const array=value=>Array.isArray(value)?value:[];
  function downloadUrl(value){
    if(typeof value!=='string'||!/^https:\/\/claude\.ai\//.test(value)||/[\s\\]/.test(value))return '';
    try{const u=new URL(value);return u.hostname==='claude.ai'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&/^\/export\/[A-Za-z0-9-]+\/download\/[A-Za-z0-9-]+$/.test(u.pathname)?u.href:'';}catch{return '';}
  }
  function manifest(value){
    if(!value||value.version!=='1.0'||!Array.isArray(value.data_files))throw new Error('Unsupported export manifest');
    const files=value.data_files.map((f,index)=>{
      if(!f||typeof f.filename!=='string'||!f.filename||/[\\/]/.test(f.filename)||!Number.isInteger(f.part)||f.part<0||!Number.isInteger(f.batch_index)||f.batch_index<0)throw new Error('Invalid manifest file');
      return{filename:f.filename,category:String(f.category||'unknown'),part:f.part,batch_index:f.batch_index,url:downloadUrl(f.export_url),index};
    });
    if(new Set(files.map(f=>f.filename)).size!==files.length||value.total_files!==files.length)throw new Error('Inconsistent manifest file list');
    return{created_at:typeof value.created_at==='string'?value.created_at:'',files};
  }
  function logicalPath(path){
    const parts=String(path||'').replace(/\\/g,'/').replace(/^\/+/, '').split('/');
    if(parts.some(p=>p==='..'||p==='.'||!p)||parts.some(p=>/[\u0000-\u001f]/.test(p)))throw new Error('Invalid export path');
    return parts.join('/');
  }
  function frontmatter(content){
    const raw=String(content||'').replace(/^\uFEFF/,'');const match=raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    if(!match)return{fields:{},body:raw,warning:raw.startsWith('---\n')||raw.startsWith('---\r\n')};
    const fields=Object.create(null);let warning=false;
    const scalar=s=>{s=s.trim();if(/^".*"$/.test(s)){try{return JSON.parse(s);}catch{throw Error();}}if(/^'.*'$/.test(s))return s.slice(1,-1).replace(/''/g,"'");if(/^[!&*{|>]/.test(s))throw Error();return s;};
    const parseBlockHeader=s=>{
      const bm=s.trim().match(/^([|>])([+-]?[1-9]?|[1-9]?[+-]?)(?:\s+#.*)?$/);
      if(!bm)return null;
      const mod=bm[2]||'',indM=mod.match(/[1-9]/),chompM=mod.match(/[+-]/);
      return{fold:bm[1]==='>',chomp:chompM?chompM[0]:'',explicitIndent:indM?Number(indM[0]):0};
    };
    const finalizeBlock=blk=>{
      let indent=blk.explicitIndent?blk.baseIndent+blk.explicitIndent:0;
      if(!indent){
        for(const l of blk.lines){if(l.trim()){indent=l.match(/^(\s*)/)[1].length;break;}}
      }
      if(!indent||indent<=blk.baseIndent)return blk.chomp==='+'?'\n'.repeat(blk.lines.length):'';
      const parsed=[];
      for(const l of blk.lines){
        if(!l.trim()){parsed.push({blank:true,text:''});continue;}
        const li=l.match(/^(\s*)/)[1].length;
        if(li<indent&&blk.explicitIndent){warning=true;return '';}
        parsed.push({blank:false,text:l.slice(indent)});
      }
      let leadBlanks=0;while(leadBlanks<parsed.length&&parsed[leadBlanks].blank)leadBlanks++;
      let trailBlanks=0;while(trailBlanks<parsed.length-leadBlanks&&parsed[parsed.length-1-trailBlanks].blank)trailBlanks++;
      const core=parsed.slice(leadBlanks,parsed.length-trailBlanks);
      if(!core.length){return blk.chomp==='+'?'\n'.repeat(parsed.length):'';}
      let out='\n'.repeat(leadBlanks);
      if(!blk.fold){
        out+=core.map(x=>x.blank?'':x.text).join('\n');
      }else{
        let i=0;
        while(i<core.length){
          const cur=core[i];out+=cur.text;i++;
          if(i>=core.length)break;
          let blanks=0;while(i<core.length&&core[i].blank){blanks++;i++;}
          const next=core[i];
          const curMore=/^\s/.test(cur.text),nextMore=/^\s/.test(next.text);
          if(curMore||nextMore)out+='\n'+'\n'.repeat(blanks);
          else out+=blanks===0?' ':'\n'.repeat(blanks);
        }
      }
      if(blk.chomp==='+')out+='\n'.repeat(trailBlanks+1);
      return out;
    };
    let listKey=null,pendingBlock=null;
    const flushBlock=()=>{if(pendingBlock){fields[pendingBlock.key]=finalizeBlock(pendingBlock);pendingBlock=null;}};
    for(const line of match[1].split(/\r?\n/)){
      if(pendingBlock){
        if(!line.trim()){pendingBlock.lines.push(line);continue;}
        const ind=line.match(/^(\s*)/)[1].length;
        if(ind>pendingBlock.baseIndent){pendingBlock.lines.push(line);continue;}
        flushBlock();
      }
      if(!line.trim()||line.trim().startsWith('#'))continue;
      const item=line.match(/^\s+-\s+(.*)$/);if(item&&listKey){try{if(!Array.isArray(fields[listKey]))fields[listKey]=[];fields[listKey].push(scalar(item[1]));}catch{warning=true;}continue;}
      const sub=line.match(/^(\s+)([A-Za-z_][\w.-]*):\s*(.*)$/);if(sub&&listKey){const subKey=listKey+'.'+sub[2],blk=parseBlockHeader(sub[3]);if(blk){pendingBlock={key:subKey,baseIndent:sub[1].length,lines:[],...blk};continue;}try{fields[subKey]=sub[3]?scalar(sub[3]):'';}catch{warning=true;}continue;}
      const m=line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);if(!m){warning=true;continue;}
      listKey=null;
      const blk=parseBlockHeader(m[2]);if(blk){pendingBlock={key:m[1],baseIndent:0,lines:[],...blk};continue;}
      try{if(!m[2]){fields[m[1]]=[];listKey=m[1];}else if(m[2].startsWith('[')){if(!m[2].endsWith(']'))throw Error();const parts=m[2].slice(1,-1).match(/"(?:\\.|[^"\\])*"|'(?:''|[^'])*'|[^,]+/g)||[];fields[m[1]]=parts.map(scalar);}else fields[m[1]]=scalar(m[2]);}catch{warning=true;}
    }
    flushBlock();
    return{fields,body:warning?raw:raw.slice(match[0].length),warning};
  }
  function memory(path,content,updated_at='',source=''){
    path=logicalPath(path);const parsed=frontmatter(content),project=path.match(/^projects\/([^/]+)\//);
    return{path,projectKey:project?.[1]||'',isIndex:!!project&&path.endsWith('/index.md'),name:String(parsed.fields.name||path.split('/').pop().replace(/\.md$/i,'')),description:String(parsed.fields.description||''),fields:parsed.fields,body:parsed.body,raw:String(content||''),warning:parsed.warning,updated_at,source};
  }
  function memoryFiles(value,source){return array(value?.memory_files).map(f=>memory(f.path,f.content,f.updated_at||'',source));}
  function safeMarkdownUrl(value){
    const raw=String(value||'').trim();
    if(!raw||/[\u0000-\u0020\u007f]/.test(raw))return '';
    try{const url=new URL(raw);return /^https?:$/i.test(url.protocol)&&!url.username&&!url.password?url.href:'';}catch{return '';}
  }
  function escapeMarkdownText(value){
    return String(value??'').replace(/[\\`*{}\[\]<>_!|]/g,'\\$&').replace(/[\r\n]+/g,' ');
  }
  function escapeMarkdownHeading(value){
    return String(value??'').replace(/[\r\n]+/g,' ').trim().replace(/[\\`#[\]<>()]/g,'\\$&');
  }
  function formatMarkdownLink(label,url){
    const href=safeMarkdownUrl(url);
    return href?'['+escapeMarkdownText(label||href)+'](<'+href.replace(/[<>]/g,encodeURIComponent)+'>)':escapeMarkdownText(label||'');
  }
  function formatMarkdownFence(content,lang=''){
    const body=String(content??'');
    let maxRun=3;
    for(const match of body.matchAll(/`+/g))if(match[0].length>maxRun)maxRun=match[0].length;
    const fence='`'.repeat(maxRun+1);
    const safeLang=String(lang||'').replace(/[^a-zA-Z0-9_+-]/g,'');
    return fence+safeLang+'\n'+body+(body&&!body.endsWith('\n')?'\n':body?'':'\n')+fence;
  }
  const ZIP_LIMITS={maxEntries:10000,maxTotalUncompressed:512*1024*1024,maxEntryUncompressed:256*1024*1024,maxRatio:100,ratioMinUncompressed:64*1024*1024};
  function validateZipLimits(zipFiles,opts={}){
    const maxEntries=opts.maxEntries??ZIP_LIMITS.maxEntries;
    const maxTotalUncompressed=opts.maxTotalUncompressed??ZIP_LIMITS.maxTotalUncompressed;
    const maxEntryUncompressed=opts.maxEntryUncompressed??ZIP_LIMITS.maxEntryUncompressed;
    const maxRatio=opts.maxRatio??ZIP_LIMITS.maxRatio;
    const ratioMinUncompressed=opts.ratioMinUncompressed??ZIP_LIMITS.ratioMinUncompressed;
    let entryCount=0,totalUncompressed=0;
    for(const [name,entry]of Object.entries(zipFiles||{})){
      if(!entry||entry.dir||name.startsWith('__MACOSX/'))continue;
      if(++entryCount>maxEntries)throw new Error('ZIP archive exceeds maximum entry limit ('+maxEntries+')');
      const rawData=entry._data;
      const uncompressedSize=Number(rawData?.uncompressedSize);
      const compressedSize=Number(rawData?.compressedSize);
      if(Number.isFinite(uncompressedSize)&&uncompressedSize>=0){
        if(uncompressedSize>maxEntryUncompressed)throw new Error('ZIP entry exceeds uncompressed size limit: '+name);
        totalUncompressed+=uncompressedSize;
        if(totalUncompressed>maxTotalUncompressed)throw new Error('ZIP archive exceeds total uncompressed size limit');
        if(uncompressedSize>=ratioMinUncompressed&&Number.isFinite(compressedSize)&&compressedSize>0&&(uncompressedSize/compressedSize)>maxRatio){
          throw new Error('ZIP entry exceeds safe compression ratio: '+name);
        }
      }
    }
    return{entries:entryCount,totalUncompressed};
  }
  return{sha256,downloadUrl,manifest,logicalPath,frontmatter,memory,memoryFiles,safeMarkdownUrl,escapeMarkdownText,escapeMarkdownHeading,formatMarkdownLink,formatMarkdownFence,ZIP_LIMITS,validateZipLimits};
}
