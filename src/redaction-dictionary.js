// Repo-maintained secret-word dictionary and O(n) Aho-Corasick multi-pattern matcher.
function redactionDictionaryCore(){
  const MAX_IMPORTED_TERMS=25000,MAX_TERM_LENGTH=256,MAX_IMPORTED_BYTES=2*1024*1024;
  const PLACEHOLDER_VALUES=new Set(['changeme','change-me','change_me','your-api-key','your_api_key','your-token','your_token','your-secret','your_secret','your-password','your_password','your-key','your_key','replace-me','replace_me','placeholder','example','example-key','example_key','dummy','test-key','test_key','sample','redacted','none','null','undefined','true','false','xxx','xxxx','xxxxx','xxxxxx','<token>','<secret>','<password>','<api-key>','<your-key>','${token}','${secret}','${api_key}']);

  function hashToken(value){
    const s=String(value??'');
    let h1=0x811c9dc5,h2=0x9e3779b9;
    for(let i=0;i<s.length;i++){
      const c=s.charCodeAt(i);
      h1=Math.imul(h1^c,0x01000193)>>>0;
      h2=Math.imul(h2^(c+(i&255)),0x85ebca6b)>>>0;
    }
    return 'h_'+h1.toString(16).padStart(8,'0')+h2.toString(16).padStart(8,'0');
  }

  const kv=(terms,pack,label,reason)=>terms.map(term=>({term,pack,label,reason,mode:'key_value',caseSensitive:false,wholeWord:true}));
  const host=(terms,pack,label,reason)=>terms.map(term=>({term,pack,label,reason,mode:'hostname',caseSensitive:false,wholeWord:false}));

  const BUILTIN_DICTIONARY_PACKS=[
    {
      id:'ai_cloud',
      name:'AI / 云厂商密钥与凭据词',
      enName:'AI & Cloud Credentials',
      description:'覆盖国内外大模型、向量库、云厂商、CDN、Git/包仓库、支付、消息与监控服务的环境变量与凭据键名。',
      enDescription:'Environment and config keys for global/domestic AI, vector DBs, cloud/CDN, registries, payments, webhooks, and observability.',
      defaultEnabled:true,
      entries:[
        ...kv([
          // Global AI, LLM, Audio/Video & Vector DBs
          'OPENAI_API_KEY','OPENAI_ADMIN_KEY','OPENAI_ORG_ID','OPENAI_PROJECT_ID','OPENAI_SECRET_KEY','AZURE_OPENAI_API_KEY','AZURE_OPENAI_KEY',
          'ANTHROPIC_API_KEY','CLAUDE_API_KEY','GEMINI_API_KEY','GOOGLE_API_KEY','GOOGLE_AI_API_KEY','VERTEX_API_KEY','PALM_API_KEY',
          'HUGGINGFACE_TOKEN','HUGGING_FACE_HUB_TOKEN','HF_TOKEN','HF_API_KEY','REPLICATE_API_TOKEN','GROQ_API_KEY',
          'DEEPSEEK_API_KEY','OPENROUTER_API_KEY','COHERE_API_KEY','MISTRAL_API_KEY','PERPLEXITY_API_KEY','PPLX_API_KEY',
          'XAI_API_KEY','GROK_API_KEY','TOGETHER_API_KEY','FIREWORKS_API_KEY','NVIDIA_API_KEY','NVAPI_KEY','CEREBRAS_API_KEY',
          'ANYSCALE_API_KEY','BASETEN_API_KEY','MODAL_TOKEN_ID','MODAL_TOKEN_SECRET','RUNPOD_API_KEY','LAMBDA_API_KEY',
          'STABILITY_API_KEY','ELEVENLABS_API_KEY','RUNWAY_API_KEY','SUNO_API_KEY','LUMA_API_KEY','KLING_API_KEY','VIDU_API_KEY',
          'ASSEMBLYAI_API_KEY','DEEPGRAM_API_KEY','VOYAGE_API_KEY','JINA_API_KEY','UNSTRUCTURED_API_KEY','LLAMA_CLOUD_API_KEY',
          'PINECONE_API_KEY','QDRANT_API_KEY','WEAVIATE_API_KEY','ZILLIZ_API_KEY','MILVUS_TOKEN','CHROMA_API_KEY',
          'LANGSMITH_API_KEY','LANGCHAIN_API_KEY','LANGFUSE_SECRET_KEY','LANGFUSE_PUBLIC_KEY','HELICONE_API_KEY','WANDB_API_KEY',
          'COMET_API_KEY','MLFLOW_TRACKING_PASSWORD','ARIZE_API_KEY','BRAINTRUST_API_KEY','CONFIDENT_API_KEY',
          // Domestic AI & LLM
          'DASHSCOPE_API_KEY','QWEN_API_KEY','QIANFAN_AK','QIANFAN_SK','QIANFAN_ACCESS_KEY','QIANFAN_SECRET_KEY','ERNIE_API_KEY',
          'ZHIPU_API_KEY','GLM_API_KEY','MOONSHOT_API_KEY','KIMI_API_KEY','MINIMAX_API_KEY','MINIMAX_GROUP_ID',
          'BAICHUAN_API_KEY','STEPFUN_API_KEY','YI_API_KEY','ARK_API_KEY','DOUBAO_API_KEY','HUNYUAN_SECRET_ID','HUNYUAN_SECRET_KEY',
          'SPARK_APP_ID','SPARK_API_KEY','SPARK_API_SECRET','SENSETIME_API_KEY','SILICONFLOW_API_KEY','MODEL_SCOPE_TOKEN',
          // AWS / GCP / Azure / Cloudflare / Fastly / OCI / Domestic Cloud
          'AWS_ACCESS_KEY_ID','AWS_SECRET_ACCESS_KEY','AWS_SESSION_TOKEN','AWS_SECRET_KEY','AWS_KMS_KEY_ID','AWS_COGNITO_CLIENT_SECRET',
          'AWS_BEDROCK_API_KEY','S3_ACCESS_KEY','S3_SECRET_KEY','SES_SMTP_PASSWORD','RDS_PASSWORD',
          'GCP_SERVICE_ACCOUNT','GOOGLE_APPLICATION_CREDENTIALS','GCP_PRIVATE_KEY','GCP_API_KEY','FIREBASE_PRIVATE_KEY','FIREBASE_ADMIN_SDK_KEY','FIREBASE_API_KEY','FCM_SERVER_KEY',
          'AZURE_CLIENT_SECRET','AZURE_TENANT_ID','AZURE_CLIENT_ID','AZURE_SUBSCRIPTION_ID','AZURE_STORAGE_KEY','AZURE_SAS_TOKEN','AZURE_STORAGE_CONNECTION_STRING','AZURE_COSMOS_KEY','AZURE_SERVICEBUS_CONNECTION_STRING','AZURE_AI_KEY',
          'CLOUDFLARE_API_TOKEN','CLOUDFLARE_API_KEY','CF_API_TOKEN','CF_GLOBAL_API_KEY','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','FASTLY_API_TOKEN','AKAMAI_CLIENT_SECRET','BUNNY_API_KEY',
          'OCI_PRIVATE_KEY','IBM_CLOUD_API_KEY','SCALEWAY_SECRET_KEY','HETZNER_API_TOKEN','OVH_APPLICATION_SECRET','OVH_CONSUMER_KEY',
          'ALIBABA_CLOUD_ACCESS_KEY_ID','ALIBABA_CLOUD_ACCESS_KEY_SECRET','ALIYUN_ACCESS_KEY_ID','ALIYUN_ACCESS_KEY_SECRET','OSS_ACCESS_KEY_ID','OSS_ACCESS_KEY_SECRET',
          'TENCENT_SECRET_ID','TENCENT_SECRET_KEY','QCLOUD_SECRET_ID','QCLOUD_SECRET_KEY','COS_SECRET_ID','COS_SECRET_KEY',
          'HUAWEICLOUD_SDK_AK','HUAWEICLOUD_SDK_SK','OBS_ACCESS_KEY','OBS_SECRET_KEY','KSYUN_ACCESS_KEY','KSYUN_SECRET_KEY',
          'QINIU_ACCESS_KEY','QINIU_SECRET_KEY','UPYUN_OPERATOR','UPYUN_PASSWORD','BAIDU_BCE_ACCESS_KEY','BAIDU_BCE_SECRET_KEY',
          'VOLC_ACCESSKEY','VOLC_SECRETKEY','JDCLOUD_ACCESS_KEY','JDCLOUD_SECRET_KEY','UCLOUD_PUBLIC_KEY','UCLOUD_PRIVATE_KEY',
          // PaaS / Hosting / Git / Package Registries
          'VERCEL_TOKEN','VERCEL_OIDC_TOKEN','NETLIFY_AUTH_TOKEN','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_ANON_KEY','SUPABASE_KEY',
          'NEON_DATABASE_URL','PLANETSCALE_TOKEN','UPSTASH_REDIS_REST_TOKEN','DO_API_TOKEN','DIGITALOCEAN_TOKEN','LINODE_TOKEN','VULTR_API_KEY',
          'FLY_API_TOKEN','RENDER_API_KEY','RAILWAY_TOKEN','HEROKU_API_KEY','CONVEX_DEPLOY_KEY','TURSO_AUTH_TOKEN',
          'GITHUB_TOKEN','GH_TOKEN','GITHUB_PAT','GITHUB_CLIENT_SECRET','GITHUB_WEBHOOK_SECRET','GITLAB_TOKEN','GL_TOKEN','GITLAB_PRIVATE_TOKEN',
          'BITBUCKET_APP_PASSWORD','GITEE_TOKEN','GITEA_TOKEN','CODEBERG_TOKEN','NPM_TOKEN','PYPI_TOKEN','TWINE_PASSWORD',
          'DOCKER_PASSWORD','DOCKER_TOKEN','DOCKER_HUB_TOKEN','GHCR_TOKEN','CR_PAT','NUGET_API_KEY','RUBYGEMS_API_KEY',
          'CARGO_REGISTRY_TOKEN','MAVEN_PASSWORD','GRADLE_PUBLISH_SECRET','COMPOSER_AUTH','HEX_API_KEY','PUB_CREDENTIALS',
          // Messaging / Email / Payments / Auth / Observability / Search / Maps
          'SLACK_BOT_TOKEN','SLACK_SIGNING_SECRET','SLACK_WEBHOOK_URL','DISCORD_BOT_TOKEN','DISCORD_TOKEN','DISCORD_WEBHOOK_URL',
          'TELEGRAM_BOT_TOKEN','TG_BOT_TOKEN','WHATSAPP_ACCESS_TOKEN','LINE_CHANNEL_ACCESS_TOKEN','LINE_CHANNEL_SECRET',
          'FEISHU_WEBHOOK_SECRET','FEISHU_APP_SECRET','LARK_APP_SECRET','DINGTALK_SECRET','DINGTALK_ACCESS_TOKEN','WECOM_CORP_SECRET','WECOM_WEBHOOK_KEY',
          'TWILIO_AUTH_TOKEN','TWILIO_ACCOUNT_SID','VONAGE_API_SECRET','PLIVO_AUTH_TOKEN',
          'SENDGRID_API_KEY','MAILGUN_API_KEY','RESEND_API_KEY','POSTMARK_SERVER_TOKEN','MAILJET_API_SECRET','BREVO_API_KEY','SPARKPOST_API_KEY',
          'STRIPE_SECRET_KEY','STRIPE_API_KEY','STRIPE_WEBHOOK_SECRET','PAYPAL_CLIENT_SECRET','BRAINTREE_PRIVATE_KEY','SQUARE_ACCESS_TOKEN',
          'ADYEN_API_KEY','RAZORPAY_KEY_SECRET','CHECKOUT_SECRET_KEY','PLAID_SECRET','WISE_API_TOKEN',
          'WECHAT_PAY_API_KEY','WECHAT_PAY_API_V3_KEY','WECHAT_MCH_KEY','WECHAT_PRIVATE_KEY','ALIPAY_PRIVATE_KEY','ALIPAY_APP_PRIVATE_KEY','UNIONPAY_PRIVATE_KEY',
          'AUTH0_CLIENT_SECRET','CLERK_SECRET_KEY','OKTA_API_TOKEN','KEYCLOAK_CLIENT_SECRET','NEXTAUTH_SECRET','WORKOS_API_KEY','STYTCH_SECRET',
          'DATADOG_API_KEY','DD_API_KEY','SENTRY_AUTH_TOKEN','SENTRY_DSN','NEW_RELIC_LICENSE_KEY','GRAFANA_API_KEY','PAGERDUTY_API_KEY',
          'HONEYCOMB_API_KEY','DYNATRACE_API_TOKEN','SPLUNK_HEC_TOKEN','ROLLBAR_ACCESS_TOKEN','BUGSNAG_API_KEY',
          'MIXPANEL_TOKEN','AMPLITUDE_API_KEY','POSTHOG_API_KEY','SEGMENT_WRITE_KEY','INTERCOM_ACCESS_TOKEN','ZENDESK_API_TOKEN',
          'HUBSPOT_API_KEY','SALESFORCE_CLIENT_SECRET','SHOPIFY_ACCESS_TOKEN','ALGOLIA_ADMIN_KEY','MEILISEARCH_MASTER_KEY','TYPESENSE_API_KEY',
          'MAPBOX_ACCESS_TOKEN','GOOGLE_MAPS_API_KEY','AMAP_KEY','BAIDU_MAP_AK','TENCENT_MAP_KEY'
        ],'ai_cloud','API 密钥','内置 AI / 云厂商凭据词典命中')
      ]
    },
    {
      id:'dev_infra',
      name:'研发与内网资产词',
      enName:'Dev & Internal Infra',
      description:'覆盖各类数据库/缓存/队列连接串、加密私钥、CI/CD 与代理密钥键名，以及 .internal/.corp/.local 等内网域名后缀。',
      enDescription:'Database/cache/queue URIs, crypto/signing keys, CI/CD & proxy credentials, and internal domain suffixes.',
      defaultEnabled:true,
      entries:[
        ...kv([
          // Databases, Caches, Queues & Analytics
          'DATABASE_URL','DB_URL','DB_URI','DB_PASSWORD','DB_PASS','DB_USER','DB_USERNAME',
          'POSTGRES_URL','POSTGRES_URI','POSTGRES_PASSWORD','PGPASSWORD','PGUSER',
          'MYSQL_URL','MYSQL_PASSWORD','MYSQL_ROOT_PASSWORD','MARIADB_PASSWORD','MARIADB_ROOT_PASSWORD',
          'MSSQL_SA_PASSWORD','ORACLE_PASSWORD','TIDB_PASSWORD','OCEANBASE_PASSWORD','POLARDB_PASSWORD','GAUSSDB_PASSWORD','DM_PASSWORD','KINGBASE_PASSWORD',
          'MONGO_URI','MONGODB_URI','MONGO_PASSWORD','COUCHDB_PASSWORD','COUCHBASE_PASSWORD','CASSANDRA_PASSWORD','SCYLLA_PASSWORD','NEO4J_PASSWORD',
          'REDIS_URL','REDIS_URI','REDIS_PASSWORD','REDIS_AUTH','VALKEY_PASSWORD','DRAGONFLY_PASSWORD','MEMCACHED_PASSWORD',
          'AMQP_URL','RABBITMQ_URL','RABBITMQ_PASSWORD','ROCKETMQ_SECRET_KEY','PULSAR_TOKEN','KAFKA_PASSWORD','KAFKA_SASL_PASSWORD','NATS_TOKEN','EMQX_PASSWORD',
          'CLICKHOUSE_PASSWORD','DORIS_PASSWORD','STARROCKS_PASSWORD','SNOWFLAKE_PASSWORD','SNOWFLAKE_PRIVATE_KEY','DATABRICKS_TOKEN','REDSHIFT_PASSWORD',
          'INFLUXDB_TOKEN','INFLUXDB_PASSWORD','ELASTICSEARCH_PASSWORD','ELASTIC_PASSWORD','OPENSEARCH_PASSWORD','SOLR_PASSWORD',
          'SQLITE_ENCRYPTION_KEY','MINIO_ROOT_PASSWORD','MINIO_SECRET_KEY','MINIO_ACCESS_KEY','CEPH_KEY','ETCD_PASSWORD','ZOOKEEPER_PASSWORD',
          // Crypto, Signing, Auth & Certificates
          'JWT_SECRET','JWT_PRIVATE_KEY','JWT_SIGNING_KEY','JWK_PRIVATE_KEY','SESSION_SECRET','COOKIE_SECRET','CSRF_SECRET','HMAC_SECRET',
          'ENCRYPTION_KEY','DECRYPTION_KEY','AES_KEY','CHACHA_KEY','RSA_PRIVATE_KEY','ECDSA_PRIVATE_KEY','ED25519_PRIVATE_KEY',
          'MASTER_KEY','APP_KEY','SECRET_KEY','SECRET_KEY_BASE','SIGNING_KEY','SIGNING_SECRET','WEBHOOK_SECRET',
          'OAUTH_CLIENT_SECRET','OIDC_CLIENT_SECRET','SAML_CERT_KEY','SAML_PRIVATE_KEY',
          'SSH_PRIVATE_KEY','SSH_PASSPHRASE','GPG_PRIVATE_KEY','PGP_PRIVATE_KEY','TLS_PRIVATE_KEY','SSL_PRIVATE_KEY',
          'CERT_PASSWORD','KEYSTORE_PASSWORD','TRUSTSTORE_PASSWORD','P12_PASSWORD','PFX_PASSWORD','PEM_PASSPHRASE',
          // K8s, Containers, IaC & CI/CD
          'KUBECONFIG','KUBE_TOKEN','KUBERNETES_TOKEN','RANCHER_TOKEN','OPENSHIFT_TOKEN','HELM_REPO_PASSWORD','DOCKER_AUTH_CONFIG','NPMRC_TOKEN',
          'TERRAFORM_TOKEN','TF_TOKEN','TF_VAR_SECRET','PULUMI_ACCESS_TOKEN','ANSIBLE_VAULT_PASSWORD','PACKER_TOKEN',
          'VAULT_TOKEN','VAULT_ROLE_ID','VAULT_SECRET_ID','BOUNDARY_TOKEN','CONSUL_HTTP_TOKEN','NOMAD_TOKEN',
          'JENKINS_API_TOKEN','JENKINS_PASSWORD','CIRCLECI_TOKEN','TRAVIS_TOKEN','BUILDKITE_AGENT_TOKEN','DRONE_TOKEN','ARGO_CD_TOKEN','ARGOCD_AUTH_TOKEN',
          'HARBOR_PASSWORD','SONAR_TOKEN','SNYK_TOKEN','ARTIFACTORY_API_KEY','NEXUS_PASSWORD',
          // Proxies, VPNs, Mail, Directory & Hardware BMC
          'BASIC_AUTH_PASSWORD','PROXY_PASSWORD','HTTP_PROXY_PASSWORD','SOCKS_PASSWORD','SOCKS5_PASSWORD',
          'SMTP_PASSWORD','IMAP_PASSWORD','POP3_PASSWORD','LDAP_BIND_PASSWORD','AD_BIND_PASSWORD','KERBEROS_KEYTAB','RADIUS_SECRET',
          'ADMIN_PASSWORD','ROOT_PASSWORD','SUDO_PASSWORD','WIFI_PASSWORD','VPN_PASSWORD','IPMI_PASSWORD','IDRAC_PASSWORD','ILO_PASSWORD','BMC_PASSWORD',
          'WIREGUARD_PRIVATE_KEY','OPENVPN_PASSWORD','TAILSCALE_AUTHKEY','ZEROTIER_API_TOKEN','NGROK_AUTHTOKEN','FRP_TOKEN','CLOUDFLARED_TOKEN'
        ],'dev_infra','凭据或令牌','内置研发凭据键名命中'),
        ...host([
          '.internal','.corp','.intra','.lan','.local','.home.arpa','.intranet','.private',
          '.dev.local','.staging.local','.prod.local','.test.local','.corp.local','.lan.local','.localdomain',
          '.dev.internal','.staging.internal','.uat.internal','.qa.internal','.pre.internal','.prod.internal','.test.internal','.corp.internal',
          '.k8s.local','.cluster.local','.svc.cluster.local','.pod.cluster.local',
          '.internal.net','.corp.net','.office.net','.vpn.internal','.db.internal','.cache.internal','.redis.internal',
          '.mq.internal','.kafka.internal','.git.internal','.ci.internal','.registry.internal','.nexus.internal','.artifactory.internal','.harbor.internal',
          '.consul','.service.consul','.nomad','.vault','.etcd'
        ],'dev_infra','内网域名','内置内网域名后缀词典命中')
      ]
    },
    {
      id:'pii_personal',
      name:'个人隐私与身份字段词',
      enName:'Personal Identity & PII Fields',
      description:'仅覆盖客观的个人证件、金融账户、住址与医疗编号等隐私字段名，不包含任何立场或内容审查词汇。',
      enDescription:'Objective personal ID, financial account, address, and medical record field triggers only.',
      defaultEnabled:false,
      entries:[
        ...kv([
          // 中文证件与身份
          '身份证号','身份证号码','居民身份证','临时身份证','军官证号','士兵证号','护照号','护照号码','港澳通行证',
          '港澳居民来往内地通行证','台湾居民来往大陆通行证','台胞证','居住证号','户口簿号','驾驶证号','行驶证号',
          '船员证号','执业证号','资格证号','社保卡号','社会保障号','医保卡号','医保编号','公积金账号','个人公积金号',
          '出生证明编号','学籍号','学号','员工编号','工号','考勤号',
          // 中文金融与税务
          '银行卡号','储蓄卡号','借记卡号','信用卡号','开户行','开户银行','银行账号','对公账号','联行号','支行行号',
          '支付密码','取款密码','交易密码','安全码','支付宝账号','微信钱包','统一社会信用代码','纳税人识别号','税号',
          '营业执照号','发票代码','发票号码','保单号','理赔号','证券账号','资金账号','基金账号',
          // 中文联系、地址与设备
          '真实姓名','联系人姓名','紧急联系人','紧急联系电话','监护人姓名','监护人电话','配偶姓名','配偶电话',
          '家庭住址','户籍地址','现居地址','居住地址','常住地址','通讯地址','邮寄地址','收货地址','办公地址',
          '个人电话','手机号码','备用手机','固定电话','座机号','联系电话','传真号','电子邮箱','个人邮箱','备用邮箱',
          '微信号','微信ID','QQ号','钉钉号','飞书号','车牌号','车架号','VIN码','发动机号','设备IMEI','MAC地址','序列号',
          // 中文医疗客观字段
          '病历号','门诊号','住院号','就诊卡号','诊疗卡号','检查单号','检验单号','处方号','体检编号','健康档案号',
          // English PII Fields
          'passport_number','passport_no','national_id','id_card','id_number','citizen_id','resident_id',
          'tax_id','tin_number','ein_number','vat_number','ssn','social_security_number','sin_number','nino',
          'bank_account','account_number','iban','swift_code','bic_code','routing_number','sort_code','bsb_number','ifsc_code',
          'credit_card','debit_card','card_number','cvv','cvc','card_expiry','pin_code',
          'driver_license','drivers_license','license_number','vehicle_vin','license_plate',
          'medical_record_number','mrn','patient_id','health_insurance_id','policy_number','claim_number',
          'emergency_contact','emergency_phone','home_address','residential_address','mailing_address','billing_address','shipping_address',
          'postal_code','zip_code','date_of_birth','dob','birth_date','place_of_birth','mother_maiden_name',
          'full_name','legal_name','phone_number','mobile_number','personal_email','imei','imsi','iccid','mac_address','serial_number'
        ],'pii_personal','个人隐私字段','内置个人隐私字段词典命中')
      ]
    }
  ];

  function createAhoCorasickMatcher(entries){
    const list=(entries||[]).filter(e=>e&&typeof e.term==='string'&&e.term.length>0);
    const EMPTY=[];
    if(!list.length)return{search:()=>EMPTY};
    let minLen=Infinity,onlyKvOrHost=true,hasKv=false,hasHost=false;
    const nodes=[{next:Object.create(null),fail:0,out:null}];
    for(const entry of list){
      if(entry.term.length<minLen)minLen=entry.term.length;
      if(entry.mode==='key_value')hasKv=true;
      else if(entry.mode==='hostname')hasHost=true;
      else onlyKvOrHost=false;
      const lower=entry.term.toLowerCase();
      let state=0;
      for(let i=0;i<lower.length;i++){
        const ch=lower[i];
        if(nodes[state].next[ch]===undefined){
          nodes[state].next[ch]=nodes.length;
          nodes.push({next:Object.create(null),fail:0,out:null});
        }
        state=nodes[state].next[ch];
      }
      if(!nodes[state].out)nodes[state].out=[];
      nodes[state].out.push(entry);
    }
    const queue=[];
    for(const ch of Object.keys(nodes[0].next)){
      const child=nodes[0].next[ch];
      nodes[child].fail=0;
      queue.push(child);
    }
    for(let head=0;head<queue.length;head++){
      const r=queue[head];
      for(const ch of Object.keys(nodes[r].next)){
        const u=nodes[r].next[ch];
        queue.push(u);
        let f=nodes[r].fail;
        while(f>0&&nodes[f].next[ch]===undefined)f=nodes[f].fail;
        const target=nodes[f].next[ch];
        nodes[u].fail=target!==undefined?target:0;
        const failOut=nodes[nodes[u].fail].out;
        if(failOut)nodes[u].out=nodes[u].out?nodes[u].out.concat(failOut):failOut.slice();
      }
    }
    const ASCII_LOWER=Array.from({length:128},(_,i)=>String.fromCharCode(i>=65&&i<=90?i+32:i));
    const rootNext=nodes[0].next;
    const isAsciiWord=ch=>!!ch&&((ch>='0'&&ch<='9')||(ch>='A'&&ch<='Z')||(ch>='a'&&ch<='z')||ch==='_');
    const isHostChar=ch=>!!ch&&((ch>='0'&&ch<='9')||(ch>='A'&&ch<='Z')||(ch>='a'&&ch<='z')||ch==='.'||ch==='-'||ch==='_');
    function search(text){
      if(!text||text.length<minLen)return EMPTY;
      if(onlyKvOrHost&&(!hasHost||text.indexOf('.')===-1)&&(!hasKv||(text.indexOf('=')===-1&&text.indexOf(':')===-1&&text.indexOf('：')===-1)))return EMPTY;
      const hits=[];
      let state=0;
      for(let i=0;i<text.length;i++){
        const code=text.charCodeAt(i);
        const ch=code<128?ASCII_LOWER[code]:text[i].toLowerCase();
        if(state===0){
          state=rootNext[ch]||0;
        }else{
          while(state>0&&nodes[state].next[ch]===undefined)state=nodes[state].fail;
          state=nodes[state].next[ch]||0;
        }
        const out=nodes[state].out;
        if(!out)continue;
        for(const entry of out){
          const len=entry.term.length,start=i-len+1,end=i+1;
          if(start<0)continue;
          if(entry.caseSensitive&&text.slice(start,end)!==entry.term)continue;
          if(entry.wholeWord){
            if(isAsciiWord(text[start-1])||isAsciiWord(text[end]))continue;
          }
          if(entry.mode==='key_value'){
            const rest=text.slice(end);
            const assign=rest.match(/^[ \t]*(?:["']?[ \t]*[:=：][ \t]*)/);
            if(!assign)continue;
            const vStart=end+assign[0].length,after=text.slice(vStart);
            const valMatch=after.match(/^(?:"([^"\r\n]{1,256})"|'([^'\r\n]{1,256})'|([^\s,"'，。；;<>\]})]{1,256}))/);
            if(!valMatch)continue;
            const rawVal=valMatch[1]??valMatch[2]??valMatch[3]??'';
            const trimmed=rawVal.trim();
            if(!trimmed||PLACEHOLDER_VALUES.has(trimmed.toLowerCase()))continue;
            const quoteOffset=(valMatch[1]!==undefined||valMatch[2]!==undefined)?1:0;
            hits.push({start:vStart+quoteOffset,end:vStart+quoteOffset+rawVal.length,label:entry.label||'凭据或令牌',reason:entry.reason||'密词词典键值对命中',evidence:'definite',method:'dictionary'});
            continue;
          }
          if(entry.mode==='hostname'){
            if(isHostChar(text[end]))continue;
            let left=start;
            while(left>0&&isHostChar(text[left-1]))left--;
            if(left>=start)continue;
            const hostStr=text.slice(left,end);
            if(!/[A-Za-z0-9]/.test(hostStr[0])||hostStr.startsWith('..'))continue;
            hits.push({start:left,end,label:entry.label||'内网域名',reason:entry.reason||'内置内网域名后缀词典命中',evidence:'definite',method:'dictionary'});
            continue;
          }
          hits.push({start,end,label:entry.label||'密词词典',reason:entry.reason||'密词词典精确命中',evidence:'definite',method:'dictionary'});
        }
      }
      return hits;
    }
    return{search};
  }

  function parseImportedDictionary(input){
    const entries=[];
    if(Array.isArray(input)){
      for(const item of input){
        if(typeof item==='string'){const t=item.trim();if(t)entries.push({term:t,label:'导入密词',reason:'用户导入密词词典',caseSensitive:false,wholeWord:false,mode:'value'});}
        else if(item&&typeof item==='object'&&typeof item.term==='string'){const t=item.term.trim();if(t)entries.push({term:t,label:String(item.label||item.category||'导入密词').slice(0,40),reason:'用户导入密词词典',caseSensitive:item.caseSensitive===true,wholeWord:item.wholeWord===true,mode:'value'});}
      }
    }else if(typeof input==='string'){
      const trimmed=input.trim();
      if(trimmed.startsWith('[')||trimmed.startsWith('{')){
        try{
          const parsed=JSON.parse(trimmed);
          const list=Array.isArray(parsed)?parsed:Array.isArray(parsed?.terms)?parsed.terms:Array.isArray(parsed?.entries)?parsed.entries:[];
          return parseImportedDictionary(list);
        }catch{}
      }
      const parseCsvCols=str=>{
        const cols=[];let cur='',inQ=false;
        for(let i=0;i<str.length;i++){
          const ch=str[i];
          if(inQ){
            if(ch==='"'&&str[i+1]==='"'){cur+='"';i++;}
            else if(ch==='"')inQ=false;
            else cur+=ch;
          }else if(ch==='"')inQ=true;
          else if(ch===','){cols.push(cur.trim());cur='';}
          else cur+=ch;
        }
        cols.push(cur.trim());
        return cols;
      };
      const isCsvBool=s=>/^(?:1|true|yes|0|false|no|)$/i.test(String(s||'').trim());
      const pushCsvParts=parts=>{
        const term=(parts[0]||'').trim();
        if(!term)return;
        const label=((parts[1]||'').trim()||'导入密词').slice(0,40);
        const caseSensitive=/^(?:1|true|yes)$/i.test((parts[2]||'').trim());
        const wholeWord=/^(?:1|true|yes)$/i.test((parts[3]||'').trim());
        entries.push({term,label,reason:'用户导入密词词典',caseSensitive,wholeWord,mode:'value'});
      };
      let hasCsvHeader=false;
      for(const rawLine of input.split(/\r?\n/)){
        const line=rawLine.trim();
        if(!line||line.startsWith('#')||line.startsWith('//'))continue;
        const headerCols=parseCsvCols(line);
        if(headerCols.length>=2&&/^term$/i.test(headerCols[0])&&/^label$/i.test(headerCols[1])){hasCsvHeader=true;continue;}
        const qm=line.startsWith('"')?line.match(/^"((?:[^"]|"")*)"\s*(?:,(.*))?$/):null;
        if(qm){
          const term=qm[1].replace(/""/g,'"').trim();
          if(!term||/^term$/i.test(term))continue;
          if(qm[2]!==undefined){
            const rest=parseCsvCols(qm[2]);
            pushCsvParts([term,...rest]);
          }else{
            entries.push({term,label:'导入密词',reason:'用户导入密词词典',caseSensitive:false,wholeWord:false,mode:'value'});
          }
        }else if(line.includes(',')&&!line.startsWith('"')){
          const parts=parseCsvCols(line);
          const structured=(hasCsvHeader&&parts.length>=2&&parts.length<=4&&(parts.length<3||isCsvBool(parts[2]))&&(parts.length<4||isCsvBool(parts[3])))
            ||(parts.length>=3&&parts.length<=4&&isCsvBool(parts[2])&&(parts.length<4||isCsvBool(parts[3])));
          if(structured){
            if(/^term$/i.test(parts[0]))continue;
            pushCsvParts(parts);
          }else{
            entries.push({term:line,label:'导入密词',reason:'用户导入密词词典',caseSensitive:false,wholeWord:false,mode:'value'});
          }
        }else{
          entries.push({term:line,label:'导入密词',reason:'用户导入密词词典',caseSensitive:false,wholeWord:false,mode:'value'});
        }
      }
    }
    const dedup=new Map();
    let totalChars=0;
    for(const e of entries){
      if(e.term.length>MAX_TERM_LENGTH)throw new Error(`Imported dictionary term exceeds ${MAX_TERM_LENGTH} characters.`);
      const key=(e.caseSensitive?'1':'0')+':'+e.term.toLowerCase()+':'+e.term;
      if(!dedup.has(key)){
        if(dedup.size>=MAX_IMPORTED_TERMS)throw new Error(`Imported dictionary exceeds ${MAX_IMPORTED_TERMS} terms.`);
        totalChars+=e.term.length;
        if(totalChars>MAX_IMPORTED_BYTES)throw new Error('Imported dictionary exceeds 2 MiB size limit.');
        dedup.set(key,e);
      }
    }
    return [...dedup.values()];
  }

  function listPacks(){
    return BUILTIN_DICTIONARY_PACKS.map(p=>({id:p.id,name:p.name,enName:p.enName,description:p.description,enDescription:p.enDescription,defaultEnabled:p.defaultEnabled,count:p.entries.length}));
  }

  function compile(packIds,importedTerms){
    const activeIds=new Set(Array.isArray(packIds)?packIds:BUILTIN_DICTIONARY_PACKS.filter(p=>p.defaultEnabled).map(p=>p.id));
    const entries=[];
    for(const pack of BUILTIN_DICTIONARY_PACKS)if(activeIds.has(pack.id))entries.push(...pack.entries);
    if(importedTerms&&importedTerms.length)entries.push(...importedTerms);
    return{matcher:createAhoCorasickMatcher(entries),count:entries.length,packIds:[...activeIds].sort()};
  }

  return{BUILTIN_DICTIONARY_PACKS,PLACEHOLDER_VALUES,MAX_IMPORTED_TERMS,MAX_TERM_LENGTH,MAX_IMPORTED_BYTES,hashToken,listPacks,parseImportedDictionary,createAhoCorasickMatcher,compile};
}
