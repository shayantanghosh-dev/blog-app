const test = require('node:test');
const assert = require('node:assert/strict');
const ejs = require('ejs');
const user={_id:'1', username:'demo', displayName:'Demo', profilePic:'/default-avatar.png'};
const post={_id:'2',title:'Example <title>',content:'Test <script>',user,likes:[],createdAt:new Date()};
function render(name, data) { return ejs.renderFile(`views/${name}.ejs`,data); }
test('feed renders logged in, logged out and orphan posts', async () => {
  for (const currentUser of [null,user]) {
    const html=await render('index',{posts:[post,{...post,user:null}],currentUser,avatarEnabled:false});
    assert.match(html,/Example &lt;title&gt;/);
    assert.match(html,/deleted-user/);
    assert.doesNotMatch(html,/Test <script>/);
  }
});
test('profile supports own post controls and optional avatar', async () => {
  const mine=await render('profile',{user,posts:[post],currentUser:user,avatarEnabled:false});
  assert.match(mine,/id="profile-settings"/);
  assert.match(mine,/id="posts"/);
  assert.match(mine,/action="\/delete\/2"/);
  assert.doesNotMatch(mine,/action="\/update-avatar"/);
  const other=await render('profile',{user,posts:[post],currentUser:{...user,_id:'3'},avatarEnabled:true});
  assert.doesNotMatch(other,/action="\/delete\/2"/);
  assert.doesNotMatch(other,/action="\/update-profile"/);
  const uploads=await render('profile',{user,posts:[post],currentUser:user,avatarEnabled:true});
  assert.match(uploads,/action="\/update-avatar"/);
});
test('remaining templates render', async () => {
  for (const name of ['edit','new','login','register']) {
    assert.match(await render(name,{post,currentUser:user,avatarEnabled:false}),/<form/);
  }
});
