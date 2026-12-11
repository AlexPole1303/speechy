// Encrypted schema-scoped PostgreSQL backup and isolated restore rehearsal.
import {spawn} from 'node:child_process';
import {pipeline} from 'node:stream/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import {mkdir,readFile,open,rename,rm,readdir,stat,mkdtemp,writeFile} from 'node:fs/promises';
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {homedir,tmpdir} from 'node:os';
import {join,basename} from 'node:path';
const root=process.env.SPEECHY_BACKUP_DIR||join(homedir(),'Library/Application Support/Speechy/Backups');
const keyFile=process.env.SPEECHY_RECOVERY_KEY_FILE||join(homedir(),'Library/Application Support/Speechy/Recovery/database.key');
const bin=process.env.PG_BIN||'/opt/homebrew/opt/postgresql@17/bin';
const appSchema='speechy_web';
const program=(name,args,env,stdio)=>spawn(join(bin,name),args,{env,stdio});
const done=p=>new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',code=>code===0?resolve():reject(Error('PostgreSQL command failed ('+code+')')));});
const run=async(name,args,env)=>{const p=program(name,args,env,['ignore','pipe','pipe']);let output='';p.stdout.on('data',v=>output+=v);p.stderr.resume();await done(p);return output.trim();};
async function secret(){
  if(process.env.SPEECHY_RECOVERY_KEY)return Buffer.from(process.env.SPEECHY_RECOVERY_KEY,'base64');
  await mkdir(join(keyFile,'..'),{recursive:true,mode:0o700});
  let fd;
  try {const key=randomBytes(32);fd=await open(keyFile,'wx',0o600);await fd.writeFile(key);await fd.close();return key;}
  catch(e){if(e.code!=='EEXIST')throw e;}
  const bytes=await readFile(keyFile);if(bytes.length!==32)throw Error('Recovery key must contain 32 bytes.');return bytes;
}
async function backup(key){
  if(!process.env.DATABASE_URL)throw Error('DATABASE_URL is required.');
  const url=new URL(process.env.DATABASE_URL);
  const remote={...process.env,PGHOST:url.hostname,PGPORT:url.port||'5432',PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),PGDATABASE:decodeURIComponent(url.pathname.slice(1)),PGSSLMODE:'require',PGCONNECT_TIMEOUT:'20'};
  await mkdir(root,{recursive:true,mode:0o700});
  const target=join(root,'speechy-'+new Date().toISOString().replaceAll(':','-')+'.pgenc'),temp=target+'.partial';
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
  const file=await open(temp,'wx',0o600);
  try{
    await file.write(Buffer.concat([Buffer.from('SPBK01'),iv]));
    const child=program('pg_dump',['--schema='+appSchema,'--format=custom','--enable-row-security','--lock-wait-timeout=10000'],remote,['ignore','pipe','pipe']);
    let diagnostic='';child.stderr.on('data',b=>{diagnostic+=b.toString().slice(0,1200);});
    try{await Promise.all([done(child),pipeline(child.stdout,cipher,createWriteStream(temp,{flags:'a',mode:0o600}))]);}
    catch(e){throw Error(e.message+' '+diagnostic.replace(/postgres(?:ql)?:\/\/\S+/gi,'[connection]'));}
    await file.close();const tail=await open(temp,'a');await tail.write(cipher.getAuthTag());await tail.sync();await tail.close();
    await rename(temp,target);
    // Retention applies exclusively to archives produced by this tool.
    const all=(await readdir(root)).filter(n=>/^speechy-\d{4}-\d\d-\d\dT[\d.-]+Z\.pgenc$/.test(n)).sort().reverse();
    for(const n of all.slice(14))await rm(join(root,n));
    return target;
  }catch(e){try{await file.close();}catch{}await rm(temp,{force:true});throw e;}
}
async function rehearse(key,path){
  const dir=await mkdtemp(join(tmpdir(),'speechy-restore-')),db=join(dir,'pg'),archive=join(dir,'backup.dump');
  // Local-only isolated server. No production connection parameters reach pg_restore.
  const env={PATH:process.env.PATH,HOME:homedir(),LC_ALL:'C',PGHOST:dir,PGPORT:'55671',PGUSER:'restore_admin',PGDATABASE:'postgres'};
  let started=false;
  try{
    const f=await open(path,'r'),size=(await f.stat()).size,head=Buffer.alloc(18),tag=Buffer.alloc(16);
    try{if(size<40)throw Error('Archive too short');await f.read(head,0,18,0);await f.read(tag,0,16,size-16);}finally{await f.close();}
    if(head.subarray(0,6).toString()!=='SPBK01')throw Error('Unknown archive header.');
    const dec=createDecipheriv('aes-256-gcm',key,head.subarray(6));dec.setAuthTag(tag);
    await pipeline(createReadStream(path,{start:18,end:size-17}),dec,createWriteStream(archive,{flags:'wx',mode:0o600}));
    await run('initdb',['-D',db,'-A','trust','-U',env.PGUSER,'--no-locale','--encoding=UTF8'],env);
    await run('pg_ctl',['-D',db,'-l',join(dir,'pg.log'),'-o',"-k '"+dir+"' -p 55671 -c listen_addresses='' -c unix_socket_permissions=0700",'-w','start'],env);started=true;
    await run('psql',['-XAt','-v','ON_ERROR_STOP=1','-c','CREATE ROLE postgres; CREATE ROLE speechy_web_app; CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;'],env);
    await run('pg_restore',['--exit-on-error','--dbname=postgres',archive],env);
    const schema=await run('psql',['-XAt','-c',"select count(*) from pg_tables where schemaname='speechy_web'"],env);
    const applicationQuery=statement=>run('psql',['-qXAt','-v','ON_ERROR_STOP=1','-c','BEGIN; SET LOCAL ROLE speechy_web_app; SET LOCAL search_path TO speechy_web,pg_catalog; '+statement+'; ROLLBACK;'],env);
    const library=await applicationQuery('SELECT count(*) FROM lexicon');
    const integrity=await applicationQuery('SELECT count(*) FROM attempts a LEFT JOIN accounts u ON u.id=a.user_id WHERE u.id IS NULL');
    const writeCheck=await applicationQuery("WITH pupil AS (INSERT INTO accounts(username,name,password_hash,recovery_hash,role) VALUES ('restore_'||gen_random_uuid(),'Restore check','check','check','student') RETURNING id) INSERT INTO attempts(user_id,kind,study_key,title,level) SELECT id,'reading','restore','Restore check','A1' FROM pupil RETURNING 1");
    if(Number(schema)<15||Number(library)<1000||integrity!=='0')throw Error('Restored database failed integrity checks.');
    if(writeCheck!=='1')throw Error('Restored application role could not record an attempt.');
    return {tables:Number(schema),dictionaryEntries:Number(library),orphanAttempts:0,applicationReadWrite:true};
  }finally{if(started)await run('pg_ctl',['-D',db,'-m','fast','-w','stop'],env).catch(()=>{});await rm(dir,{recursive:true,force:true});}
}
const key=await secret(),existing=process.argv[2]==='verify'?process.argv[3]:null;
const path=existing||await backup(key);
const verified=process.argv.includes('--verify')||existing?await rehearse(key,path):null;
console.log(JSON.stringify({archive:basename(path),bytes:(await stat(path)).size,verified}));

