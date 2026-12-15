const fs=require('node:fs'),C=require('istanbul-lib-coverage'),A=require('node:assert/strict'),cp=require('node:child_process');
const files=['src/app','src/model','src/core','server'],cov=C.createCoverageMap({});
for(const f of files)cov.addFileCoverage(require('./stage/'+f+'.json'));
function merge(data){for(const [f,entry] of Object.entries(data))for(const k of ['statementMap','branchMap','fnMap'])A.deepEqual(entry[k],cov.fileCoverageFor(f).data[k]);cov.merge(data);}
(async()=>{
 merge(require('./stage/model-tests.json'));merge(require('./stage/ui.json'));
 if(fs.existsSync("stage/browser.json"))for(const entry of require("./stage/browser.json"))merge(entry);
 fs.writeFileSync('stage/server-preload.cjs', [
  "const S=require('node:http').Server;const listen=S.prototype.listen;",
  "S.prototype.listen=function(...a){const requested=a[0];a[0]=0;this.once('listening',()=>process.send({requested,port:this.address().port,address:this.address().address}));return listen.apply(this,a)};",
  "process.on('message',()=>process.send(globalThis.__coverage__));",
 ].join('\n'));
 async function preview(args,expectedPort,check){
  const env={...process.env};delete env.PORT;delete env.HOST;
  const child=cp.fork('server.mjs',args,{cwd:'stage',execArgv:['--require','./server-preload.cjs'],stdio:['ignore','ignore','inherit','ipc'],env});
  const wait=()=>new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('preview timeout')),5000);
   child.once('message',v=>{clearTimeout(timer);resolve(v)});
  });
  try{
   const {requested,port,address}=await wait();
   A.equal(requested,expectedPort);A.equal(address,'127.0.0.1');
   await check('http://127.0.0.1:'+port);
   const got=wait();child.send('coverage');merge(await got);
  }finally{
   if(child.exitCode===null&&child.signalCode===null){
    const done=require('node:events').once(child,'exit');child.kill();await done;
   }
  }
 }
 for(const f of ['index.html','styles.css','favicon.svg'])fs.copyFileSync(f,'stage/'+f);
 fs.writeFileSync('stage/sample.data','binary type fallback');
 await preview(['--port','0','--host','127.0.0.1'],0,async base=>{
  for(const [path,local] of [['/','index.html'],['/styles.css','styles.css'],['/src/app.js','src/app.js'],['/favicon.svg','favicon.svg']]){
   const r=await fetch(base+path);
   A.equal(r.status,200);A.deepEqual(Buffer.from(await r.arrayBuffer()),fs.readFileSync('stage/'+local));
  }
  const head=await fetch(base+'/',{method:'HEAD'});
  A.equal(head.status,200);A.equal(await head.text(),'');
  const post=await fetch(base+'/',{method:'POST'});
  A.equal(post.status,405);A.equal(post.headers.get('allow'),'GET, HEAD');
  for(const path of ['/missing','/.hidden','/%00','/%5C','/%ZZ']){
   const bad=await fetch(base+path);
   A.equal(bad.status,404);A.equal(await bad.text(),'Not found');
  }
  const fallback=await fetch(base+'/sample.data');
  A.equal(fallback.status,200);A.equal(fallback.headers.get('content-type'),'application/octet-stream');
  A.equal(await fallback.text(),'binary type fallback');
 });
 await preview([],4311,async base=>A.equal((await fetch(base+'/')).status,200));
 if(process.env.COVERAGE_DETAILS)fs.writeFileSync(process.env.COVERAGE_DETAILS,JSON.stringify(cov.toJSON(),null,2)+'\n');
 const rep={scope:cov.files(),total:cov.getCoverageSummary().toJSON(),files:Object.fromEntries(cov.files().map(n=>[n,cov.fileCoverageFor(n).toSummary().toJSON()]))};fs.writeFileSync('stage/report.json',JSON.stringify(rep,null,2)+'\n');console.log(rep.total.lines,rep.total.statements,rep.total.branches);
})().catch(e=>{console.error(e);process.exitCode=1});
