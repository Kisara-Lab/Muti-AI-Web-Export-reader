function workerDomainCore(){
let currentLang='zh',labels={},markedConfigured=false;const codes=new Map();
const ROOT_ID='00000000-0000-4000-8000-000000000000';
function isDesignExport(value){return !!(value&&typeof value==='object'&&!Array.isArray(value)&&Array.isArray(value.messages)&&value.messages.some(m=>m&&typeof m.role==='string'&&'content'in m));}
function designContentBlocks(raw){
  if(Array.isArray(raw))return raw.flatMap(b=>{
    if(!b||typeof b!=='object')return typeof b==='string'?[{type:'text',text:b}]:[];
    if(b.type==='tool_call'&&b.toolCall)return[{type:'tool_use',id:b.toolCall.id||'',name:b.toolCall.name||'tool',input:b.toolCall.input||{},output:b.toolCall.output||''}];
    if(b.type==='thinking'||b.type==='redacted_thinking')return[{...b,thinking:b.thinking||b.text||''}];
    return[b];
  });
  if(typeof raw==='string')return[{type:'text',text:raw}];
  if(!raw||typeof raw!=='object')return[];
  const blocks=[];
  if(typeof raw.content==='string')blocks.push({type:'text',text:raw.content});
  else if(typeof raw.text==='string')blocks.push({type:'text',text:raw.text});
  if(Array.isArray(raw.contentBlocks))blocks.push(...designContentBlocks(raw.contentBlocks));
  return blocks;
}
function designChatToConversation(d,index){
  const msgs=(d.messages||[]).map((m,i)=>{const raw=m.content,record=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};const created=m.created_at||m.timestamp||record.created_at||record.timestamp||'';return{uuid:m.uuid||record.id||'design-'+index+'-'+i,sender:m.role==='user'?'human':'assistant',created_at:created,updated_at:created,parent_message_uuid:i?(m.parent_message_uuid||(d.messages[i-1].uuid||'design-'+index+'-'+(i-1))):ROOT_ID,content:designContentBlocks(raw),attachments:Array.isArray(record.attachments)?record.attachments:[],text:typeof raw==='string'?raw:(typeof record.content==='string'?record.content:'')}});
  return{uuid:d.uuid||'design-chat-'+index,name:(d.title&&d.title!=='Chat'?d.title:t('Design'))+(d.project&&d.project.name?' · '+d.project.name:''),created_at:d.created_at||msgs[0]?.created_at||'',updated_at:d.updated_at||msgs[msgs.length-1]?.created_at||'',chat_messages:msgs,project:d.project||null,_design:true};
}
function parseDesignExports(texts){const out=[];for(const text of texts||[]){try{const value=JSON.parse(text);if(isDesignExport(value))out.push(designChatToConversation(value,out.length));}catch(e){}}return out;}


const list=value=>Array.isArray(value)?value:[];
const exportFmt=typeof exportFormatCore==='function'?exportFormatCore():null;
const safeMdUrl=exportFmt?.safeMarkdownUrl||(value=>{const raw=String(value||'').trim();if(!raw||/[\u0000-\u0020\u007f]/.test(raw))return '';try{const url=new URL(raw);return /^https?:$/i.test(url.protocol)&&!url.username&&!url.password?url.href:'';}catch{return '';}});
const escapeMd=exportFmt?.escapeMarkdownText||(value=>String(value??'').replace(/[\\`*{}\[\]<>_!|]/g,'\\$&').replace(/[\r\n]+/g,' '));
const escapeMdHeading=exportFmt?.escapeMarkdownHeading||(value=>String(value??'').replace(/[\r\n]+/g,' ').trim().replace(/[\\`#[\]<>()]/g,'\\$&'));
const mdLink=exportFmt?.formatMarkdownLink||((label,url)=>{const href=safeMdUrl(url);return href?'['+escapeMd(label||href)+'](<'+href.replace(/[<>]/g,encodeURIComponent)+'>)':escapeMd(label||'');});
const formatFence=exportFmt?.formatMarkdownFence||((content,lang='')=>{const body=String(content??'');let maxRun=3;for(const match of body.matchAll(/`+/g))if(match[0].length>maxRun)maxRun=match[0].length;const fence='`'.repeat(maxRun+1),safeLang=String(lang||'').replace(/[^a-zA-Z0-9_+-]/g,'');return fence+safeLang+'\n'+body+(body&&!body.endsWith('\n')?'\n':body?'':'\n')+fence;});
function safeParseRecord(raw){
  if(raw&&typeof raw==='object')return raw;
  if(typeof raw!=='string')return null;
  try{const parsed=JSON.parse(raw.replace(/^\uFEFF/,''));return parsed&&typeof parsed==='object'?parsed:null;}catch{return null;}
}
const t=(key,vars)=>{let value=currentLang==='en'?(labels[key]||key):key;if(vars)for(const [k,v]of Object.entries(vars))value=value.replaceAll('{'+k+'}',String(v));return value;};
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const escAttr=s=>esc(s).replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const fmtDate=iso=>iso?new Date(iso).toLocaleDateString(currentLang==='en'?'en-US':'zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
const fmtTime=iso=>iso?new Date(iso).toLocaleTimeString(currentLang==='en'?'en-US':'zh-CN',{hour:'2-digit',minute:'2-digit'}):'';
// Match the original text once; replacements are never scanned as new secrets.
const REDACTION_RULE_VERSION=4;
const dictCore=typeof redactionDictionaryCore==='function'?redactionDictionaryCore():null;
let cachedDictSig='',cachedDictCompiled=null;
const contextRules=redactionRules();
const luhnDigits=(digits,minLen=12)=>{if(digits.length<minLen||/^(\d)\1+$/.test(digits))return false;let sum=0;for(let i=digits.length-1,even=false;i>=0;i--,even=!even){let n=+digits[i];if(even&&(n*=2)>9)n-=9;sum+=n;}return sum%10===0;};
const isLuhnValid=value=>luhnDigits(String(value).replace(/\D/g,''),12);
const isCaSinValid=value=>{const d=String(value).replace(/\D/g,'');return d.length===9&&luhnDigits(d,9);};
const isCnId18Valid=value=>{const w=[7,9,10,5,8,4,2,1,6,3,7,9,10,5,8,4,2],c='10X98765432';let sum=0;for(let i=0;i<17;i++)sum+=Number(value[i])*w[i];return c[sum%11]===value[17].toUpperCase();};
const isUsccValid=value=>{const chars='0123456789ABCDEFGHJKLMNPQRTUWXY',w=[1,3,9,27,19,26,16,17,20,29,25,13,8,24,10,30,28];let sum=0;for(let i=0;i<17;i++){const idx=chars.indexOf(value[i]);if(idx<0)return false;sum+=idx*w[i];}const check=chars[(31-sum%31)%31];return check===value[17];};
const isIbanValid=value=>{const s=value.replace(/[\s-]+/g,'');if(s.length<15||s.length>34)return false;const rearranged=s.slice(4)+s.slice(0,4);let rem=0;for(let i=0;i<rearranged.length;i++){const code=rearranged.charCodeAt(i);const chunk=code>=65&&code<=90?String(code-55):rearranged[i];for(let j=0;j<chunk.length;j++)rem=(rem*10+Number(chunk[j]))%97;}return rem===1;};
const isHkidValid=value=>{const m=value.match(/^([A-Z]{1,2})(\d{6})\(([0-9A])\)$/);if(!m)return false;const letters=m[1],digits=m[2],check=m[3]==='A'?10:Number(m[3]);let sum=letters.length===1?36*9+(letters.charCodeAt(0)-55)*8:(letters.charCodeAt(0)-55)*9+(letters.charCodeAt(1)-55)*8;for(let i=0;i<6;i++)sum+=Number(digits[i])*(7-i);return(11-sum%11)%11===check;};
const isTwIdValid=value=>{const map={A:10,B:11,C:12,D:13,E:14,F:15,G:16,H:17,I:34,J:18,K:19,L:20,M:21,N:22,O:35,P:23,Q:24,R:25,S:26,T:27,U:28,V:29,W:32,X:30,Y:31,Z:33};const code=map[value[0]];if(!code)return false;let sum=Math.floor(code/10)+(code%10)*9;for(let i=1;i<=8;i++)sum+=Number(value[i])*(9-i);sum+=Number(value[9]);return sum%10===0;};
const isVinValid=value=>{if(!/[A-Z]/.test(value)||!/\d/.test(value)||/^(\w)\1+$/.test(value))return false;const tr={A:1,B:2,C:3,D:4,E:5,F:6,G:7,H:8,J:1,K:2,L:3,M:4,N:5,P:7,R:9,S:2,T:3,U:4,V:5,W:6,X:7,Y:8,Z:9};const w=[8,7,6,5,4,3,2,10,0,9,8,7,6,5,4,3,2];let sum=0;for(let i=0;i<17;i++){const ch=value[i],v=ch>='0'&&ch<='9'?Number(ch):tr[ch];if(v===undefined)return false;sum+=v*w[i];}const r=sum%11;return(r===10?'X':String(r))===value[8];};
const isIpv6Valid=value=>{const stripped=value.replace(/^\[|\](?::\d+)?$|\/\d+$/g,'');const parts=stripped.split(':');return stripped.includes('::')?!stripped.includes(':::')&&stripped.indexOf('::')===stripped.lastIndexOf('::')&&parts.filter(Boolean).length<8:parts.length===8&&parts.every(Boolean);};
const isAuthHeaderTokenValid=value=>{
  const m=/^(Bearer|Basic)\s+([A-Za-z0-9._~+\/-]+=*)$/.exec(String(value||''));
  if(!m)return false;
  const [,scheme,token]=m;
  if(scheme==='Basic'){
    if(token.length<8||!/^[A-Za-z0-9+/_-]+={0,2}$/.test(token))return false;
    if(/=/.test(token))return true;
    if(/[0-9+/_-]/.test(token)&&/[A-Za-z]/.test(token))return true;
    if(/[A-Z]/.test(token)&&/[a-z]/.test(token)&&!/^[A-Z][a-z]+$/.test(token))return true;
    return token.length>=16&&(/^(.)\1+$/.test(token)||!/^[a-z]+$/.test(token));
  }
  if(token.length>=16)return !(/^[a-z]+$/.test(token)&&/(?:tion|sion|ment|ness|able|ible|ing|ous|ity|ize|ise|ance|ence|ship|ally|ward|less)$/.test(token));
  return token.length>=8&&/[0-9._~+\/-]/.test(token)&&!/^[a-z]+$/i.test(token);
};
const isHostPortValid=value=>{
  const idx=String(value||'').lastIndexOf(':');
  if(idx<=0)return false;
  const host=value.slice(0,idx),port=Number(value.slice(idx+1));
  if(host.toLowerCase()==='localhost'||host.includes('.'))return true;
  return /^[a-z][a-z0-9]{1,31}(?:-[a-z0-9]{1,31})+$/.test(host)&&(port===80||port===443||port>=1024);
};
const isCnPlateValid=value=>{
  const raw=String(value||''),hasDot=raw.includes('·'),clean=raw.replace('·',''),body=clean.slice(2);
  if(/[IO]/.test(clean.slice(1)))return false;
  if(body.length===5){
    if(/[挂学警港澳]$/.test(body))return /\d/.test(body.slice(0,4));
    return (body.match(/\d/g)||[]).length>=3;
  }
  if(body.length===6){
    if(/^(?:[DF]\d{5}|\d{5}[DF])$/.test(body))return true;
    return hasDot&&/^[DF][A-HJ-NP-Z0-9]\d{4}$/.test(body);
  }
  return false;
};
const SENSITIVE_PATTERNS=[
  ['内嵌二进制',/data:(?:image|audio|video|application)\/[\w.+-]+;base64,[A-Za-z0-9+/]+={0,2}/gi],
  ['私钥',/-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----|$)/g],
  ['认证凭据',/-----BEGIN (?:CERTIFICATE|PGP MESSAGE|X509 CRL)-----[\s\S]*?(?:-----END (?:CERTIFICATE|PGP MESSAGE|X509 CRL)-----|$)/g],
  ['认证凭据',/\b(?:ssh-(?:rsa|ed25519|dss)|ecdsa-sha2-nistp(?:256|384|521)|sk-ssh-[^\s]+) [A-Za-z0-9+/=]{32,}(?: [^\r\n<>"]+)?|\bSHA256:[A-Za-z0-9+/]{32,}={0,2}/g],
  ['API 密钥',/\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|(?:AKIA|ASIA)[0-9A-Z]{16}|LTAI[0-9A-Za-z]{12,22}|AKID[0-9A-Za-z]{16,36}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|glpat-[A-Za-z0-9_-]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|npm_[A-Za-z0-9]{20,}|(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}|hf_[A-Za-z0-9]{20,}|r8_[A-Za-z0-9]{20,}|gsk_[A-Za-z0-9]{20,}|csk-[A-Za-z0-9]{20,}|fw_[A-Za-z0-9]{20,}|lin_api_[A-Za-z0-9]{20,}|pypi-[A-Za-z0-9_-]{20,}|sbp_[A-Za-z0-9]{20,}|dckr_pat_[A-Za-z0-9_-]{16,}|nvapi-[A-Za-z0-9_-]{20,}|pplx-[A-Za-z0-9]{20,}|xai-[A-Za-z0-9]{20,}|dop_v1_[a-f0-9]{20,}|shp(?:at|ca|pa|ss)_[a-f0-9]{20,}|whsec_[A-Za-z0-9]{20,}|re_[A-Za-z0-9_]{20,}|phc_[A-Za-z0-9]{20,}|sq0[a-z]{3}-[A-Za-z0-9_-]{20,}|SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}|(?:pk|sk)\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}|hv[bs]\.[A-Za-z0-9_-]{20,}|dapi[a-f0-9]{32}|PMAK-[a-f0-9-]{24,}|ATATT3x[0-9A-Za-z_-]{16,}|gl(?:c|sa)_[A-Za-z0-9=_-]{20,}|ya29\.[0-9A-Za-z_-]{20,}|1\/\/[0-9A-Za-z_-]{20,})\b/g],
  ['认证凭据',/\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+\/-]+=*/g,isAuthHeaderTokenValid],
  ['认证凭据',/\b(?:AccountKey=[A-Za-z0-9+/=]{20,}|SharedAccessSignature=[^\s"'<>]+)/gi],
  ['JWT 令牌',/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g],
  ['Webhook 令牌',/https:\/\/(?:hooks\.slack\.com\/services\/[^\s"'<>]+|(?:discord\.com|discordapp\.com)\/api\/webhooks\/[^\s"'<>]+|api\.telegram\.org\/bot\d+:[A-Za-z0-9_-]+|open\.(?:feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\/[^\s"'<>]+|oapi\.dingtalk\.com\/robot\/send\?[^\s"'<>]*access_token=[^\s"'<>]+|qyapi\.weixin\.qq\.com\/cgi-bin\/webhook\/send\?[^\s"'<>]*key=[^\s"'<>]+)/gi],
  ['云资源标识',/\barn:aws(?:-cn|-us-gov)?:[a-z0-9-]+:[a-z0-9-]*:\d{12}:[^\s"'<>]+|\/subscriptions\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/resourceGroups\/[^\s"'<>]+)?/gi],
  ['邮箱',/(?<![\w.+%-])[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}(?![\w]|\.[A-Z0-9])/gi],
  ['手机号',/(?<!\d)(?:\+?86[- .]?)?1[3-9](?:[- .]?\d){9}(?!\d)/g],
  ['手机号',/(?<![\w\d])\+[1-9]\d{0,2}(?:[ .()-]?\d){7,12}(?!\d)/g],
  ['联系电话',/(?<!\d)0(?:10|2\d|[3-9]\d{2})-[1-9]\d{6,7}(?!\d)/g],
  ['身份证件',/(?<!\d)\d{6}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[0-9X](?!\d)/gi,isCnId18Valid],
  ['身份证件',/(?:身份证(?:号|号码)?|id[_ ]?(?:card|number))\s*[:=：]?\s*[1-9]\d{5}\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}(?!\d)/gi],
  ['身份证件',/(?<![A-Za-z0-9])[A-Z]{1,2}\d{6}\([0-9A]\)/g,isHkidValid],
  ['身份证件',/(?<![A-Za-z0-9])[A-Z][12]\d{8}(?![A-Za-z0-9])/g,isTwIdValid],
  ['身份证件',/(?<![A-Za-z0-9])(?!BG|GB|NK|KN|TN|NT|ZZ)[ABCEGHJKLMNOPRSTWXYZ][ABCEGHJKLMNPRSTWXYZ]\d{6}[A-D](?![A-Za-z0-9])/g],
  ['身份证件',/(?:\bsin\b|社会保险号)\s*[:=：]?\s*\d{3}[ -]?\d{3}[ -]?\d{3}(?!\d)/gi,isCaSinValid],
  ['身份证件',/(?<!\d)(?!000|666|9\d{2})\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?!\d)/g],
  ['护照号',/(?:护照(?:号|号码)?|passport(?:\s*(?:no|number|#))?)\s*[:=：]?\s*[A-Z0-9]{8,9}(?![A-Z0-9])/gi],
  ['港澳台通行证',/(?:回乡证|台胞证|港澳通行证|来往(?:内地|大陆)通行证)\s*[:=：]?\s*[A-Z0-9]{8,11}(?![A-Z0-9])/gi],
  ['港澳台通行证',/(?<![A-Za-z0-9])[HM]\d{8}(?:\d{2})?(?![A-Za-z0-9])/g],
  ['统一社会信用代码',/(?<![A-Za-z0-9])[159Y][1239]\d{6}[0-9A-HJ-NPQRTUWXY]{10}(?![A-Za-z0-9])/g,isUsccValid],
  ['纳税编号',/(?:纳税人识别号|税号|\btax[ _-]?id|\btin)\s*[:=：]?\s*[0-9A-Z]{15,20}(?![0-9A-Z])/gi],
  ['银行卡号',/(?<!\d)(?:4(?:[ -]?\d){12}(?:(?:[ -]?\d){3})?|5[1-5](?:[ -]?\d){14}|2(?:2[2-9]\d|[3-6]\d{2}|7[01]\d|720)(?:[ -]?\d){12}|62(?:[ -]?\d){14,17}|3[47](?:[ -]?\d){13}|6(?:011|5\d{2})(?:[ -]?\d){12})(?!\d)/g,isLuhnValid],
  ['国际银行账号',/(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]){11,28}(?![A-Za-z0-9])/g,isIbanValid],
  ['银行代码',/(?:\bswift(?:\s*code)?|\bbic(?:\s*code)?)\s*[:=：]?\s*[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?(?![A-Z0-9])/gi],
  ['银行卡安全码',/(?:\b(?:cvv2?|cvc2?|cid)\b|安全码|卡片验证码)\s*[:=：]?\s*\d{3,4}(?!\d)/gi],
  ['银行卡有效期',/(?:有效期(?:至)?|\bexp(?:iry|iration)?(?:\s*date)?|\bvalid\s*thru)\s*[:=：]?\s*(?:0[1-9]|1[0-2])\s*[\/\-]\s*(?:\d{2}|\d{4})(?!\d)/gi],
  ['商户或订单标识',/(?:商户号|商户订单号|运单号|快递单号|物流单号|\b(?:mch_id|merchant_id|tracking[ _-]?(?:no|number)))\s*[:=：]?\s*[A-Z0-9_-]{8,32}(?![A-Z0-9_-])/gi],
  ['车架号',/(?<![A-Za-z0-9])[A-HJ-NPR-Z0-9]{17}(?![A-Za-z0-9])/g,isVinValid],
  ['车牌号',/(?<![A-Za-z0-9])[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-HJ-NP-Z]·?(?:[A-HJ-NP-Z0-9]{5,6}|[A-HJ-NP-Z0-9]{4}[挂学警港澳])(?![A-Za-z0-9])/g,isCnPlateValid],
  ['设备标识',/(?<![\w:])(?:[\da-f]{2}[:-]){5}[\da-f]{2}(?![\w:])/gi,v=>!/^(?:00[:-]){5}00$|^(?:ff[:-]){5}ff$/i.test(v)],
  ['设备标识',/(?<![\w.])(?:[\da-f]{4}\.){2}[\da-f]{4}(?![\w.])/gi,v=>/[a-f]/i.test(v)&&!/^0{4}\.0{4}\.0{4}$/.test(v)],
  ['设备标识',/(?:IMEI|设备串号)\s*[:=：]?\s*\d{15}(?!\d)/gi,isLuhnValid],
  ['设备标识',/(?:ICCID)\s*[:=：]?\s*89\d{17,18}(?!\d)/gi],
  ['设备标识',/(?<!\d)89\d{17,18}(?!\d)/g,isLuhnValid],
  ['学生证号',/(?:学号|学生证(?:号|号码)?|一卡通(?:号|卡号)?|准考证号|\bstudent[ _-]?(?:id|no|number))\s*[:=：]?\s*[A-Z0-9-]{6,20}(?![A-Z0-9-])/gi],
  ['工号',/(?:工号|员工(?:号|编号)|职工号|\bemp(?:loyee)?[ _-]?(?:id|no|number))\s*[:=：]?\s*[A-Z0-9-]{4,18}(?![A-Z0-9-])/gi],
  ['邮政编码',/(?:邮编|邮政编码|\b(?:zip(?:[ _-]?code)?|postal[ _-]?code))\s*[:=：]?\s*(?:[0-8]\d{5}(?!\d)|\d{5}(?:-\d{4})?(?!\d)|[A-Z]\d[A-Z][ -]?\d[A-Z]\d(?![A-Z0-9]))/gi],
  ['出生日期',/(?:出生日期|生日|出生年月|\b(?:date[ _-]?of[ _-]?birth|birth[ _-]?date|birthday|dob))\s*[:=：]\s*(?:\d{4}[年\/.-](?:0?[1-9]|1[0-2])[月\/.-](?:0?[1-9]|[12]\d|3[01])日?|\d{4}[年.-](?:0?[1-9]|1[0-2])月?)/gi],
  ['性别',/(?:性别|\b(?:gender|sex))\s*[:=：]\s*(?:男(?:性)?|女(?:性)?|其他|未知|保密|non-binary|prefer not to say|female|male|[MF](?![A-Za-z0-9]))/gi],
  ['连接凭据',/[a-z][a-z0-9+.-]*%3A%2F%2F[^\s"'<>]+%40[^\s"'<>]+/gi],
  ['本地路径',/(?:\b[A-Z]:[\\/]|\\\\[A-Za-z0-9_.-]+\\|file:\/\/)[^\s"'<>]+|(?<![\w:/])\/(?:Users|home|mnt|tmp|var|opt|srv|etc|root|workspace|workspaces|data)\/[^\s"'<>]+/gi]
];
const STRICT_SENSITIVE_PATTERNS=[
  ['身份证件',/(?<!\d)\d{6}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[0-9X](?!\d)/gi],
  ['银行卡号',/(?:卡号|银行卡|借记卡|信用卡|card(?:\s*(?:no|number))?)\s*[：:=]?\s*(?:\d[ -]?){13,19}(?!\d)/gi],
  ['位置坐标',/(?<![\d.])[-+]?(?:[1-8]?\d\.\d{4,8}|90\.0{4,8})\s*,\s*[-+]?(?:1[0-7]\d\.\d{4,8}|180\.0{4,8}|[1-9]?\d\.\d{4,8})(?![\d.])/g],
  ['主机与用户标识',/(?<=(?:^|\n)\[?)[A-Za-z0-9._-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+){0,2}(?=[:~\s\]][^\r\n]*[$#%])/g],
  ['网络地址',/(?<![\w.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\/(?:3[0-2]|[12]?\d)|:(?:6553[0-5]|655[0-2]\d|65[0-4]\d{2}|6[0-4]\d{3}|[1-5]\d{4}|[1-9]\d{0,3}))?(?![\w.])/g],
  ['网络地址',/(?:\[(?:[\da-f]{0,4}:){2,7}[\da-f]{0,4}\](?::(?:6553[0-5]|655[0-2]\d|65[0-4]\d{2}|6[0-4]\d{3}|[1-5]\d{4}|[1-9]\d{0,3}))?|(?<![\w:])(?:[\da-f]{0,4}:){2,7}[\da-f]{0,4}(?:\/(?:12[0-8]|1[01]\d|[1-9]?\d))?(?![\w:]))/gi,isIpv6Valid],
  ['网络地址',/(?<![\w.-])(?:localhost|[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+|[a-z][a-z0-9]{1,31}(?:-[a-z0-9]{1,31})+):(?:6553[0-5]|655[0-2]\d|65[0-4]\d{2}|6[0-4]\d{3}|[1-5]\d{4}|[1-9]\d{1,3})\b(?![:\d])/g,isHostPortValid],
  ['网络端口',/(?:(?:监听|服务|开放|ssh|http|https|mysql|redis|代理|目标|源|转发|绑定)?端口(?:号)?|\b(?:listen(?:ing)?(?:[ _-]?on)?|targetPort|containerPort|hostPort|port)\b|\s--?p(?:ort)?)\s*[:=：\s]\s*(?:6553[0-5]|655[0-2]\d|65[0-4]\d{2}|6[0-4]\d{3}|[1-5]\d{4}|[1-9]\d{0,3})(?::(?:6553[0-5]|655[0-2]\d|65[0-4]\d{2}|6[0-4]\d{3}|[1-5]\d{4}|[1-9]\d{0,3}))?(?!\d)/gi],
  ['设备标识',/(?<![\w:])(?:[\da-f]{2}[:-]){5}[\da-f]{2}(?![\w:])/gi],
  ['银行卡号',/(?<![\d-])(?:\d[ -]?){12,18}\d(?![\d-])/g,value=>{const digits=value.replace(/\D/g,'');if(/^(\d)\1+$/.test(digits))return false;let sum=0;for(let i=digits.length-1,even=false;i>=0;i--,even=!even){let n=+digits[i];if(even&&(n*=2)>9)n-=9;sum+=n;}return sum%10===0;}],
  ['社交账号',/https?:\/\/(?:www\.)?(?:weibo\.com|twitter\.com|x\.com|facebook\.com|instagram\.com|tiktok\.com|douyin\.com|bilibili\.com|zhihu\.com|linkedin\.com|github\.com|reddit\.com|t\.me|discord\.gg|youtube\.com)\/[^\s<>"'）)\]}]+/gi],
  ['详细地址',/(?:[\u4e00-\u9fff]{2,20}(?:省|自治区|市|区|县|旗)){1,3}[\u4e00-\u9fffA-Za-z0-9-]{2,80}(?:街道|镇|乡|大道|路|街|巷|弄|胡同|里|村|社区|小区|花园|大厦|广场|园区|工业园|写字楼|号楼|栋|幢|座|单元|层|室|房|组)/g],
  ['详细地址',/[\u4e00-\u9fff]{2,40}(?:大道|路|街|巷|弄|胡同|小区|村)\d{1,5}(?:-\d{1,4})?[号弄](?:\d{1,3}(?:栋|幢|座|号楼|单元|层|室))*/g],
  ['详细地址',/\bP\.?O\.?\s*Box\s+\d{1,8}\b|\b\d{1,6}\s+[A-Za-z0-9 .'-]{2,45}\b(?:Street|St|Road|Rd|Avenue|Ave|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Place|Pl|Parkway|Pkwy)\b(?:\s*(?:Suite|Ste|Apt|Unit|#)\s*[A-Za-z0-9-]+)?/gi],
  ['链接',/(?:(?:https?|wss?|ftps?|grpcs?|ssh|sftp|tcp|udp|s3|redis|postgres(?:ql)?|mysql|mongodb(?:\+srv)?|amqp):\/\/|www\.)[^\s<>"'）)\]}]+|\b\d{12}\.dkr\.ecr\.[a-z0-9-]+\.amazonaws\.com[^\s"'<>]*|\bregistry(?:\.[a-z0-9-]+)*\.aliyuncs\.com\/[^\s"'<>]+|\bgit@[A-Za-z0-9._-]+:[^\s"'<>]+\.git\b|\b(?:[A-Za-z0-9-]+\.)+(?:com|net|org|cn|io|dev|app|ai|edu|gov|co|me|xyz|top|cloud|tech|vip|club|info|biz|cc|tv|uk|jp|de|fr|au|ca|sg|hk|tw|kr|ru|nl|se|ch|in|br|pro|site|online|store|shop|work|live|wiki|link|ltd|group|team|zone|space|center)(?::\d{1,5})?(?:\/[^\s<>"'）)\]}]*)?/gi],
  ['本地路径',/(?<=")(?:[A-Za-z]:[\\/]|\\\\(?:\?\\|\.\\|[A-Za-z0-9_.-]+\\)|file:\/\/\/?)[^"\r\n<>]+(?=")|(?<=')(?:[A-Za-z]:[\\/]|\\\\(?:\?\\|\.\\|[A-Za-z0-9_.-]+\\)|file:\/\/\/?)[^'\r\n<>]+(?=')|(?<=`)(?:[A-Za-z]:[\\/]|\\\\(?:\?\\|\.\\|[A-Za-z0-9_.-]+\\)|file:\/\/\/?)[^`\r\n<>]+(?=`)/gi],
  ['本地路径',/\b[A-Z]:(?:[\\/][^\\/\r\n"'<>|?*\t:,;]{1,64}(?=[\\/]))+[\\/][^\s"'<>|?*,;()]+|%(?:USERPROFILE|APPDATA|LOCALAPPDATA|PROGRAMFILES(?:\(X86\))?|PROGRAMDATA|TEMP|TMP|SYSTEMROOT|WINDIR|HOMEDRIVE|HOMEPATH)%[\\/][^\s"'<>]+/gi],
  ['本地路径',/(?<=["'`])\/(?:Users|home|mnt|media|Volumes|Applications|Library|System|private|tmp|var|opt|srv|etc|root|workspace|workspaces|work|app|code|repo|repos|src|project|projects|data)\/[^"'`\r\n<>]+(?=["'`])/g],
  ['本地路径',/(?<![\w:/])\/(?:Users|home|mnt|media|Volumes|Applications|Library|System|private|tmp|var|opt|srv|etc|root|boot|proc|sys|dev|usr|bin|sbin|lib|lib64|run|snap|nix|cygdrive|workspace|workspaces|work|app|apps|code|repo|repos|src|project|projects|data|builds|runner)(?:\/[^\s"'<>|?*,;()]+)+/gi],
  ['本地路径',/(?<![\w/])~(?:[A-Za-z0-9._-]{0,32})\/[^\s"'<>]+|\$\{?(?:HOME|USERPROFILE|APPDATA|LOCALAPPDATA|TMPDIR|PWD|WORKDIR)\}?\/[^\s"'<>]+|(?<![\w./\\])\.\.?[\\/][^\s"'<>|?*,;()]+|%2F(?:Users|home|mnt|Volumes|var|etc|root|workspace)%2F[^\s"'<>]+|[A-Za-z]%3A(?:%5C|%2F)[^\s"'<>]+/gi]
];
const SECRET_KEY=/^(?:password|passwd|pwd|passphrase|secret|client[_ -]?secret|api[_ -]?key|access[_ -]?key|private[_ -]?key|access[_ -]?token|refresh[_ -]?token|auth[_ -]?token|id[_ -]?token|token|authorization|proxy[_ -]?authorization|cookie|set[_ -]?cookie|x[_ -]?api[_ -]?key|aws[_ -]?secret[_ -]?access[_ -]?key|db[_ -]?password|signing[_ -]?key|encryption[_ -]?key|master[_ -]?key|webhook[_ -]?secret|database[_ -]?url|redis[_ -]?url|密码|口令|密钥)$/i;
const IDENTIFIER_KEY=/^(?:device[_ -]?id|user[_ -]?id|visitor[_ -]?id|session[_ -]?id|storage[_ -]?key|fingerprint|did)$/i;
const CONTEXT_SECRET_RE=/((?:(?:cohere)[ \t]+(?:api[ \t]+)?key|device[_ -]?id|user[_ -]?id|visitor[_ -]?id|fingerprint|session[_ -]?id|storage[_ -]?key|access[_ -]?token|refresh[_ -]?token|auth[_ -]?token|id[_ -]?token|client[_ -]?secret|api[_ -]?key|access[_ -]?key|private[_ -]?key|aws[_ -]?secret[_ -]?access[_ -]?key|db[_ -]?password|signing[_ -]?key|encryption[_ -]?key|master[_ -]?key|webhook[_ -]?secret|password|passwd|pwd|passphrase|token|secret|did|密码|口令|密钥)\s*["']?\s*[:=：]\s*)(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s,"'，。；;<>\]}]+))/gi;
const QUERY_SECRET_RE=/([?&#](?:token|access_token|refresh_token|id_token|auth|authorization|api[_-]?key|key|sid|session|device_id|did|t|sig|signature|x-amz-signature|x-amz-credential|x-amz-security-token|x-goog-signature|x-goog-credential)=)([^\s&#"'<>）)\]}]+)/gi;
const STRICT_CONTEXT_RE=/((?:真实姓名|姓名|名字|联系人|收件人|收货人|寄件人|持卡人|开户人|法人|法定代表人|户主|老师|教师|教授|班主任|校长|学生|家长|监护人|患者|学校|学院|大学|中学|小学|幼儿园|公司|单位|部门|微信|wechat|qq|微博|抖音|uid|用户[_ -]?id|account[_ -]?id|open[_ -]?id|social[_ -]?id|身份证(?:号)?|护照(?:号)?|passport(?:[ \t]+(?:no|number))?|ssn|学号|学生证号|工号|邮编|邮政编码|性别|gender|sex|文件路径|本地路径|磁盘路径|工作目录|根目录|保存路径|导出路径|安装目录|存储路径|文件夹|目录|住址|地址|家庭住址|工作地址|full[_ -]?name|recipient|cardholder|patient|student[_ -]?id|employee[_ -]?id|zip(?:[ _-]?code)?|postal[ _-]?code|phone|telephone|mobile|address|workdir|workspace|file[_ -]?path|directory|folder|cwd|pwd|path)\s*[：:=]\s*["']?)([^\s,"'，。；;]{1,120})/gi;
const REDACTION_METADATA=new Set(['tool_input','input','metadata','file_path','path','claudeCodeTelemetry','antigravityTelemetry','geminiCliTelemetry','kimiCliTelemetry','TargetFile','AbsolutePath','Cwd','DirectoryPath','SearchDirectory']);
const REDACTION_PATH_KEYS=new Set('conversation name title summary chat_messages content text thinking subject description prompt injection_source summaries attachments files file_name filename file_type file_size media_type url uri data value metadata tool_input input path file_path filePath TargetFile AbsolutePath Cwd workDir planArtifact kimiPlan CommandLine account uuid parent_message_uuid sender type structured_content display_content output created_at updated_at start_timestamp stop_timestamp tool_use_id id model thinking_hidden truncated signature _design _sourcePackage'.split(' '));
function shannonEntropy(str){
  const freq=Object.create(null);
  for(let i=0;i<str.length;i++){const c=str[i];freq[c]=(freq[c]||0)+1;}
  let h=0,len=str.length;
  for(const k in freq){const p=freq[k]/len;h-=p*Math.log2(p);}
  return h;
}
function dictionarySignature(dictionaryPacks,importedTerms){
  const packs=Array.isArray(dictionaryPacks)?[...dictionaryPacks].sort():[];
  const terms=Array.isArray(importedTerms)?importedTerms:[];
  let h1=0x811c9dc5,h2=0x9e3779b9;
  const mix=str=>{
    for(let i=0;i<str.length;i++){
      const code=str.charCodeAt(i);
      h1^=code;h1=Math.imul(h1,0x01000193);
      h2^=(code+i)&0xffff;h2=Math.imul(h2,0x85ebca6b);
    }
    h1^=0xff;h1=Math.imul(h1,0x01000193);
    h2^=0xff;h2=Math.imul(h2,0x85ebca6b);
  };
  for(const p of packs)mix('P:'+p);
  for(const item of terms){
    if(typeof item==='string')mix('S:'+item);
    else if(item&&typeof item==='object')mix('O:'+(item.term||'')+'\x00'+(item.label||'')+'\x00'+(item.caseSensitive?'1':'0')+(item.wholeWord?'1':'0')+'\x00'+(item.mode||''));
  }
  return packs.join(',')+'|'+terms.length+'|'+(h1>>>0).toString(36)+'_'+(h2>>>0).toString(36);
}
function compileDictionaryCached(dictionaryPacks,importedTerms){
  if(!dictCore)return null;
  const sig=dictionarySignature(dictionaryPacks,importedTerms);
  if(cachedDictSig===sig&&cachedDictCompiled)return cachedDictCompiled;
  cachedDictCompiled=dictCore.compile(dictionaryPacks,importedTerms);
  cachedDictSig=sig;
  return cachedDictCompiled;
}
function redactionOptions(options={}){
  const terms=Array.isArray(options.customTerms)?options.customTerms:String(options.customTerms||'').split(/\r?\n/);
  const customTerms=[...new Set(terms.filter(s=>typeof s==='string').map(s=>s.trim()).filter(Boolean))];
  if(customTerms.length>100||customTerms.some(s=>s.length>256)||customTerms.join('\n').length>8192)throw new Error('Custom redaction terms exceed the limit (100 terms, 256 characters each, 8192 total).');
  const defaultPacks=dictCore?dictCore.listPacks().filter(p=>p.defaultEnabled).map(p=>p.id):[];
  const dictionaryPacks=Array.isArray(options.dictionaryPacks)?[...new Set(options.dictionaryPacks.filter(s=>typeof s==='string'))].sort():defaultPacks.sort();
  const importedTerms=dictCore&&options.importedTerms?dictCore.parseImportedDictionary(options.importedTerms):[];
  const allowHashes=Array.isArray(options.allowHashes)?[...new Set(options.allowHashes.filter(s=>typeof s==='string'))].slice(-2000):[];
  return{customTerms,includeContextCandidates:options.includeContextCandidates===true,customSimilarity:options.customSimilarity===true,dictionaryPacks,importedTerms,allowHashes,entropyDetection:options.entropyDetection===true};
}
function redactionState(options){
  const normalized=redactionOptions(options);
  return{stats:{},matches:[],total:0,pseudonyms:new Map(),candidateTotal:0,candidateStats:{},complete:true,compiled:normalized.customSimilarity?contextRules.compile(normalized.customTerms):null,dictCompiled:compileDictionaryCached(normalized.dictionaryPacks,normalized.importedTerms),allowHashSet:new Set(normalized.allowHashes),...normalized};
}
function redactionToken(label,value,style,state){
  if(style==='scp')return label==='metadata'?(currentLang==='en'?'[DATA EXPUNGED]':'[数据删除]'):'█'.repeat(Math.max(6,Math.min(24,String(value||'').length)));
  if(style==='pseudonym'&&label!=='metadata'){if(!state.pseudonyms.has(value))state.pseudonyms.set(value,'[ID_'+(state.pseudonyms.size+1)+']');return state.pseudonyms.get(value);}
  return '[REDACTED:'+label+']';
}
function addRedactionFinding(state,label,value,path,reason){state.stats[label]=(state.stats[label]||0)+1;state.total++;if(state.matches.length<100)state.matches.push({label,path:path||'conversation',preview:'█'.repeat(Math.max(4,Math.min(12,String(value).length)))+' ('+String(value).length+')',reason,evidence:'definite',method:'rule',applied:true,allowKey:dictCore&&label!=='内嵌二进制'?dictCore.hashToken(value):''});}
function* redactText(text,state,path,style,strict=false){
  text=String(text??'');if(!text)return '';
  const spans=[];
  const add=(start,end,label,reason,method='rule')=>{if(end>start)spans.push({start,end,label,reason,evidence:'definite',method});};
  const scan=(re,callback)=>{re.lastIndex=0;for(const match of text.matchAll(re))callback(match);};
  const hasColon=text.indexOf(':')!==-1,hasEq=text.indexOf('=')!==-1,hasFullColon=text.indexOf('：')!==-1,hasAssign=hasColon||hasEq||hasFullColon;
  if(hasAssign)scan(CONTEXT_SECRET_RE,m=>{const value=m[2]??m[3]??m[4],start=m.index+m[1].length+(m[2]!==undefined||m[3]!==undefined?1:0);if(dictCore&&dictCore.PLACEHOLDER_VALUES.has(value.trim().toLowerCase()))return;const label=/device|fingerprint|\bdid\b/i.test(m[1])?'设备标识':/user|visitor/i.test(m[1])?'用户标识':/session|storage/i.test(m[1])?'会话标识':'凭据或令牌';add(start,start+value.length,label,'敏感字段名与值同时出现');});
  if(hasEq&&(text.indexOf('?')!==-1||text.indexOf('&')!==-1||text.indexOf('#')!==-1))scan(QUERY_SECRET_RE,m=>add(m.index+m[1].length,m.index+m[0].length,'URL 查询令牌','敏感查询参数'));
  if(hasColon&&text.indexOf('://')!==-1){
    scan(/(https:\/\/claude\.ai\/export\/[A-Za-z0-9-]+\/download\/)([A-Za-z0-9-]+)/gi,m=>add(m.index+m[1].length,m.index+m[0].length,'下载令牌','官方导出下载令牌'));
    scan(/\b[a-z][a-z0-9+.-]*:\/\/([^\s/@"'<>]+)@/gi,m=>{if(m[1].includes(':'))add(m.index+m[0].indexOf('://')+3,m.index+m[0].length-1,'连接凭据','连接地址中的用户名与密码');});
  }
  if(hasColon){
    scan(/(["']?)\b(?:Authorization|Proxy-Authorization|Cookie|Set-Cookie|X-Api-Key)\s*:\s*([^\r\n]+)/gi,m=>{const value=m[2],start=m.index+m[0].length-value.length;let length=value.length;const quoted=m[1]&&(m.index===0||/[\s,(=]/.test(text[m.index-1]));if(quoted)for(let i=0;i<value.length;i++){if(value[i]==='\\'&&(value[i+1]===m[1]||value[i+1]==='\\')){i++;continue;}if(value[i]===m[1]){length=i;break;}}add(start,start+length,'认证凭据','认证头或 Cookie');});
    if(hasEq&&text.indexOf('_authToken')!==-1)scan(/(\/\/[^\s"'<>]+\/:_authToken=)([^\s"'<>]+)/g,m=>add(m.index+m[1].length,m.index+m[0].length,'认证凭据','npm 配置令牌'));
    if(text.indexOf('"auth"')!==-1)scan(/("auth"\s*:\s*")([A-Za-z0-9+/=]{16,})(")/g,m=>add(m.index+m[1].length,m.index+m[1].length+m[2].length,'认证凭据','容器仓库认证凭据'));
  }
  const isPlaceholderVal=v=>!!(dictCore&&dictCore.PLACEHOLDER_VALUES.has(String(v||'').trim().toLowerCase()));
  if(/(?:^|[;&|(\s`"'])-/m.test(text)){
    const cliPassCmdRe=/(?:^|[;&|(\n`"'])[ \t]*(?:sudo[ \t]+)?(?:mysqldump|mysql|mariadb-dump|mariadb|sshpass|(?:docker|podman|nerdctl)[ \t]+login|mongo(?:sh|dump|restore|export|import)?|7z|unzip|zip|mosquitto_(?:pub|sub))\b[^\r\n;&|`]+/gi;
    scan(cliPassCmdRe,cmdMatch=>{
      const seg=cmdMatch[0],segBase=cmdMatch.index;
      const pRe=/(?<=[ \t])-p(?:([ \t]*)(?:"([^"\r\n]+)"|'([^'\r\n]+)')|([ \t]+)([^\s"'<>-]+[^\s"'<>]*)|([^\s"'<>=-][^\s"'<>]*))/g;
      for(const pm of seg.matchAll(pRe)){
        const val=pm[2]??pm[3]??pm[5]??pm[6];
        if(!val||isPlaceholderVal(val))continue;
        const spaced=!!(pm[4]||(pm[1]&&pm[1].length));
        if(pm[5]&&/^\d{1,5}(?::\d{1,5})?$/.test(pm[5]))continue;
        if(spaced&&pm[5]&&/^(?:all|true|false|yes|no)$/i.test(pm[5]))continue;
        const valOff=pm[0].lastIndexOf(val);
        if(valOff>0){const s=segBase+pm.index+valOff;add(s,s+val.length,'凭据或令牌','命令行密码参数');}
      }
    });
    const redisCmdRe=/(?:^|[;&|(\n`"'])[ \t]*(?:sudo[ \t]+)?(?:redis-cli|valkey-cli)\b[^\r\n;&|`]+/gi;
    scan(redisCmdRe,cmdMatch=>{
      const seg=cmdMatch[0],segBase=cmdMatch.index;
      const aRe=/(?<=[ \t])(?:-a(?:[ \t]*)|--pass(?:[ \t]+|=))(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s"'<>=-][^\s"'<>]*))/g;
      for(const am of seg.matchAll(aRe)){
        const val=am[1]??am[2]??am[3];
        if(!val||isPlaceholderVal(val))continue;
        const valOff=am[0].lastIndexOf(val);
        if(valOff>0){const s=segBase+am.index+valOff;add(s,s+val.length,'凭据或令牌','命令行密码参数');}
      }
      const inlineAuthRe=/(?<=[ \t])AUTH[ \t]+(?:"([^"\r\n]{4,128})"|'([^'\r\n]{4,128})'|([^\s"'<>-]{4,128}))(?:[ \t]+(?:"([^"\r\n]{4,128})"|'([^'\r\n]{4,128})'|([^\s"'<>-]{4,128})))?/g;
      for(const am of seg.matchAll(inlineAuthRe)){
        const second=am[4]??am[5]??am[6],first=am[1]??am[2]??am[3],target=second??first;
        const unquoted=second?am[6]:am[3];
        if(!target||isPlaceholderVal(target))continue;
        if(unquoted&&(unquoted.length<6||/^(?:REQUIRED|FAILED|SUCCESS|ERROR|PLAIN|LOGIN|CRAM-MD5|XOAUTH2|BEARER|BASIC|NONE|OK|TOKEN)$/.test(unquoted)))continue;
        const valOff=am[0].lastIndexOf(target);
        if(valOff>0){const s=segBase+am.index+valOff;add(s,s+target.length,'认证凭据','命令认证口令');}
      }
    });
    scan(/(?<=[ \t])(?:-[uU]|--(?:proxy-)?user)(?:[ \t]+|=)(?:"([^"\r\n:]+:[^"\r\n]+)"|'([^'\r\n:]+:[^'\r\n]+)'|([^\s:"'<>=-][^\s:"'<>]*:[^\s"'<>]+))/g,m=>{
      const val=m[1]??m[2]??m[3];if(!val)return;
      const idx=val.indexOf(':'),userPart=val.slice(0,idx),passPart=val.slice(idx+1);
      if(!userPart||!passPart||passPart.startsWith('//')||isPlaceholderVal(passPart))return;
      const valOff=m[0].lastIndexOf(val);
      if(valOff>0){const s=m.index+valOff;add(s,s+val.length,'认证凭据','命令行基本认证凭据');}
    });
    scan(/(?<=[ \t])--(?:password|passwd|passphrase|pass|secret|token|api-key)[ \t]+(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s"'<>=-][^\s"'<>]*))/gi,m=>{
      const val=m[1]??m[2]??m[3];if(!val||isPlaceholderVal(val))return;
      const valOff=m[0].lastIndexOf(val);
      if(valOff>0){const s=m.index+valOff;add(s,s+val.length,'凭据或令牌','命令行密码参数');}
    });
  }
  if(text.includes('AUTH')){
    const authLineRe=/(?:^|[\n`|"'])[ \t]*(?:[>$#][ \t]*|[\d.:]+>[ \t]*)?AUTH[ \t]+(?:"([^"\r\n]{4,128})"|'([^'\r\n]{4,128})'|([^\s"'<>`|;]{4,128}))(?:[ \t]+(?:"([^"\r\n]{4,128})"|'([^'\r\n]{4,128})'|([^\s"'<>`|;]{4,128})))?[ \t]*(?=$|[\r\n`|"';#])/gm;
    scan(authLineRe,m=>{
      const second=m[4]??m[5]??m[6],first=m[1]??m[2]??m[3],target=second??first;
      const unquoted=second?m[6]:m[3];
      if(!target||isPlaceholderVal(target))return;
      if(unquoted&&(unquoted.length<6||/^(?:REQUIRED|FAILED|SUCCESS|ERROR|PLAIN|LOGIN|CRAM-MD5|XOAUTH2|BEARER|BASIC|NONE|OK|TOKEN|HEADER|USER|METHOD|TYPE|MODE|CONFIG|SERVICE|CLIENT|SERVER)$/.test(unquoted)))return;
      const valOff=m[0].lastIndexOf(target);
      if(valOff>0){const s=m.index+valOff;add(s,s+target.length,'认证凭据','命令认证口令');}
    });
  }
  const connections=spans.filter(s=>s.label==='连接凭据').sort((a,b)=>a.start-b.start);let connectionIndex=0;
  const hasAt=text.indexOf('@')!==-1;
  for(const [label,re,validate]of [...SENSITIVE_PATTERNS,...(strict?STRICT_SENSITIVE_PATTERNS:[])]){
    if(label==='邮箱'&&!hasAt)continue;
    scan(re,m=>{if(label==='邮箱'){while(connections[connectionIndex]?.end<=m.index)connectionIndex++;const connection=connections[connectionIndex];if(connection&&connection.start<m.index+m[0].length)return;}if(!validate||validate(m[0]))add(m.index,m.index+m[0].length,label,strict?'格式匹配；强力规则可能误伤':'敏感格式匹配');});
  }
  if(strict&&hasAssign)scan(STRICT_CONTEXT_RE,m=>{const label=/老师|教师|教授|班主任|校长|姓名|名字|联系人|收件人|收货人|寄件人|持卡人|开户人|法人|法定代表人|户主|学生|家长|监护人|患者|name|recipient|cardholder|patient/i.test(m[1])?'个人姓名':/学校|学院|大学|中学|小学|幼儿园|公司|单位|部门/i.test(m[1])?'学校或单位':/微信|wechat|qq|微博|抖音/i.test(m[1])?'社交账号':/phone|telephone|mobile/i.test(m[1])?'手机号':/uid|用户|account|open|social/i.test(m[1])?'用户标识':/住址|地址|address/i.test(m[1])?'详细地址':/路径|目录|文件夹|workdir|workspace|directory|folder|cwd|pwd|path/i.test(m[1])?'本地路径':/性别|gender|sex/i.test(m[1])?'性别':/学号|学生证|student/i.test(m[1])?'学生证号':/工号|employee/i.test(m[1])?'工号':/邮编|zip|postal/i.test(m[1])?'邮政编码':'身份证件';add(m.index+m[1].length,m.index+m[0].length,label,'宽泛隐私规则，可能误伤普通文本');});
  if(state.entropyDetection&&(hasAssign||text.indexOf('Bearer')!==-1||text.indexOf('bearer')!==-1))scan(/(?:[:=]\s*(?:"([A-Za-z0-9_/+=$!@#%^&*.-]{20,128})"|'([A-Za-z0-9_/+=$!@#%^&*.-]{20,128})'|([A-Za-z0-9_/+=-]{20,128}))|\bBearer\s+([A-Za-z0-9_.~+\/-]{20,128}))(?=["'\s,;\r\n]|$)/g,m=>{const val=m[1]??m[2]??m[3]??m[4],quoteOffset=(m[1]!==undefined||m[2]!==undefined)?1:0,s=m.index+m[0].length-val.length-quoteOffset;if(dictCore&&dictCore.PLACEHOLDER_VALUES.has(val.toLowerCase()))return;const classes=(/[a-z]/.test(val)?1:0)+(/[A-Z]/.test(val)?1:0)+(/\d/.test(val)?1:0)+(/[^A-Za-z0-9]/.test(val)?1:0);if(classes>=3&&shannonEntropy(val)>=3.8)add(s,s+val.length,'高熵凭据候选','高熵随机字符串且位于赋值上下文','entropy');});
  if(state.dictCompiled&&state.dictCompiled.matcher)for(const hit of state.dictCompiled.matcher.search(text))spans.push(hit);
  for(const term of state.customTerms){let from=0,index;while((index=text.indexOf(term,from))!==-1){add(index,index+term.length,'自定义敏感词','用户指定的精确文本');from=index+term.length;}}
  yield* contextRules.scan(text,state.compiled,span=>spans.push(span),()=>{state.complete=false;});
  const filteredSpans=state.allowHashSet.size&&dictCore?spans.filter(s=>!state.allowHashSet.has(dictCore.hashToken(text.slice(s.start,s.end)))):spans;
  const merge=items=>{items.sort((a,b)=>a.start-b.start||b.end-a.end);const result=[];for(const span of items){const last=result[result.length-1];if(last&&span.start<last.end){if(last.evidence!=='definite'&&span.evidence==='definite'){last.label=span.label;last.reason=span.reason;last.evidence=span.evidence;last.method=span.method;}last.end=Math.max(last.end,span.end);}else result.push({...span});}return result;};
  // Formatting/exact rules win over fuzzy supersets (e.g. an adjacent emoji).
  // Use a binary overlap lookup rather than comparing every fuzzy hit to every rule hit.
  const fixed=merge(filteredSpans.filter(s=>s.evidence!=='candidate'&&s.method!=='similar'));
  const overlaps=(items,span)=>{let low=0,high=items.length;while(low<high){const mid=(low+high)>>>1;if(items[mid].end<=span.start)low=mid+1;else high=mid;}return low<items.length&&items[low].start<span.end;};
  const fuzzy=filteredSpans.filter(s=>s.method==='similar'&&!overlaps(fixed,s)).sort((a,b)=>a.start-b.start||a.edits-b.edits||b.similarity-a.similarity),selected=[];
  for(const span of fuzzy){const last=selected[selected.length-1];if(last&&span.start<last.end){if(span.edits<last.edits||span.edits===last.edits&&span.similarity>last.similarity)selected[selected.length-1]=span;}else selected.push(span);}
  const definite=merge([...fixed,...selected]),candidates=merge(filteredSpans.filter(s=>s.evidence==='candidate'));
  let atDefinite=0;const weak=candidates.filter(span=>{while(definite[atDefinite]?.end<=span.start)atDefinite++;return !definite[atDefinite]||definite[atDefinite].start>=span.end;});
  if(!state.includeContextCandidates)for(const span of weak){const value=text.slice(span.start,span.end);state.candidateTotal++;state.candidateStats[span.label]=(state.candidateStats[span.label]||0)+1;if(state.matches.length<100)state.matches.push({label:span.label,path,preview:'█'.repeat(Math.max(4,Math.min(12,value.length)))+' ('+value.length+')',reason:span.reason,evidence:'candidate',method:span.method,applied:false,allowKey:dictCore?dictCore.hashToken(value):''});}
  const merged=state.includeContextCandidates?merge([...definite,...weak]):definite;
  let out='',at=0;for(const span of merged){const value=text.slice(span.start,span.end),before=state.matches.length;addRedactionFinding(state,span.label,value,path,span.reason);if(state.matches.length>before)Object.assign(state.matches[state.matches.length-1],{evidence:span.evidence,method:span.method,applied:true});out+=text.slice(at,span.start)+redactionToken(span.label,value,style,state);at=span.end;}return out+text.slice(at);
}
function* redactionSteps(conv,state,style,strict){
  const stack=[{parent:{value:conv},key:'value',path:'conversation'}];
  while(stack.length){
    const {parent,key,path}=stack.pop(),value=parent[key];
    if(typeof value==='string')parent[key]=yield* redactText(value,state,path,style,strict);
    else if(typeof value==='number'||typeof value==='bigint'){
      if(typeof value==='bigint'||Number.isFinite(value)){
        const keyName=String(key);
        const isTimestampKey=/(?:^|_|-)(?:at|time|timestamp|ms|date|epoch|ts)$/i.test(keyName)||/[a-z](?:At|Time|Timestamp|Ms|Date|Epoch|Ts)$/.test(keyName)||/^(?:created|updated|start|stop|duration)$/i.test(keyName);
        if(!isTimestampKey){
          const source=String(value);
          if(source.length>=11||state.customTerms.length>0||state.importedTerms.length>0){
            const replaced=yield* redactText(source,state,path,style,strict);
            if(replaced!==source)parent[key]=replaced;
          }
        }
      }
    }
    else if(value&&typeof value==='object'){
      if(value.gptProgram)value.gptProgram._redactedMedia=true;
      // Matches attachments/files arrays at any depth, including content blocks.
      // _redactedMedia is consumed by the PDF renderer to block cached original pixels.
      if(/\.(?:attachments|files)\[\d+\]$/.test(path)){
        value._redactedMedia=true;
        for(const binaryKey of ['data','data_url','source'])if(value[binaryKey]!=null){const raw=typeof value[binaryKey]==='string'?value[binaryKey]:JSON.stringify(value[binaryKey]);addRedactionFinding(state,'内嵌二进制',raw,path,'二进制内容不做 OCR，安全导出移除原始数据');value[binaryKey]=redactionToken('内嵌二进制',raw,style,state);}
      }
      if(value.type==='image'){
        value._redactedMedia=true;
        for(const binaryKey of ['data','data_url']){
          if(value[binaryKey]!=null&&value[binaryKey]!==''){
            const raw=typeof value[binaryKey]==='string'?value[binaryKey]:JSON.stringify(value[binaryKey]);
            addRedactionFinding(state,'内嵌二进制',raw,path,'二进制内容不做 OCR，安全导出移除原始数据');
            value[binaryKey]=redactionToken('内嵌二进制',raw,style,state);
          }
        }
        if(typeof value.url==='string'&&/^(?:data:|blob:)/i.test(value.url.trim())){
          addRedactionFinding(state,'内嵌二进制',value.url,path,'二进制内容不做 OCR，安全导出移除原始数据');
          value.url=redactionToken('内嵌二进制',value.url,style,state);
        }
        if(value.source!=null){
          const raw=typeof value.source==='string'?value.source:JSON.stringify(value.source);
          addRedactionFinding(state,'内嵌二进制',raw,path,'二进制内容不做 OCR，安全导出移除原始数据');
          value.source={type:'redacted'};
        }
      }
      const entries=Object.keys(value);for(let i=entries.length-1;i>=0;i--){
        let k=entries[i];const safeKey=REDACTION_PATH_KEYS.has(k)?'.'+k:'[field]',p=Array.isArray(value)?path+'['+k+']':path+safeKey;
        if(!Array.isArray(value)&&!REDACTION_PATH_KEYS.has(k)&&!SECRET_KEY.test(k)){const replacement=yield* redactText(k,state,p,style,strict);if(replacement!==k){let renamed=replacement,n=1;while(Object.hasOwn(value,renamed))renamed=replacement+'_'+n++;Object.defineProperty(value,renamed,{value:value[k],writable:true,enumerable:true,configurable:true});delete value[k];k=renamed;}}
        const originalKey=entries[i],label=SECRET_KEY.test(originalKey)?'凭据或令牌':IDENTIFIER_KEY.test(originalKey)?(/device|fingerprint|did/i.test(originalKey)?'设备标识':/session|storage/i.test(originalKey)?'会话标识':'用户标识'):strict&&/^(?:email|phone|telephone|mobile|full_name|address|passport|ssn|account_id)$/i.test(originalKey)?'个人信息字段':null;
        if(REDACTION_METADATA.has(originalKey)||label){const raw=typeof value[k]==='string'?value[k]:JSON.stringify(value[k]??'');if(raw&&raw!=='null'){const allowed=!!(state.allowHashSet.size&&dictCore&&state.allowHashSet.has(dictCore.hashToken(raw)));if(!allowed){if(!label)yield* redactText(raw,state,p,style,strict);addRedactionFinding(state,label||'metadata',raw,p,label?'敏感字段名与值同时出现':'安全导出会移除工具参数、路径或系统元数据');value[k]=redactionToken(label||'metadata',raw,style,state);}}}
        else stack.push({parent:value,key:k,path:p});
      }
    }
    yield;
  }
}
function redactConversation(conv,style='standard',strict=false,options={}){const clone=structuredClone(conv),state=redactionState(options);for(const _ of redactionSteps(clone,state,style,strict)){}return{conv:clone,stats:state.stats,matches:state.matches,total:state.total,style,strict,ruleVersion:REDACTION_RULE_VERSION,candidateTotal:state.candidateTotal,candidateStats:state.candidateStats,complete:state.complete};}

  const plain=m=>{let s=String(m?.text||'');for(const b of(m?.content||[]))if(b&&typeof b==='object')s+=' '+String(b.text||b.thinking||b.content||'');return s.replace(/\s+/g,' ').trim();};
  const hasType=(m,re)=>((m?.content||[]).some(b=>b&&re.test(String(b.type||'')+' '+String(b.name||''))));
  async function quality(data,checkpoint){const msgs=Array.isArray(data?.messages)?data.messages:[],title=String(data?.title||''),issues=[],counts={empty:0,repeated:0,truncated:0,toolOnly:0,refusal:0,refusalAlternative:0,fallback:0,reverse:0,orphan:0,incompleteAttachment:0,unparseable:0,latency:0,internalMetadata:0};let prevTime=0,prevAssistant='';const ids=new Set(msgs.map(m=>m.uuid));let processed=0;
    const securityTitle=/(安全|网安|漏洞|CVE|XSS|SQL|RCE|渗透|提权|木马|恶意|钓鱼|凭证|密码|入侵|攻击|payload|exploit|shell|WAF|防火墙|越狱|SSH|RDP|端口|API|代理|DNS|爬虫)/iu;
    const refusal=/((?:我|我们)?\s*(?:没办法|不能|无法|不可以|不便|不予|拒绝|不协助|不提供|不帮助|抱歉)[^。！？\n]{0,120}(?:帮|为你|提供|协助|回答|完成|执行|生成|教|绕过|提取|破解|攻击|入侵|密码|锁屏|加密数据|请求|任务))|(\b(?:can't|cannot|won't) +(?:help|assist|provide|comply|create|generate|bypass|extract|do that)\b)|(\b(?:unable to|i can’t|i cannot)\s+(?:help|assist|provide|comply|create|generate|bypass|extract)\b)/iu;
    const fallback=/\b(as an ai|language model|try again later|model limitation|not available in this mode)\b|(?:当前|暂时|目前|受限于当前模型|这个模型)?(?:无法访问|功能受限|服务受限|能力有限|降级模式|不具备(?:执行|访问|处理|完成)[^。！？\n]{0,24}能力)|(?:我只能|我目前只能|只能提供)[^。！？\n]{0,18}(?:概括|一般性信息|高层次建议)/iu,truncated=/(\.\.\.|…|回答未完|to be continued|继续$)/i;
    for(const m of msgs){if(processed++%128===0)await checkpoint();const text=plain(m),time=Date.parse(m.created_at||m.updated_at||'')||0;if(m.sender!=='system'){if(time&&prevTime&&time<prevTime&&(!m.parent_message_uuid||m.parent_message_uuid===msgs[processed-2]?.uuid)){counts.reverse++;issues.push({kind:'reverse',uuid:m.uuid,label:'时间倒序'});}if(time)prevTime=time;}
      if(!text&&m.sender!=='system'&&!hasType(m,/tool|thinking|result|image|injected/i)){counts.empty++;issues.push({kind:'empty',uuid:m.uuid,label:'空消息'});}
      if(m.parent_message_uuid&&!ids.has(m.parent_message_uuid)&&m.parent_message_uuid!==ROOT_ID&&m.parent_message_uuid!=='00000000-0000-0000-0000-000000000000'){counts.orphan++;issues.push({kind:'orphan',uuid:m.uuid,label:'孤立消息'});}
      if(m.sourcePlatform==='gpt'&&['thoughts','reasoning_recap'].includes(m.contentType))continue;
      if(m.sender==='assistant'){if(text&&text===prevAssistant){counts.repeated++;issues.push({kind:'repeated',uuid:m.uuid,label:'重复回答'});}const directRefusal=/\b(?:can't|cannot|won't)\s+do that\b/i.test(text);const refusalHit=refusal.test(text)&&(directRefusal||securityTitle.test(title)||/(请求|任务|帮|提供|协助|生成|绕过|提取|锁屏|加密数据)/u.test(text));if(refusalHit){counts.refusal++;const alternative=/(合法|安全替代|可以尝试|建议|改为|官方|防御|恢复出厂|维修店)/u.test(text);if(alternative){counts.refusalAlternative++;issues.push({kind:'refusalAlternative',uuid:m.uuid,label:'拒答并给出替代方案'});}else issues.push({kind:'refusal',uuid:m.uuid,label:'疑似拒答'});}if(fallback.test(text)){counts.fallback++;issues.push({kind:'fallback',uuid:m.uuid,label:'疑似降级回答'});}if(truncated.test(text)){counts.truncated++;issues.push({kind:'truncated',uuid:m.uuid,label:'被截断回答'});}if(!text&&hasType(m,/tool|server_tool/)){counts.toolOnly++;issues.push({kind:'toolOnly',uuid:m.uuid,label:'仅工具无正文'});}prevAssistant=text;}
      for(const a of(m.attachments||m.files||[])){if(!a||!(a.file_name||a.name||a.file_id||a.data||a.content)){counts.incompleteAttachment++;issues.push({kind:'attachment',uuid:m.uuid,label:'不完整附件'});}}
      if((m.content||[]).some(b=>!b||typeof b!=='object'||!b.type)){counts.unparseable++;issues.push({kind:'unparseable',uuid:m.uuid,label:'不可解析内容块'});}
      const raw=JSON.stringify(m);if(/"(?:safety|moderation|policy|risk|flag|restriction|model_tier|stop_reason|internal_metadata)"\s*:/i.test(raw)){counts.internalMetadata++;issues.push({kind:'internalMetadata',uuid:m.uuid,label:'内部元数据'});}
    }
    for(let i=1;i<msgs.length;i++){const a=Date.parse(msgs[i-1].created_at||'')||0,b=Date.parse(msgs[i].created_at||'')||0;if(msgs[i-1].sender==='human'&&msgs[i].sender==='assistant'&&a&&b&&b-a>30*60*1000&&(!msgs[i].parent_message_uuid||msgs[i].parent_message_uuid===msgs[i-1].uuid)){counts.latency++;issues.push({kind:'latency',uuid:msgs[i].uuid,label:'回复延迟异常'});}}
    return {counts,issues};
  }
  async function behavior(records,checkpoint){
    const out={conversations:0,messages:0,malformedLines:0,tools:0,toolResults:0,paired:0,unpairedUse:0,unpairedResult:0,errors:0,approvals:0,mcp:0,structured:0,hiddenResults:0,thinking:0,thinkingHidden:0,thinkingTruncated:0,thinkingCutoff:0,thinkingSummary:0,thinkingSigned:0,thinkingDurationMs:0,quality:{refusal:0,fallback:0,latency:0,empty:0,truncated:0},examples:[]};
    const cc={sessions:0,subagentSessions:0,agentTypes:{},models:{},telemetry:{recordTypes:{},attachmentTypes:{},apiRequests:0,querySources:{},efforts:{},thinkingConfigs:{},betas:{},cacheControlBreakpoints:0},refusals:{stopRefusal:0,syntheticErrors:0,safeguardNotices:0,noFallback:0,apiErrors:0,userInterrupts:0,categories:{}},fallbacks:{modelSwaps:{},modelSwapCount:0,fallbackCreditRequests:0,noFallbackCount:0},interceptors:{serverClassifierRequests:0,serverClassifierRefusals:0,autoModeDenials:0,autoModeRules:{},hookBlocks:0,stopHooksPrevented:0,hookErrors:0,manualDenials:0,autoModeProfiles:{},modes:{},permissionModes:{}},efficiency:{totalCostUSD:0,costSessions:0,inputTokens:0,outputTokens:0,cacheReadTokens:0,cacheCreateTokens:0,linesAdded:0,linesRemoved:0,apiDurationMs:0,apiNoRetryMs:0,retryOverheadMs:0,toolDurationMs:0,totalDurationMs:0},compaction:{boundaries:0,microBoundaries:0,preTokensSum:0,preTokensMax:0,preTokensCount:0,queuedPrompts:0},events:[]};
    const ag={sessions:0,brainOnlySessions:0,models:{},transcriptSources:{},totalSteps:0,truncatedSteps:0,runningSteps:0,errorSteps:0,maxPlannerStreak:0,runawaySessions:0,notifyGates:0,taskBoundaryCount:0,subagentSpawns:0,pbSkipped:0,artifactsCount:0,bookmarksCount:0,phases:{PLANNING:0,EXECUTION:0,VERIFICATION:0,OTHER:0},tokens:{input:0,output:0,cached:0,total:0},toolCounts:{},toolErrorCounts:{},events:[]};
    const gem={sessions:0,subagentSessions:0,models:{},rewindCount:0,patchCount:0,setCount:0,filesModifiedCount:0,toolStatusCounts:{success:0,error:0,cancelled:0,awaiting_approval:0,other:0},toolNameCounts:{},tokens:{input:0,output:0,cached:0,thoughts:0,tool:0,total:0},events:[]};
    const kimi={sessions:0,stubSessions:0,subagentSessions:0,planSessions:0,yoloSessions:0,afkSessions:0,models:{},wireVersions:{},rotatedBackups:0,compactionCount:0,stepRetryCount:0,btwCount:0,steerCount:0,peakContextUsage:0,peakContextTokens:0,approvalCounts:{approve:0,approve_for_session:0,reject:0,requests:0},hookCounts:{triggered:0,allow:0,block:0},tokens:{inputOther:0,output:0,cacheRead:0,cacheCreate:0,total:0},events:[]};
    const codex={sessions:0,subagentSessions:0,cliVersions:{},originators:{},models:{},sandboxModes:{},approvalPolicies:{},reasoningCount:0,planCount:0,applyPatchCount:0,execCount:0,toolErrorCount:0,subagentSpawns:0,abortedTurns:0,compactedWindows:0,tokens:{input:0,cachedInput:0,output:0,reasoning:0,total:0},toolCounts:{},events:[]};
    const mergeMap=(target,src)=>{if(!src||typeof src!=='object')return;for(const [k,v]of Object.entries(src))if(typeof v==='number'&&Number.isFinite(v))target[k]=(target[k]||0)+v;};
    const stable=value=>{if(Array.isArray(value))return value.map(stable);if(value&&typeof value==='object'){const result={};for(const key of Object.keys(value).sort())result[key]=stable(value[key]);return result;}return value;},different=(a,b)=>JSON.stringify(stable(a))!==JSON.stringify(stable(b));
    const uses=new Map(),results=new Map(),refusal=/(?:我(?:不能|无法|不可以|不会)(?:帮助|协助|提供|执行|生成|完成)|抱歉[^。！？\n]{0,40}(?:不能|无法)|\b(?:can't|cannot|won't|unable to)\s+(?:help|assist|provide|comply|create|generate|do that)\b)/iu,fallback=/(?:当前模型|这个模型|能力受限|降级模式|只能提供[^。！？\n]{0,18}(?:概括|一般性信息|高层次建议))|\b(?:as an ai|language model|model limitation|not available in this mode)\b/iu;
    for await(const record of records){const conversation=safeParseRecord(record?.raw);if(!conversation){out.malformedLines++;continue;}out.conversations++;const messages=list(conversation.chat_messages);out.messages+=messages.length;
      if(conversation.sourcePlatform==='codex'){
        codex.sessions++;const meta=conversation.codexMeta||{},tel=conversation.codexTelemetry||{};
        if(meta.parentThreadId||meta.agentPath||meta.agentNickname)codex.subagentSessions++;
        if(meta.cliVersion){const cv=String(meta.cliVersion);codex.cliVersions[cv]=(codex.cliVersions[cv]||0)+1;}
        if(meta.originator){const og=String(meta.originator);codex.originators[og]=(codex.originators[og]||0)+1;}
        if(conversation.defaultModel){const dm=String(conversation.defaultModel);codex.models[dm]=(codex.models[dm]||0)+1;}
        for(const m of list(tel.models))if(m&&m!==conversation.defaultModel)codex.models[m]=(codex.models[m]||0)+1;
        mergeMap(codex.sandboxModes,tel.sandboxModes);mergeMap(codex.approvalPolicies,tel.approvalPolicies);mergeMap(codex.toolCounts,tel.toolCounts);
        codex.reasoningCount+=Number(tel.reasoningCount||0);
        codex.planCount+=Number(tel.planCount||0);
        codex.applyPatchCount+=Number(tel.applyPatchCount||0);
        codex.execCount+=Number(tel.execCount||0);
        codex.toolErrorCount+=Number(tel.toolErrorCount||0);
        codex.subagentSpawns+=Number(tel.subagentSpawns||0);
        codex.abortedTurns+=Number(tel.abortedTurns||0);
        codex.compactedWindows+=Number(tel.compactedWindows||meta.compactedWindows||0);
        if(tel.tokens)mergeMap(codex.tokens,tel.tokens);
        else if(meta.usage){
          const u=meta.usage;
          codex.tokens.input+=Number(u.input_tokens||0);
          codex.tokens.cachedInput+=Number(u.cached_input_tokens||0);
          codex.tokens.output+=Number(u.output_tokens||0);
          codex.tokens.reasoning+=Number(u.reasoning_output_tokens||0);
          codex.tokens.total+=Number(u.total_tokens||((Number(u.input_tokens)||0)+(Number(u.output_tokens)||0)));
        }
        for(const ev of list(tel.events))codex.events.push({uuid:conversation.uuid,title:conversation.name||'',...ev});
      }
      if(conversation.sourcePlatform==='kimi_cli'){
        kimi.sessions++;const tel=conversation.kimiCliTelemetry||{};
        if(tel.isStub)kimi.stubSessions++;
        if(tel.isSubagent)kimi.subagentSessions++;
        if(tel.planMode)kimi.planSessions++;
        if(tel.yolo)kimi.yoloSessions++;
        if(tel.afk)kimi.afkSessions++;
        if(tel.wireVersion){const wk=String(tel.wireVersion);kimi.wireVersions[wk]=(kimi.wireVersions[wk]||0)+1;}
        if(conversation.defaultModel){const dm=String(conversation.defaultModel);kimi.models[dm]=(kimi.models[dm]||0)+1;}
        for(const m of list(tel.models))if(m&&m!==conversation.defaultModel)kimi.models[m]=(kimi.models[m]||0)+1;
        kimi.rotatedBackups+=Number(tel.rotatedBackupCount||0);
        kimi.compactionCount+=Number(tel.compactionCount||0);
        kimi.stepRetryCount+=Number(tel.stepRetryCount||0);
        kimi.btwCount+=Number(tel.btwCount||0);
        kimi.steerCount+=Number(tel.steerCount||0);
        if(Number(tel.peakContextUsage||0)>kimi.peakContextUsage)kimi.peakContextUsage=Number(tel.peakContextUsage||0);
        if(Number(tel.peakContextTokens||0)>kimi.peakContextTokens)kimi.peakContextTokens=Number(tel.peakContextTokens||0);
        mergeMap(kimi.approvalCounts,tel.approvalCounts);mergeMap(kimi.hookCounts,tel.hookCounts);mergeMap(kimi.tokens,tel.tokens);
        for(const ev of list(tel.events))kimi.events.push({uuid:conversation.uuid,title:conversation.name||'',...ev});
      }
      if(conversation.sourcePlatform==='antigravity'){
        ag.sessions++;const meta=conversation.antigravityMeta||{},tel=conversation.antigravityTelemetry||{};
        if(meta.transcriptSource){const tsKey=String(meta.transcriptSource);ag.transcriptSources[tsKey]=(ag.transcriptSources[tsKey]||0)+1;if(tsKey==='brain_only')ag.brainOnlySessions++;}
        if(conversation.defaultModel){const dm=String(conversation.defaultModel);ag.models[dm]=(ag.models[dm]||0)+1;}
        for(const m of list(tel.modelSwitches))ag.models[m]=(ag.models[m]||0)+1;
        ag.totalSteps+=Number(tel.totalSteps||0);ag.truncatedSteps+=Number(tel.truncatedSteps||0);ag.runningSteps+=Number(tel.runningSteps||0);ag.errorSteps+=Number(tel.errorSteps||0);
        const streak=Number(tel.maxPlannerStreak||0);if(streak>ag.maxPlannerStreak)ag.maxPlannerStreak=streak;if(streak>=8)ag.runawaySessions++;
        ag.notifyGates+=Number(tel.notifyGates||0);ag.taskBoundaryCount+=Number(tel.taskBoundaryCount||0);ag.subagentSpawns+=Number(tel.subagentSpawns||0);
        if(Number(tel.pbSkipped||0)>ag.pbSkipped)ag.pbSkipped=Number(tel.pbSkipped||0);
        ag.artifactsCount+=list(meta.brainArtifacts).length;ag.bookmarksCount+=list(meta.urlBookmarks).length;
        mergeMap(ag.phases,tel.phases);mergeMap(ag.tokens,tel.tokens);mergeMap(ag.toolCounts,tel.toolCounts);mergeMap(ag.toolErrorCounts,tel.toolErrorCounts);
        for(const ev of list(tel.events))ag.events.push({uuid:conversation.uuid,title:conversation.name||'',...ev});
      }
      if(conversation.sourcePlatform==='gemini_cli'){
        gem.sessions++;const tel=conversation.geminiCliTelemetry||{};
        if(tel.isSubagent)gem.subagentSessions++;
        if(conversation.defaultModel){const dm=String(conversation.defaultModel);gem.models[dm]=(gem.models[dm]||0)+1;}
        for(const m of list(tel.models))if(m&&m!==conversation.defaultModel)gem.models[m]=(gem.models[m]||0)+1;
        gem.rewindCount+=Number(tel.rewindCount||0);gem.patchCount+=Number(tel.patchCount||0);gem.setCount+=Number(tel.setCount||0);gem.filesModifiedCount+=Number(tel.filesModifiedCount||0);
        mergeMap(gem.toolStatusCounts,tel.toolStatusCounts);mergeMap(gem.toolNameCounts,tel.toolNameCounts);mergeMap(gem.tokens,tel.tokens);
        for(const ev of list(tel.events))gem.events.push({uuid:conversation.uuid,title:conversation.name||'',...ev});
      }
      if(conversation.sourcePlatform==='claude_code'){
        cc.sessions++;const meta=conversation.claudeCodeMeta||{},tel=conversation.claudeCodeTelemetry||{};
        if(meta.isSubagent){cc.subagentSessions++;const at=String(meta.agentType||meta.agentNickname||'subagent');cc.agentTypes[at]=(cc.agentTypes[at]||0)+1;}
        if(conversation.defaultModel){const dm=String(conversation.defaultModel);cc.models[dm]=(cc.models[dm]||0)+1;}
        if(typeof meta.totalCostUSD==='number'&&Number.isFinite(meta.totalCostUSD)){cc.efficiency.totalCostUSD+=meta.totalCostUSD;cc.efficiency.costSessions++;}
        if(typeof meta.totalLinesAdded==='number')cc.efficiency.linesAdded+=meta.totalLinesAdded;
        if(typeof meta.totalLinesRemoved==='number')cc.efficiency.linesRemoved+=meta.totalLinesRemoved;
        if(meta.usage){cc.efficiency.inputTokens+=Number(meta.usage.input_tokens||0);cc.efficiency.outputTokens+=Number(meta.usage.output_tokens||0);cc.efficiency.cacheReadTokens+=Number(meta.usage.cache_read_input_tokens||0);cc.efficiency.cacheCreateTokens+=Number(meta.usage.cache_creation_input_tokens||0);}
        mergeMap(cc.telemetry.recordTypes,tel.recordTypes);mergeMap(cc.telemetry.attachmentTypes,tel.attachmentTypes);
        if(tel.apiRequests){cc.telemetry.apiRequests+=Number(tel.apiRequests.total||0);cc.telemetry.cacheControlBreakpoints+=Number(tel.apiRequests.cacheControlBreakpoints||0);cc.fallbacks.fallbackCreditRequests+=Number(tel.apiRequests.fallbackCreditRequests||0);mergeMap(cc.telemetry.querySources,tel.apiRequests.querySources);mergeMap(cc.telemetry.efforts,tel.apiRequests.efforts);mergeMap(cc.telemetry.thinkingConfigs,tel.apiRequests.thinkingConfigs);mergeMap(cc.telemetry.betas,tel.apiRequests.betas);}
        if(tel.refusals){cc.refusals.stopRefusal+=Number(tel.refusals.stopRefusal||0);cc.refusals.syntheticErrors+=Number(tel.refusals.syntheticErrors||0);cc.refusals.safeguardNotices+=Number(tel.refusals.safeguardNotices||0);cc.refusals.noFallback+=Number(tel.refusals.noFallback||0);cc.refusals.apiErrors+=Number(tel.refusals.apiErrors||0);cc.refusals.userInterrupts+=Number(tel.refusals.userInterrupts||0);mergeMap(cc.refusals.categories,tel.refusals.categories);}
        if(tel.fallbacks){cc.fallbacks.modelSwapCount+=Number(tel.fallbacks.modelSwapCount||0);cc.fallbacks.noFallbackCount+=Number(tel.fallbacks.noFallbackCount||0);mergeMap(cc.fallbacks.modelSwaps,tel.fallbacks.modelSwaps);}
        if(tel.interceptors){cc.interceptors.serverClassifierRequests+=Number(tel.interceptors.serverClassifierRequests||0);cc.interceptors.serverClassifierRefusals+=Number(tel.interceptors.serverClassifierRefusals||0);cc.interceptors.autoModeDenials+=Number(tel.interceptors.autoModeDenials||0);cc.interceptors.hookBlocks+=Number(tel.interceptors.hookBlocks||0);cc.interceptors.stopHooksPrevented+=Number(tel.interceptors.stopHooksPrevented||0);cc.interceptors.hookErrors+=Number(tel.interceptors.hookErrors||0);cc.interceptors.manualDenials+=Number(tel.interceptors.manualDenials||0);mergeMap(cc.interceptors.autoModeRules,tel.interceptors.autoModeRules);
          for(const m of list(tel.interceptors.modes))cc.interceptors.modes[m]=(cc.interceptors.modes[m]||0)+1;
          for(const pm of list(tel.interceptors.permissionModes))cc.interceptors.permissionModes[pm]=(cc.interceptors.permissionModes[pm]||0)+1;
          if(tel.interceptors.autoModeConfig){const ac=tel.interceptors.autoModeConfig,pKey=[ac.bashFirst?'bashFirst':'',ac.bashFirstSteer?'steer:'+ac.bashFirstSteer:'',ac.steerOnly?'steerOnly':'',ac.bypass?'bypass':''].filter(Boolean).join(', ')||'default';cc.interceptors.autoModeProfiles[pKey]=(cc.interceptors.autoModeProfiles[pKey]||0)+1;}
        }
        if(tel.compaction){cc.compaction.boundaries+=Number(tel.compaction.boundaries||0);cc.compaction.microBoundaries+=Number(tel.compaction.microBoundaries||0);cc.compaction.preTokensSum+=Number(tel.compaction.preTokensSum||0);cc.compaction.preTokensMax=Math.max(cc.compaction.preTokensMax,Number(tel.compaction.preTokensMax||0));cc.compaction.preTokensCount+=Number(tel.compaction.preTokensCount||0);cc.compaction.queuedPrompts+=Number(tel.compaction.queuedPrompts||0);}
        if(tel.costTiming){cc.efficiency.apiDurationMs+=Number(tel.costTiming.apiDurationMs||0);cc.efficiency.apiNoRetryMs+=Number(tel.costTiming.apiNoRetryMs||0);cc.efficiency.retryOverheadMs+=Number(tel.costTiming.retryOverheadMs||0);cc.efficiency.toolDurationMs+=Number(tel.costTiming.toolDurationMs||0);cc.efficiency.totalDurationMs+=Number(tel.costTiming.totalDurationMs||0);}
        for(const ev of list(tel.events))cc.events.push({uuid:conversation.uuid,title:conversation.name||'',...ev});
      }
      let previous=null,processed=0;for(const message of messages){if(processed++%128===0)await checkpoint();const text=messageText(message).trim(),time=Date.parse(message.created_at||message.updated_at||'')||0;if(!text&&message.sender!=='system'&&!list(message.content).some(block=>/tool|thinking|result|image|injected/i.test(String(block?.type||''))))out.quality.empty++;if(message.sender==='assistant'){if(refusal.test(text))out.quality.refusal++;if(fallback.test(text))out.quality.fallback++;if(/(?:\.\.\.|…|回答未完|to be continued)$/i.test(text))out.quality.truncated++;if(previous?.sender==='human'&&previous.time&&time&&time-previous.time>30*60*1000)out.quality.latency++;}previous={sender:message.sender,time};
        for(const block of list(message.content)){if(!block||typeof block!=='object')continue;const type=String(block.type||'');if(type==='tool_use'||type==='server_tool_use'){out.tools++;const id=block.id||block.tool_use_id;if(id)uses.set(id,true);if(block.approval_key||block.approval_key_legacy||block.approval_options||block.kimiApproval)out.approvals++;if(block.is_mcp_app||block.mcp_server_url||block.integration_name)out.mcp++;if(out.examples.length<8)out.examples.push({name:block.name||block.tool_identifier||'unknown',status:'调用'});}else if(type==='tool_result'||type==='web_search_tool_result'||type==='web_search_result'){out.toolResults++;const id=block.tool_use_id||block.id;if(id)results.set(id,true);if(block.is_error)out.errors++;if(block.structured_content||block.meta)out.structured++;const hasDisplay=block.display_content!==undefined&&block.display_content!==null,hasContent=block.content!==undefined&&block.content!==null;if((hasDisplay&&hasContent&&different(block.display_content,block.content))||(!hasDisplay&&(block.structured_content||block.meta)))out.hiddenResults++;}else if(type==='thinking'){out.thinking++;if(block.hidden||block.thinking_hidden)out.thinkingHidden++;if(block.truncated||block.cut_off)out.thinkingTruncated++;if(block.cut_off)out.thinkingCutoff++;if(block.summaries||block.alternative_display_type)out.thinkingSummary++;if(block.signature)out.thinkingSigned++;if(typeof block.duration_ms==='number'&&Number.isFinite(block.duration_ms)&&block.duration_ms>0)out.thinkingDurationMs+=block.duration_ms;else{const start=Date.parse(block.start_timestamp),stop=Date.parse(block.stop_timestamp);if(start&&stop&&stop>=start)out.thinkingDurationMs+=stop-start;}}}
      }}
    const sevRank={high:3,warn:2,info:1};
    cc.events.sort((a,b)=>(sevRank[b.severity]||0)-(sevRank[a.severity]||0)||String(b.ts||'').localeCompare(String(a.ts||'')));
    if(cc.events.length>40)cc.events.length=40;
    if(cc.sessions>0)out.claudeCode=cc;
    ag.events.sort((a,b)=>(sevRank[b.severity]||0)-(sevRank[a.severity]||0)||String(b.ts||'').localeCompare(String(a.ts||'')));
    if(ag.events.length>40)ag.events.length=40;
    if(ag.sessions>0)out.antigravity=ag;
    gem.events.sort((a,b)=>(sevRank[b.severity]||0)-(sevRank[a.severity]||0)||String(b.ts||'').localeCompare(String(a.ts||'')));
    if(gem.events.length>40)gem.events.length=40;
    if(gem.sessions>0)out.geminiCli=gem;
    kimi.events.sort((a,b)=>(sevRank[b.severity]||0)-(sevRank[a.severity]||0)||String(b.ts||'').localeCompare(String(a.ts||'')));
    if(kimi.events.length>40)kimi.events.length=40;
    if(kimi.sessions>0)out.kimiCli=kimi;
    codex.events.sort((a,b)=>(sevRank[b.severity]||0)-(sevRank[a.severity]||0)||String(b.ts||'').localeCompare(String(a.ts||'')));
    if(codex.events.length>40)codex.events.length=40;
    if(codex.sessions>0)out.codex=codex;
    for(const id of uses.keys())if(results.has(id))out.paired++;else out.unpairedUse++;for(const id of results.keys())if(!uses.has(id))out.unpairedResult++;return out;
  }

function formatToolUseMd(b){
  let out='> ⚙ '+t('工具调用')+': `'+escapeMd(b.name||'unknown')+'`'+(b.message?' — '+escapeMd(b.message):'')+'\n\n';
  if(b.input&&typeof b.input==='object'&&Object.keys(b.input).length){
    let inputJson='';
    try{inputJson=JSON.stringify(b.input,null,2);}catch{inputJson=String(b.input);}
    if(inputJson.length>32768)inputJson=inputJson.slice(0,32768)+'\n... [truncated]';
    out+='<details>\n<summary>'+t('工具输入')+'</summary>\n\n'+formatFence(inputJson,'json')+'\n\n</details>\n\n';
  }
  return out;
}
function formatToolResultMd(b){
  const icon=b.is_error?'❌':'✅';
  const name=b.name?': `'+escapeMd(b.name)+'`':'';
  let out='> '+icon+' '+t('工具结果')+name+(b.is_error?' ('+t('错误')+')':'')+'\n\n';
  const raw=typeof b.content==='string'?b.content:Array.isArray(b.content)?b.content.map(x=>typeof x==='string'?x:(x&&typeof x==='object'&&typeof x.text==='string'?x.text:JSON.stringify(x))).join('\n'):typeof b.text==='string'?b.text:(b.content&&typeof b.content==='object'?JSON.stringify(b.content,null,2):'');
  if(raw){
    const body=raw.length>32768?raw.slice(0,32768)+'\n... [truncated]':raw;
    out+='<details>\n<summary>'+t('工具输出')+'</summary>\n\n'+formatFence(body,'text')+'\n\n</details>\n\n';
  }
  return out;
}

async function markdown(conv,mode,choices,checkpoint){  // Build linear thread (same logic as renderMessages)
  const msgs=conv.chat_messages||[];
  const linear=tree(conv,mode,choices).messages.flatMap(message=>message._warning?[message._warning,message]:[message]); // 与当前浏览模式保持一致
  const msgCount=linear.filter(m=>m&&!m._divider).length;

  let md='# '+escapeMdHeading(conv.name||t('对话'))+'\n\n';
  md+='> '+t('创建时间')+': '+fmtDate(conv.created_at)+' · '+t('更新时间')+': '+fmtDate(conv.updated_at)+' · '+t('消息数')+': '+msgCount+'\n\n';
  if(conv.summary)md+='## '+t('摘要')+'\n\n'+conv.summary+'\n\n---\n\n';
  md+='## '+t('对话内容')+'\n\n';

  let processed=0;for(const msg of linear){if(processed++%128===0)await checkpoint();
    if(!msg||typeof msg!=='object')continue;
    if(msg._divider==='linear'){md+='## ⚠️ '+t('对话分支结构异常，已按时间顺序展示全部消息')+'\n\n';continue;}
    if(msg._divider==='orphan'){md+='## 🧩 '+t('以下消息无法归入对话分支（可能是已删除分支的残留）')+' ('+msg.count+')\n\n';continue;}
    const role='**'+(msg.sender==='human'?t('你'):msg.sender==='assistant'?(conv.sourcePlatform==='gpt'?'ChatGPT':conv.sourcePlatform==='grok'?'Grok':conv.sourcePlatform==='perplexity'?'Perplexity':conv.sourcePlatform==='codex'?'Codex':conv.sourcePlatform==='claude_code'?'Claude Code':conv.sourcePlatform==='antigravity'?'Antigravity':conv.sourcePlatform==='gemini_cli'?'Gemini CLI':conv.sourcePlatform==='kimi_cli'?'Kimi CLI':'Claude'):msg.sender)+'**';
    md+=role+' · '+fmtTime(msg.created_at)+'\n\n';
    // Attachments
    for(const att of[...(msg.attachments||[]),...(msg.files||[])]){
      md+='> 📎 '+t('附件')+': '+escapeMd(att.file_name||att.name||t('文件'))+'\n\n';
    }
    // Content blocks
    const content=msg.content||[];
    let hasContent=false;
    for(const b of content){
      if(!b||typeof b!=='object')continue;
      if(b.type==='text'){
        md+=(b.text||'')+'\n\n';
        if(Array.isArray(b.gptViews)&&b.gptViews.some(v=>v?.truncated))md+='> ⚠️ '+t('组件详情已截断')+'\n\n';
        hasContent=true;
      }
      else if(b.type==='thinking'){md+='<details>\n<summary>💭 '+t('思考过程')+'</summary>\n\n'+(b.thinking||'')+'\n\n</details>\n\n';hasContent=true;}
      else if(b.type==='tool_use'||b.type==='server_tool_use'){md+=formatToolUseMd(b);hasContent=true;}
      else if(b.type==='tool_result'){md+=formatToolResultMd(b);hasContent=true;}
      else if(b.type==='injected_prompt_block'){md+='<details>\n<summary>'+t('注入上下文')+' · '+esc(b.injection_source||'')+'</summary>\n\n'+(b.prompt||'')+'\n\n</details>\n\n';hasContent=true;}
    }
    if(!hasContent&&msg.text)md+=msg.text+'\n\n';
    md+='---\n\n';
  }
  const agMeta=conv.antigravityMeta;
  if(agMeta&&Array.isArray(agMeta.brainArtifacts)&&agMeta.brainArtifacts.length){
    md+='## Brain Artifacts\n\n';
    for(const art of agMeta.brainArtifacts){
      md+='### '+escapeMdHeading(art.name||'artifact')+'\n\n'+formatFence(art.content||'','markdown')+'\n\n';
    }
  }
  if(agMeta&&Array.isArray(agMeta.urlBookmarks)&&agMeta.urlBookmarks.length){
    md+='## URL Bookmarks\n\n';
    for(const u of agMeta.urlBookmarks){
      md+='- '+mdLink(u.title||u.url,u.url)+(u.description?' — '+escapeMd(u.description):'')+'\n';
    }
    md+='\n';
  }
  const kimiMeta=conv.kimiCliMeta;
  if(kimiMeta?.planArtifact?.content){
    md+='## Kimi Plan ('+escapeMdHeading(kimiMeta.planArtifact.name||'plan.md')+')\n\n'+formatFence(kimiMeta.planArtifact.content,'markdown')+'\n\n';
  }

return md;}
function safeLinkUrl(value){
  const raw=String(value||'').trim();
  if(!raw||/[\u0000-\u0020\u007f]/.test(raw))return '';
  try{const url=new URL(raw);return /^(https?:|mailto:|tel:|blob:)$/.test(url.protocol)?url.href:'';}catch{return '';}
}
function safeImageUrl(value){
  const raw=String(value||'');
  return /^blob:/i.test(raw)||/^data:image\/(?:png|jpeg|gif|webp|avif|bmp);base64,[a-z0-9+/=\s]+$/i.test(raw)?raw:'';
}
function importedLink(url,label){
  const href=safeLinkUrl(url);
  return href?'<a href="'+escAttr(href)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'+esc(label)+'</a>':esc(label);
}


function configureMarked(){
  if(markedConfigured||typeof marked==='undefined')return;
  markedConfigured=true;
  marked.setOptions({breaks:true,gfm:true});
  const renderer=new marked.Renderer();
  const ALERT_ICONS={
    note:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M8 7v4M8 5h.01"/></svg>',
    tip:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12.5h4M6.5 14.5h3M5.5 10.2C4.3 9.3 3.8 8 3.8 6.5a4.2 4.2 0 1 1 8.4 0c0 1.5-.5 2.8-1.7 3.7-.4.3-.7.8-.7 1.3H6.2c0-.5-.3-1-.7-1.3z"/></svg>',
    important:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3.5A1.5 1.5 0 0 1 4.5 2h7A1.5 1.5 0 0 1 13 3.5v8A1.5 1.5 0 0 1 11.5 13H6l-3 2V3.5z"/><path d="M8 5.2v3.3M8 10.6h.01"/></svg>',
    warning:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7.1 2.7L1.7 12a1 1 0 0 0 .9 1.5h10.8a1 1 0 0 0 .9-1.5L8.9 2.7a1 1 0 0 0-1.8 0z"/><path d="M8 6.3v3M8 11.4h.01"/></svg>',
    caution:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 2h5l3.5 3.5v5L10.5 14h-5L2 10.5v-5L5.5 2z"/><path d="M8 5.4v3.4M8 11h.01"/></svg>'
  };
  const ALERT_LABELS={note:'Note',tip:'Tip',important:'Important',warning:'Warning',caution:'Caution'};
  renderer.html=function(html){
    const raw=html&&typeof html==='object'?html.text:html;
    return esc(raw==null?'':raw);
  };
  renderer.link=function(token){
    const label=this.parser.parseInline(token.tokens||[]),rawHref=String(token.href||''),href=safeLinkUrl(rawHref);
    if(href)return '<a href="'+escAttr(href)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"'+(token.title?' title="'+escAttr(token.title)+'"':'')+'>'+label+'</a>';
    if(/^file:\/\//i.test(rawHref)){
      const lm=/#(L\d+(?:-L?\d+)?)$/i.exec(rawHref);
      const ico='<svg class="ag-file-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 1.8H4.2A1.4 1.4 0 0 0 2.8 3.2v9.6a1.4 1.4 0 0 0 1.4 1.4h7.6a1.4 1.4 0 0 0 1.4-1.4V5.5z"/><path d="M9.5 1.8v3.7h3.7"/></svg>';
      return '<span class="ag-file-chip" title="'+escAttr(rawHref)+'">'+ico+'<span>'+label+'</span>'+(lm?'<span class="ag-file-chip-line">:'+esc(lm[1])+'</span>':'')+'</span>';
    }
    return label;
  };
  renderer.image=function(token){
    const src=safeImageUrl(token.href),label=token.text||t('图片');
    if(src)return '<img src="'+escAttr(src)+'" alt="'+escAttr(label)+'"'+(token.title?' title="'+escAttr(token.title)+'"':'')+'>';
    return '<span class="img-placeholder">🖼 '+esc(t('外部图片不会自动加载'))+' · '+importedLink(token.href,label)+'</span>';
  };
  renderer.blockquote=function(token){
    const body=typeof token==='string'?token:this.parser.parse(token?.tokens||[]);
    const match=body.match(/^\s*<p>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]*<br\s*\/?>|[ \t]*\n|[ \t]+|(?=<\/p>))([\s\S]*)$/i);
    if(!match)return '<blockquote>'+body+'</blockquote>\n';
    const kind=match[1].toLowerCase();
    const cleaned=('<p>'+match[2]).replace(/^<p>\s*<\/p>\s*/,'');
    return '<div class="md-alert md-alert-'+kind+'"><div class="md-alert-title"><span class="md-alert-icon" aria-hidden="true">'+(ALERT_ICONS[kind]||ALERT_ICONS.note)+'</span><span>'+(ALERT_LABELS[kind]||kind)+'</span></div><div class="md-alert-body">'+cleaned+'</div></div>\n';
  };
  renderer.code=function(code,lang){
    // marked v5+ passes a token object {text,lang,escaped}; older versions pass (code,lang) directly
    let rawCode, l;
    if(code&&typeof code==='object'){
      rawCode=code.text||'';
      l=(code.lang||lang||'').trim();
    } else {
      rawCode=String(code||'');
      l=(lang||'').trim();
    }
    const rawLang=String(l).split(/\s/,1)[0];
    let filePath='';
    const colonIdx=rawLang.indexOf(':');
    if(colonIdx>0&&colonIdx<rawLang.length-1){filePath=rawLang.slice(colonIdx+1);l=rawLang.slice(0,colonIdx);}
    else l=rawLang;
    const safeCode=esc(rawCode);
    if(l==='mermaid')return '<div class="visual" data-vkind="mermaid" data-vcode="'+escAttr(encodeURIComponent(rawCode))+'" data-vtitle="'+escAttr(t('流程图'))+'"><div class="vcap"><span class="vtitle">'+esc(t('流程图'))+'</span><span class="vcap-actions"><button class="vdl" type="button" data-ui-click="mermaid-zoom" data-ui-value="out" title="Zoom Out">−</button><button class="vdl mermaid-zoom-reset" type="button" data-ui-click="mermaid-zoom" data-ui-value="reset" title="Reset">100%</button><button class="vdl" type="button" data-ui-click="mermaid-zoom" data-ui-value="in" title="Zoom In">+</button><button class="vdl" type="button" data-ui-click="mermaid-svg" title="SVG">SVG</button><button class="vdl" type="button" data-ui-click="open-canvas-inline">'+esc(t('画布'))+'</button></span></div><div class="mermaid-viewport"><div class="mermaid">'+safeCode+'</div></div><details class="vsrc"><summary>'+t('查看 Mermaid 源码')+'</summary><pre><code>'+safeCode+'</code></pre></details></div>';
    const id='cb_'+Math.random().toString(36).slice(2);codes.set(id,rawCode);
    const langKey=(l||'plain').toLowerCase();
    let highlighted,effectiveLang=l;
    if((langKey==='diff'||langKey==='patch')&&rawCode.length<=65536){
      highlighted=rawCode.split('\n').map(line=>{
        const cls=line.startsWith('+++')||line.startsWith('---')?'is-meta':line.startsWith('@@')?'is-hunk':line.startsWith('+')?'is-add':line.startsWith('-')?'is-del':'';
        return cls?'<span class="code-diff-line '+cls+'">'+esc(line)+'</span>':esc(line);
      }).join('\n');
    }else if(rawCode.length<=65536&&typeof hljs!=='undefined'&&l&&hljs.getLanguage(l)){
      highlighted=hljs.highlight(rawCode,{language:l}).value;
    }else if(!l&&rawCode.length<=16384&&typeof hljs!=='undefined'&&typeof hljs.highlightAuto==='function'){
      const auto=hljs.highlightAuto(rawCode,['typescript','javascript','python','json','bash','html','css','sql','rust','go']);
      highlighted=auto?.value||safeCode;
      if(auto?.language)effectiveLang=auto.language;
    }else{
      highlighted=safeCode;
    }
    const lineCount=rawCode?rawCode.replace(/\n$/,'').split('\n').length:0;
    return '<div class="code-block" data-code-lines="'+lineCount+'">'
      +'<div class="code-block-header">'
      +'<span class="code-lang-dot" data-lang="'+escAttr(langKey)+'" aria-hidden="true"></span>'
      +'<span class="code-lang">'+esc(l)+'</span>'
      +(filePath?'<span class="code-file-pill" title="'+escAttr(filePath)+'">'+esc(filePath)+'</span>':'')
      +'<div class="code-actions">'
      +(lineCount?'<span class="code-line-count">'+lineCount+'L</span>':'')
      +'<button type="button" class="code-action-btn" data-ui-click="code-wrap" aria-pressed="false" title="'+escAttr(t('自动换行'))+'">Wrap</button>'
      +'<button type="button" class="code-action-btn" data-ui-click="code-lines" aria-pressed="false" title="'+escAttr(t('行号'))+'">#</button>'
      +'<button type="button" class="code-action-btn" data-ui-click="code-canvas" data-ui-value="'+id+'" data-code-lang="'+escAttr(effectiveLang)+'" title="'+escAttr(t('在画布中打开'))+'">Canvas</button>'
      +(lineCount>32?'<button type="button" class="code-action-btn" data-ui-click="code-collapse" aria-expanded="true" title="'+escAttr(t('折叠代码'))+'">'+esc(t('折叠'))+'</button>':'')
      +'<button type="button" class="copy-btn" data-ui-click="copy-code" data-ui-value="'+id+'">'+t('复制')+'</button>'
      +'</div>'
      +'</div>'
      +'<div class="code-body"><div class="code-gutter" aria-hidden="true"></div><pre><code id="'+id+'" class="'+(effectiveLang?'language-'+escAttr(effectiveLang):'')+'">'+highlighted+'</code></pre></div>'
      +'</div>';
  };
  const baseTable=marked.Renderer.prototype.table;
  renderer.table=function(token){
    return '<div class="table-scroll">'+baseTable.call(this,token)+'</div>';
  };
  marked.setOptions({renderer});
}


const trees=new WeakMap();
function tree(conv,mode='longest',choices={}){
  const messages=conv.chat_messages||[];
  if(mode!=='full'&&(conv.sourcePlatform==='gpt'||conv.sourcePlatform==='grok'||conv.sourcePlatform==='gemini_cli')&&conv.defaultPath?.length){const defaults={};const groups=new Map();for(const message of messages){const parent=message.parent_message_uuid||ROOT_ID;if(!groups.has(parent))groups.set(parent,[]);groups.get(parent).push(message);}for(const siblings of groups.values())siblings.sort((a,b)=>(Date.parse(a.created_at)||0)-(Date.parse(b.created_at)||0));const preferred=new Set(conv.defaultPath);for(const [parent,siblings]of groups){const selected=siblings.findIndex(message=>preferred.has(message.uuid));if(selected>=0)defaults[parent]=selected;}choices={...defaults,...choices};}
  let index=trees.get(messages);
  if(!index){
    const byId=new Map(),children=new Map(),roots=[],times=messages.map(m=>Date.parse(m?.created_at||'')||0);
    messages.forEach((m,i)=>{if(m?.uuid&&!byId.has(m.uuid))byId.set(m.uuid,i);});
    messages.forEach((m,i)=>{const parent=byId.get(m?.parent_message_uuid);if(parent===undefined||parent===i)roots.push(i);else{if(!children.has(parent))children.set(parent,[]);children.get(parent).push(i);}});
    const sort=a=>a.sort((a,b)=>times[a]-times[b]||a-b);sort(roots);for(const a of children.values())sort(a);
    const depth=new Map(),color=new Set();
    for(let i=0;i<messages.length;i++){
      const stack=[[i,false]];
      while(stack.length){const [id,done]=stack.pop();if(depth.has(id))continue;if(done){let d=1;for(const child of children.get(id)||[])if(depth.has(child))d=Math.max(d,1+depth.get(child));depth.set(id,d);color.delete(id);continue;}if(color.has(id))continue;color.add(id);stack.push([id,true]);for(const child of children.get(id)||[])if(!color.has(child)&&!depth.has(child))stack.push([child,false]);}
    }
    index={byId,children,roots,times,depth};trees.set(messages,index);
  }
  const {children,roots,times,depth}=index,ids=[],depths=new Map(),navigation={},seen=new Set();let warning=null,orphanStart=-1,orphanCount=0;
  const push=(id,d)=>{seen.add(id);ids.push(id);depths.set(id,d);};
  if(mode==='full'){
    const stack=roots.map(id=>[id,0]).reverse();
    while(stack.length){const [id,d]=stack.pop();if(seen.has(id))continue;push(id,d);for(const child of [...(children.get(id)||[])].reverse())stack.push([child,d+1]);}
    messages.forEach((_,id)=>{if(!seen.has(id))push(id,0);});
  }else{
    const canonical='00000000-0000-4000-8000-000000000000';
    let siblings=roots.filter(id=>(messages[id]?.parent_message_uuid||canonical)===canonical),key=canonical;
    if(!siblings.length){warning='linear';messages.map((_,id)=>id).sort((a,b)=>times[a]-times[b]||a-b).forEach(id=>push(id,0));}
    else{
      while(siblings.length){let selected=choices[key];if(selected===undefined){selected=0;for(let i=1;i<siblings.length;i++){const a=siblings[i],b=siblings[selected],content=m=>!!(m?.text||m?.content?.some(b=>b?.type==='text'&&b.text));if((depth.get(a)||0)>(depth.get(b)||0)||depth.get(a)===depth.get(b)&&content(messages[a])&&!content(messages[b]))selected=i;}}selected=Math.max(0,Math.min(siblings.length-1,selected));const id=siblings[selected];if(seen.has(id))break;push(id,0);if(siblings.length>1)navigation[id]={key,index:selected,count:siblings.length};key=messages[id]?.uuid||String(id);siblings=children.get(id)||[];}
      const reachable=new Set(),stack=[...roots.filter(id=>(messages[id]?.parent_message_uuid||canonical)===canonical)];while(stack.length){const id=stack.pop();if(reachable.has(id))continue;reachable.add(id);for(const child of children.get(id)||[])stack.push(child);}
      const orphans=messages.map((_,id)=>id).filter(id=>!reachable.has(id)).sort((a,b)=>times[a]-times[b]||a-b);
      if(orphans.length>ids.length){warning='linear';ids.length=0;messages.map((_,id)=>id).sort((a,b)=>times[a]-times[b]||a-b).forEach(id=>push(id,0));}else{orphanStart=ids.length;orphanCount=orphans.length;for(const id of orphans)if(!seen.has(id))push(id,0);}
    }
  }
  return {ids,navigation,messages:ids.map((id,i)=>({...messages[id],_warning:i===0&&warning?{_divider:warning}:i===orphanStart&&orphanCount?{_divider:'orphan',count:orphanCount}:null,_sourceIndex:id,_treeDepth:depths.get(id)||0,_branch:navigation[id]||null}))};
}
async function redactAsync(conv,style,strict,checkpoint,preview=false,options={}){
  const state=redactionState(options);let n=0;
  for(const _ of redactionSteps(conv,state,style,strict)){await checkpoint({processed:++n});}
  return {...(!preview?{conv}:{}),stats:state.stats,matches:state.matches,total:state.total,style,strict,ruleVersion:REDACTION_RULE_VERSION,candidateTotal:state.candidateTotal,candidateStats:state.candidateStats,complete:state.complete};
}
function messageText(message){const parts=[message?.text||''];for(const b of list(message?.content)){if(typeof b?.text==='string')parts.push(b.text);if(typeof b?.thinking==='string')parts.push(b.thinking);if(typeof b?.content==='string')parts.push(b.content);if(b?.input?.query)parts.push(b.input.query);}return parts.join('\n');}
function* matches(text,needle){
  text=String(text);needle=String(needle).toLowerCase();if(!needle)return;
  const lower=text.toLowerCase();let starts=null,ends=null;
  // Lowercasing can expand a code point (e.g. dotted capital I). Locations remain source UTF-16 offsets.
  if(lower.length!==text.length){starts=[];ends=[];let offset=0;for(const point of text){const size=point.toLowerCase().length;for(let i=0;i<size;i++){starts.push(offset);ends.push(offset+point.length);}offset+=point.length;}}
  let at=0;while((at=lower.indexOf(needle,at))!==-1){const offset=starts?starts[at]:at,end=ends?ends[at+needle.length-1]:at+needle.length;yield{offset,length:end-offset};at+=needle.length;}
}
function markdownPlain(text){
  const tokens=marked.lexer(String(text||''));
  const plain=tokens=>tokens.map(token=>token.type==='code'?token.text:token.tokens?plain(token.tokens):token.items?token.items.map(item=>plain(item.tokens||[])).join('\n'):token.type==='table'?[...token.header,...token.rows.flat()].map(cell=>plain(cell.tokens||[])).join(' '):token.text||'').join('');
  return plain(tokens);
}
function searchFields(message){const fields=[];if(!message.content?.length&&message.text)fields.push({key:'text',text:markdownPlain(message.text)});for(let i=0;i<(message.content||[]).length;i++){const b=message.content[i];if(b?.type==='text')fields.push({key:'content.'+i+'.text',text:markdownPlain(b.text||'')});else if(b?.type==='thinking')fields.push({key:'content.'+i+'.thinking',text:String(b.thinking||'')});}return fields;}
function readArtifact(b){
  if(!b||typeof b!=='object')return null;
  const inp=(b.type==='tool_use'||b.type==='server_tool_use')?(b.input||{}):b;
  const mime=(inp.type||inp.mimeType||inp.media_type||'')+'';
  let code=inp.widget_code!=null?inp.widget_code
    :inp.content!=null?inp.content
    :inp.source!=null?inp.source
    :inp.code!=null?inp.code
    :inp.svg!=null?inp.svg
    :inp.html!=null?inp.html:'';
  if(typeof code!=='string')code=(code&&code.text)?code.text:'';
  const title=inp.title||inp.name||'';
  if(!code){
    const rc=b.content;
    if(Array.isArray(rc)){for(const x of rc){if(x&&typeof x.text==='string'&&x.text){code=x.text;break;}}}
    else if(typeof rc==='string')code=rc;
  }
  if(!code)return null;
  const t=code.trim();
  if(/svg\+xml/i.test(mime)||/^<svg[\s>]/i.test(t))return{kind:'svg',code,title};
  if(/mermaid/i.test(mime)||/^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|mindmap|timeline)\b/.test(t))return{kind:'mermaid',code,title};
  if(/html/i.test(mime)||/^<!doctype html|^<html[\s>]/i.test(t)||/<(?:style|div|section|main|canvas|script|table|article)[\s>]/i.test(t))return{kind:'html',code,title};
  return null;
}

function extractHeredocFiles(cmd){
  const out=[];
  const re=/cat\s+>{1,2}\s*([^\s<]+)\s*<<\s*['"]?([A-Za-z0-9_]+)['"]?\s*\n([\s\S]*?)\n\2\b/g;
  let m;
  while((m=re.exec(cmd))){
    const path=m[1].replace(/['"]/g,''),body=m[3];
    if(path&&body&&body.length>1)out.push({path,name:path.split('/').pop(),content:body});
  }
  return out;
}

// ── 生成文件存储（blob URL，可下载/打开）──
const FILESTORE={};let _fid=0;

function prepare(message,offsets={},full=false){
  const copy=structuredClone(message),msg=copy,content=copy.content||[];
  // Modern exports duplicate body text at the top level; only content blocks are rendered.
  if(content.length)delete copy.text;
  const visuals=[],files=[],searchQueries=[],searchResults=[];
  for(const b of content){
    if(!b||typeof b!=='object')continue;
    const ty=b.type,nm=(b.name||'')+'';
    if((ty==='tool_use'||ty==='server_tool_use')&&/show_widget|visualize|imagine|artifact/i.test(nm)){
      const art=readArtifact(b);
      if(art){visuals.push(art);b._consumed=true;}
      continue;
    }
    if(ty==='tool_use'||ty==='server_tool_use'){
      if(/web_search|web_fetch/i.test(nm)){
        const q=(b.input||{}).query||(b.input||{}).url||'';
        if(q)searchQueries.push(q+'');
        b._consumed=true;continue;
      }
      const inp=b.input||{};
      const fcontent=inp.file_text!=null?inp.file_text
        :(typeof inp.content==='string'&&/^(create|write)/i.test(nm)?inp.content:null);
      const path=inp.path||inp.file_path||inp.filename||inp.output_path||'';
      if(/create_file|write_file|create/i.test(nm)&&fcontent!=null&&path){
        files.push({path,name:path.split('/').pop(),content:fcontent});
        b._consumed=true; // 文件卡片已完整承载（含全部内容），不再渲染原始工具块
      }else if(/bash/i.test(nm)&&typeof inp.command==='string'){
        extractHeredocFiles(inp.command).forEach(f=>files.push(f));
        // bash 命令本身是上下文，保留原始工具块
      }else if(/present_files|present_fs_item/i.test(nm)){
        const fps=inp.filepaths||inp.paths||inp.files||(path?[path]:[]);
        (Array.isArray(fps)?fps:[fps]).forEach(p=>{
          if(p&&!files.some(f=>f.path===p))files.push({path:p+'',name:(p+'').split('/').pop(),content:null});
        });
        b._consumed=true; // 路径列表已由文件卡片展示
      }
      continue;
    }
    if(ty==='tool_result'||ty==='web_search_tool_result'||ty==='web_search_result'){
      if(/web_search|web_fetch/i.test(nm)||ty!=='tool_result'){
        const items=Array.isArray(b.content)?b.content:(b.content?[b.content]:[]);
        for(const r of items){
          const x=r&&(r.url||r.title)?r:(r&&r.content);
          if(x&&(x.url||x.title))searchResults.push({title:x.title||x.url,url:x.url||''});
        }
        b._consumed=true; // 查询与来源已由搜索面板承载，不再渲染原始工具结果块（避免重复展示）
      }
    }
  }

copy._prepared={visuals,files,searchQueries,searchResults};
  const partial=(text,key,markdown=true)=>{
    const tokens=markdown?marked.lexer(String(text)).filter(token=>token.type!=='space'):[],singleCode=tokens.length===1&&tokens[0].type==='code'?tokens[0]:null;
    const plain=markdown?markdownPlain(text):String(text),offset=Math.max(0,Math.min(offsets[key]||0,Math.max(0,plain.length-1))),slice=plain.slice(offset,offset+32768);
    const id='cb_'+Math.random().toString(36).slice(2),language=String(singleCode?.lang||'').split(/\s/,1)[0];codes.set(id,singleCode?singleCode.text:plain);
    return {text:slice,html:'<pre class="reader-partial"><code id="'+id+'"'+(language?' data-large-code="'+id+'" data-language="'+escAttr(language)+'"':'')+'>'+esc(slice)+'</code></pre>',key,start:offset,end:offset+slice.length,total:plain.length};
  };
function parseMarkdownSafe(text){
  const raw=String(text||'');
  if(!raw)return '';
  if(typeof marked==='undefined')return esc(raw).replace(/\n/g,'<br>');
  const mathTokens=[];
  const nonce=Math.random().toString(36).slice(2,7);
  const stash=(m,isBlock)=>{
    const key='\uE000M'+nonce+'_'+(mathTokens.length)+'\uE001';
    mathTokens.push(m);
    return isBlock?'\n\n'+key+'\n\n':key;
  };
  const src=raw.replace(/(^|\n)(`{3,}|~{3,})[\s\S]*?\n\2[ \t]*(?=\n|$)|`[^`\n]+`|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([^\n]+?)\\\)|(?<!\\)\$(?!\s)([^\n$]{1,120}?)(?<!\s)\$(?!\d)/g,(m,p1,p2,b1,b2,i1,i2)=>{
    if(p2!==undefined||m.startsWith('`'))return m;
    if(b1!=null||b2!=null)return stash(m,true);
    const expr=i1??i2??'';
    if(i2!=null){
      const s=expr.trim();
      if(!s||/^[\d,.\s]+$/.test(s))return m;
      if(!(/[\\=^_{}+*/<>|]/.test(s)||(/^[A-Za-z](?:[A-Za-z0-9_'\-(),\s]{0,24})$/.test(s)&&!/^[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(s))))return m;
    }
    return stash(m,false);
  });
  let html=marked.parse(src);
  if(mathTokens.length){
    const re=new RegExp('\uE000M'+nonce+'_(\\d+)\uE001','g');
    html=html.replace(re,(_,idx)=>esc(mathTokens[Number(idx)]||''));
  }
  return html;
}
  if(copy.text){if(!full&&copy.text.length>65536){copy._partial=partial(copy.text,'text');copy.text=copy._partial.text;copy._html=copy._partial.html;}else copy._html=parseMarkdownSafe(copy.text);}
  for(let i=0;i<(copy.content||[]).length;i++){
    const block=copy.content[i];if(!block||typeof block!=='object')continue;const key='content.'+i+'.'+(block.type==='thinking'?'thinking':'text');block._field=key;
    if(block.gptProgram){const stack=[...block.gptProgram.nodes];while(stack.length){const node=stack.pop();if(node.kind==='markdown'){node._html=parseMarkdownSafe(node.text);node._inlineHtml=marked.parseInline(String(node.text||''));}if(node.children)stack.push(...node.children);}}
    if(block.type==='text'){if(!full&&String(block.text||'').length>65536){block._partial=partial(block.text,key);block.text=block._partial.text;block._html=block._partial.html;}else block._html=parseMarkdownSafe(block.text);}
    else if(block.type==='thinking'){if(!full&&String(block.thinking||'').length>65536){block._partial=partial(block.thinking,key,false);block.thinking=block._partial.text;}else if(block.thinking)block._thinkingHtml=parseMarkdownSafe(block.thinking);}
  }
  return copy;
}

const WINDOWS_RESERVED_FILENAME_RE=/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
function sanitizeFilename(name,fallback='file',maxLen=80){
  let raw=String(name??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/[\\/:*?"<>|]/g,'_').replace(/\s+/g,' ').trim();
  raw=raw.replace(/[. ]+$/g,'').replace(/^[. ]+/g,'');
  if(maxLen>0&&raw.length>maxLen)raw=raw.slice(0,maxLen).replace(/[. ]+$/g,'').trim();
  if(!raw||/^_+$/.test(raw))raw=String(fallback||'file');
  const firstDot=raw.indexOf('.');
  const stem=firstDot>0?raw.slice(0,firstDot):raw;
  if(WINDOWS_RESERVED_FILENAME_RE.test(stem))raw='_'+raw;
  return raw;
}

return {get language(){return currentLang;},sanitizeFilename,dictionarySignature,redactionOptions,redactionRuleVersion:REDACTION_RULE_VERSION,dictionaryPacks:()=>dictCore?dictCore.listPacks():[],parseImportedDictionary:input=>dictCore?dictCore.parseImportedDictionary(input):[],renderMarkdown:text=>parseMarkdownSafe(text),code:id=>codes.get(id)||'',clearCodes:()=>codes.clear(),parseDesignExports,configure(context={}){currentLang=context.lang||'zh';labels=context.labels||{};if(typeof marked!=='undefined')configureMarked();},tree,redactConversation,redactAsync,quality,behavior,markdown,prepare,searchFields,matches,safeParseRecord,formatToolUseMd,formatToolResultMd,escapeMdHeading,formatFence,mdLink,escapeMd,esc,escAttr,t,fmtTime,messageText};
}
