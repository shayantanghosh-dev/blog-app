const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const {join} = require("node:path");
const {randomBytes} = require("node:crypto");
const net=require("node:net");
async function openPort() {
  const server=net.createServer();
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));
  return port;
}
test("portfolio JSON API: sessions, validation, isolation, profile and article lifecycle", async t=>{
  const dir=mkdtempSync(join(tmpdir(),"devblog-test-"));
  const port=await openPort(), origin="http://127.0.0.1:"+port;
  const child=spawn(process.execPath,["app.js"],{cwd:process.cwd(),env:{...process.env,NODE_ENV:"test",PORT:String(port),BLOG_STORAGE:"sqlite-demo",DEMO_DB_PATH:join(dir,"blog.db"),SESSION_SECRET:randomBytes(32).toString("hex"),APP_ORIGIN:origin},stdio:"ignore"});
  t.after(async()=>{child.kill();if(child.exitCode===null)await new Promise(resolve=>child.once("exit",resolve));rmSync(dir,{recursive:true,force:true});});
  let ready=false;
  for(let i=0;i<80;i++){
    try{if((await fetch(origin+"/healthz")).ok){ready=true;break;}}catch{}
    await new Promise(r=>setTimeout(r,100));
  }
  assert.equal(ready,true);
  function client(){
    let cookie="";
    return async(path,body,requestOrigin=origin)=>{
      const headers={};
      if(cookie)headers.Cookie=cookie;
      if(body!==undefined){headers.Origin=requestOrigin;headers["Content-Type"]="application/json";}
      const res=await fetch(origin+"/api/portfolio/"+path,{method:body===undefined?"GET":"POST",headers,body:body===undefined?undefined:JSON.stringify(body)});
      if(res.headers.get("set-cookie"))cookie=res.headers.get("set-cookie").split(";")[0];
      return res;
    };
  }
  const a=client(),b=client();
  assert.equal((await a("feed")).status,401);
  assert.equal((await a("register",{username:"a",password:"x"})).status,400);
  const credentials={username:"qa_alice",password:"DemoPass1234!"};
  let r=await a("register",credentials,"https://devblog-shayantan.vercel.app");
  assert.equal(r.status,200);const profile=(await r.json()).user;
  assert.equal(profile.username,credentials.username);assert.equal(profile.password,undefined);
  assert.equal((await b("guest",{})).status,200);
  assert.equal((await a("posts",{title:"",content:"missing title"})).status,400);
  r=await a("posts",{title:"Private QA article",content:"<script>safe text</script>"});
  assert.equal(r.status,201);const {id}=await r.json();
  const feed=(await (await a("feed")).json()).posts;
  assert.equal(feed.find(p=>p.id===id).owned,true);
  assert.equal((await (await b("feed")).json()).posts.some(p=>p.id===id),false);
  assert.equal((await b("posts/"+id+"/edit",{title:"Unauthorized",content:"Denied"})).status,404);
  assert.equal((await b("posts/"+id+"/delete",{})).status,404);
  assert.equal((await b("posts/"+id+"/like",{})).status,404);
  assert.equal((await a("posts/"+id+"/edit",{title:"Edited QA",content:"Updated"})).status,200);
  assert.equal((await a("posts/"+id+"/like",{})).status,200);
  assert.equal((await (await a("feed")).json()).posts.find(p=>p.id===id).liked,true);
  assert.equal((await a("posts/000000000000000000000002/delete",{})).status,403);
  assert.equal((await a("profile",{username:credentials.username,displayName:"QA Author"})).status,200);
  assert.equal((await a("posts",{title:"Bad origin",content:"Rejected"},"https://invalid.example")).status,403);
  assert.equal((await a("posts/"+id+"/delete",{})).status,200);
  assert.equal((await a("logout",{})).status,200);
  assert.equal((await a("feed")).status,401);
  assert.equal((await a("login",credentials)).status,200);
  assert.equal((await (await a("session")).json()).user.displayName,"QA Author");
});
