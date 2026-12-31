const app=document.querySelector("#app"), nav=document.querySelector("#nav"), status=document.querySelector("#status");
const intro=app.querySelector(".intro").outerHTML;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let user=null, posts=[], mode="login", filter="all", query="", busy=false, view="feed";
const message=(s="",error=false)=>{status.textContent=s;status.classList.toggle("error",error)};
async function api(path,body){
  const res=await fetch("/api/portfolio/"+path,{method:body===undefined?"GET":"POST",credentials:"same-origin",cache:"no-store",headers:body===undefined?{}:{"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(90000)});
  if(!res.headers.get("content-type")?.includes("application/json")){
    if(res.status===429) throw Error("Too many requests. Please wait before trying again.");
    if(res.status===503) throw Error("The free demo service is starting or has reached capacity. Try again shortly.");
    throw Error("The writing service is currently unavailable. Please try again shortly.");
  }
  const data=await res.json();if(!res.ok)throw Error(data.error||"Request failed.");return data;
}
async function run(fn,notice=""){
  if(busy)return;busy=true;message(notice);document.querySelectorAll("button[type=submit],[data-action]").forEach(b=>b.disabled=true);
  try{await fn();}catch(e){message(e.name==="TimeoutError"?"The free backend is waking up. Please try again in a moment.":e.message,true);}
  finally{busy=false;document.querySelectorAll("button[type=submit],[data-action]").forEach(b=>b.disabled=false);}
}
function auth(){
  view="auth";nav.innerHTML="";
  app.innerHTML='<section class="welcome">'+intro+'<div class="account"><h2>'+ (mode==="login"?"Welcome back":"Create an account")+'</h2><p>Make this space your own.</p><div class="tabs" aria-label="Account options"><button data-action="login-tab" aria-pressed="'+(mode==="login")+'">Sign in</button><button data-action="register-tab" aria-pressed="'+(mode==="register")+'">Create account</button></div><form id="auth-form"><label class="field">Username<input name="username" required minlength="3" maxlength="32" pattern="[A-Za-z0-9_\\-]+" autocomplete="username"></label><label class="field">Password<span class="password"><input id="password" name="password" type="password" required minlength="8" maxlength="72" autocomplete="'+(mode==="login"?"current-password":"new-password")+'"><button type="button" data-action="password" aria-label="Show password" aria-pressed="false">Show</button></span></label><button class="primary" type="submit">'+(mode==="login"?"Sign in":"Create account")+'</button></form><div class="separator">or explore without registering</div><button data-action="guest" class="wide">Explore guest workspace</button><p class="fine">Isolated portfolio demo. Accounts and articles may reset on free hosting. Use a unique demo password and synthetic content only. The first authenticated request may take a moment while the backend starts.</p></div></section>';
}
const date=v=>new Intl.DateTimeFormat("en",{month:"short",day:"numeric",year:"numeric"}).format(new Date(v));
const readTime=c=>Math.max(1,Math.ceil(c.trim().split(/\s+/).length/220));
function dashboard(){
  view="feed";
  nav.innerHTML='<button data-action="feed">Journal</button><button data-action="profile">Profile</button><button data-action="logout">Sign out</button>';
  app.innerHTML='<section class="dashboard"><div class="dash-head"><div><p class="eyebrow">YOUR WRITING WORKSPACE</p><h1>Journal</h1><p>Welcome, '+esc(user.displayName||user.username)+'.</p></div><button class="primary" data-action="new">Write an article</button></div><div class="layout"><div><div class="controls"><input id="search" type="search" aria-label="Search articles" placeholder="Search articles…" value="'+esc(query)+'"><button data-action="all" aria-pressed="'+(filter==="all")+'">All articles</button><button data-action="mine" aria-pressed="'+(filter==="mine")+'">My articles</button></div><div class="feed" id="feed"></div></div><aside class="side"><div class="panel"><p class="eyebrow">YOUR JOURNAL</p><div class="metric"><span>My articles</span><strong>'+posts.filter(p=>p.owned).length+'</strong></div><div class="metric"><span>Editorial articles</span><strong>'+posts.filter(p=>!p.owned).length+'</strong></div><div class="metric"><span>Liked articles</span><strong>'+posts.filter(p=>p.liked).length+'</strong></div></div><div class="panel"><h2>Make it a habit.</h2><p>Document a problem, the solution, and what you learned.</p><button data-action="new">Start writing</button><button data-action="profile">Edit your profile</button><p>Only your own articles and the sample editorial feed are visible in this demo.</p></div></aside></div></section>';
  renderFeed();
}
function renderFeed(){
  const list=posts.filter(p=>(filter==="all"||p.owned)&&[p.title,p.content,p.author?.displayName].some(v=>String(v||"").toLowerCase().includes(query.toLowerCase())));
  document.querySelector("#feed").innerHTML=list.length?list.map(p=>'<article class="article"><div class="meta"><span class="avatar" aria-hidden="true">'+esc((p.author?.displayName||"D").slice(0,1).toUpperCase())+'</span><div><strong>'+esc(p.author?.displayName||"Deleted user")+'</strong>'+esc(date(p.createdAt))+' · '+readTime(p.content)+' min read'+(p.owned?" · Your article":" · Editorial")+'</div></div><h2>'+esc(p.title)+'</h2><p class="body">'+esc(p.content)+'</p><div class="actions"><button data-action="like" data-id="'+esc(p.id)+'" aria-pressed="'+p.liked+'">'+(p.liked?"Liked":"Like")+'</button>'+(p.owned?'<button data-action="edit" data-id="'+esc(p.id)+'">Edit</button><button class="danger" data-action="delete" data-id="'+esc(p.id)+'">Delete</button>':'')+'</div></article>').join(""):'<div class="empty">No articles match your search.</div>';
}
function editor(p){
  view="editor";
  app.innerHTML='<section class="editor panel"><button data-action="feed">Back to journal</button><h1>'+(p?"Edit article":"Write an article")+'</h1><p class="muted">Your writing is visible only in your isolated demo workspace.</p><form id="article-form" data-id="'+esc(p?.id||"")+'"><label class="field">Title<input name="title" maxlength="160" required value="'+esc(p?.title||"")+'"></label><label class="field">Article<textarea name="content" maxlength="10000" required>'+esc(p?.content||"")+'</textarea></label><div class="actions"><button class="primary" type="submit">'+(p?"Save changes":"Publish article")+'</button><button data-action="feed" type="button">Cancel</button></div></form></section>';
}
function profile(){
  view="profile";app.innerHTML='<section class="editor panel"><button data-action="feed">Back to journal</button><h1>Profile settings</h1><p class="muted">Manage your public display name within your demo workspace.</p><form id="profile-form"><label class="field">Display name<input name="displayName" maxlength="80" required value="'+esc(user.displayName)+'"></label><label class="field">Username<input name="username" minlength="3" maxlength="32" required pattern="[A-Za-z0-9_\\-]+" value="'+esc(user.username)+'"></label><button class="primary" type="submit">Save profile</button></form></section>';
}
async function loadFeed(){posts=(await api("feed")).posts;dashboard();}
document.addEventListener("input",e=>{if(e.target.id==="search"){query=e.target.value;renderFeed()}});
document.addEventListener("submit",e=>{
  e.preventDefault();const f=e.target, data=Object.fromEntries(new FormData(f));
  if(f.id==="auth-form"){run(async()=>{user=(await api(mode,data)).user;await loadFeed();message("Welcome to your workspace.")},"Connecting to the writing service… The free backend may need a moment to start.");}
  if(f.id==="article-form"){run(async()=>{await api(f.dataset.id?"posts/"+f.dataset.id+"/edit":"posts",data);query="";filter="mine";await loadFeed();message("Article saved.");});}
  if(f.id==="profile-form"){run(async()=>{user=(await api("profile",data)).user;await loadFeed();message("Profile updated.");});}
});
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-action]");if(!b||busy)return;const a=b.dataset.action,id=b.dataset.id;
  if(a==="password"){const p=document.querySelector("#password"),show=p.type==="password";p.type=show?"text":"password";b.textContent=show?"Hide":"Show";b.setAttribute("aria-label",show?"Hide password":"Show password");b.setAttribute("aria-pressed",String(show));return}
  if(a==="login-tab"||a==="register-tab"){mode=a==="login-tab"?"login":"register";auth();message();return}
  if(a==="guest"){run(async()=>{user=(await api("guest",{})).user;await loadFeed();message("Guest workspace ready.")},"Starting your isolated workspace… The free backend may need a moment.");return}
  if(a==="logout"){run(async()=>{await api("logout",{});user=null;posts=[];query="";filter="all";auth();message("Signed out.");});return}
  if(a==="feed"){dashboard();message();return}
  if(a==="new"||a==="edit"){editor(posts.find(p=>p.id===id));message();return}
  if(a==="profile"){profile();message();return}
  if(a==="all"||a==="mine"){filter=a;dashboard();return}
  if(a==="delete"&&!confirm("Delete this article permanently?"))return;
  if(a==="like"||a==="delete"){run(async()=>{await api("posts/"+id+"/"+a,{});await loadFeed();message(a==="delete"?"Article deleted.":"Reaction updated.");});}
});
auth();
// Restore an existing session without delaying the landing page or locking the form.
api("session").then(async data=>{if(data.user&&!busy&&view==="auth"){user=data.user;await loadFeed();}}).catch(()=>{});
