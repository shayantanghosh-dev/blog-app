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
test("disposable hosted demo: authentication, ownership, posts, likes and profile", async t=>{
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
  const entry=await fetch(origin+"/",{redirect:"manual"});
  assert.equal(entry.status,302); assert.equal(entry.headers.get("location"),"/login"); assert.equal(entry.headers.get("www-authenticate"),null);
  function browser(){
    let cookie="";
    return async(path,body,requestOrigin=origin)=>{
      const headers={};
      if(cookie) headers.Cookie=cookie;
      if(body){headers.Origin=requestOrigin;headers["Content-Type"]="application/x-www-form-urlencoded";}
      const res=await fetch(origin+path,{method:body?"POST":"GET",body:body?new URLSearchParams(body):undefined,headers,redirect:"manual"});
      const c=res.headers.get("set-cookie");
      if(c) cookie=c.split(";")[0];
      return res;
    };
  }
  assert.equal(entry.headers.get("x-content-type-options"),"nosniff");
  assert.equal(entry.headers.get("x-frame-options"),"DENY");
  assert.ok(entry.headers.get("x-request-id"));
  assert.equal((await fetch(origin+"/does-not-exist")).status,404);
  const a=browser(), b=browser();
  assert.equal((await a("/register",{username:"alice",password:"Test1234!"})).status,302);
  assert.equal((await a("/posts",{title:"",content:"A body"})).status,400);
  assert.equal((await a("/posts",{title:"A title",content:"A body"})).status,302);
  let html=await (await a("/")).text();
  assert.match(html,/A title/);
  const id=html.match(/action="\/delete\/([a-f0-9]{24})"/)[1];
  assert.equal((await a("/edit/"+id,{title:"Edited title",content:"Edited body"})).status,302);
  assert.equal((await a("/like/"+id,{})).status,302);
  html=await (await a("/")).text();
  assert.match(html,/Edited title/);
  assert.match(html,/1 like/);
  assert.equal((await a("/like/"+id,{})).status,302);
  assert.match(await (await a("/")).text(),/0 likes/);
  assert.equal((await b("/register",{username:"bob",password:"Test1234!"})).status,302);
  assert.equal((await b("/edit/"+id,{title:"Not mine",content:"Denied"})).status,403);
  assert.equal((await b("/delete/"+id,{})).status,403);
  assert.equal((await b("/like/"+id,{})).status,403);
  assert.equal((await b("/profile/alice")).status,404);
  assert.doesNotMatch(await(await b("/")).text(),/Edited title/);
  assert.match(await(await b("/")).text(),/better code reviews/);
  const guest=browser();
  assert.equal((await guest("/demo",{})).status,302);
  assert.match(await(await guest("/")).text(),/developer journal/);
  assert.doesNotMatch(await(await guest("/")).text(),/Edited title/);
  assert.equal((await a("/update-profile",{username:"alice",displayName:"Alice Demo"})).status,302);
  assert.match(await(await a("/profile")).text(),/Alice Demo/);
  assert.equal((await a("/posts",{title:"Bad",content:"Origin"},"https://foreign.example")).status,403);
  assert.equal((await a("/delete/"+id,{})).status,302);
  assert.doesNotMatch(await(await a("/")).text(),/Edited title/);
  assert.equal((await a("/logout",{})).status,302);
  assert.equal((await a("/profile")).headers.get("location"),"/login");
  assert.equal((await a("/login",{username:"alice",password:"Test1234!"})).status,302);
  assert.equal((await a("/profile")).status,200);
  const attacker=browser();
  let response;
  for(let i=0;i<15;i++){response=await attacker("/login",{username:"unknown",password:"Test1234!"});if(response.status===429)break;}
  assert.equal(response.status,429);
  assert.ok(Number(response.headers.get("retry-after"))>0);
});

