const { DatabaseSync } = require("node:sqlite");
const { randomBytes } = require("node:crypto");
const session = require("express-session");
const id = () => randomBytes(12).toString("hex");
const uniqueError = (err) => {
  if (err.code === "ERR_SQLITE_ERROR" && /UNIQUE constraint/.test(err.message)) err.code = 11000;
  throw err;
};

function openDemo(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS users(_id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password TEXT NOT NULL, displayName TEXT NOT NULL, profilePic TEXT);
    CREATE TABLE IF NOT EXISTS posts(_id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL, user TEXT NOT NULL REFERENCES users(_id) ON DELETE CASCADE, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS likes(post TEXT REFERENCES posts(_id) ON DELETE CASCADE, user TEXT REFERENCES users(_id) ON DELETE CASCADE, PRIMARY KEY(post,user));
    CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY, data TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);
  `);
  const sampleUserId="000000000000000000000001";
  db.prepare("INSERT OR IGNORE INTO users VALUES(?,?,?,?,?)").run(sampleUserId,"sample_editor","!","DevBlog Editorial",null);
  const seed=db.prepare("INSERT OR IGNORE INTO posts VALUES(?,?,?,?,?,?)");
  const date="2026-01-01T09:00:00.000Z";
  seed.run("000000000000000000000002","A small guide to better code reviews","Start with intent: what changed, why it matters, and how you tested it. Keep feedback specific, kind, and actionable.",sampleUserId,date,date);
  seed.run("000000000000000000000003","Building a useful developer journal","Write down the problem, the approach you tried, and what you learned. Small notes become a searchable record of your progress.",sampleUserId,date,date);
  const getUser = (key) => db.prepare("SELECT * FROM users WHERE _id = ?").get(String(key)) || null;
  const findUser = (username) => db.prepare("SELECT * FROM users WHERE username = ?").get(username) || null;
  const safeUser = user => user && ({_id:user._id, username:user.username, displayName:user.displayName, profilePic:user.profilePic});
  const postRow = (row, populate) => row ? {...row, user:populate ? safeUser(getUser(row.user)) : row.user, likes:db.prepare("SELECT user FROM likes WHERE post=?").all(row._id).map(r=>r.user)} : null;
  class SQLiteSessionStore extends session.Store {
    get(sid, cb) {
      try { const row=db.prepare("SELECT data FROM sessions WHERE sid=? AND expires>?").get(sid,Date.now()); cb(null,row ? JSON.parse(row.data) : null); }
      catch(err){cb(err);}
    }
    set(sid, sess, cb=()=>{}) {
      try {
        db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
        const expires=sess.cookie?.expires ? new Date(sess.cookie.expires).getTime() : Date.now()+86400000;
        db.prepare("INSERT INTO sessions(sid,data,expires) VALUES(?,?,?) ON CONFLICT(sid) DO UPDATE SET data=excluded.data,expires=excluded.expires").run(sid,JSON.stringify(sess),expires); cb(null);
      } catch(err){cb(err);}
    }
    touch(sid,sess,cb){ this.set(sid,sess,cb); }
    destroy(sid,cb=()=>{}){try{db.prepare("DELETE FROM sessions WHERE sid=?").run(sid);cb(null);}catch(err){cb(err);}}
  }
  return {
    healthy:()=>db.prepare("SELECT 1 AS ok").get().ok===1,
    connect:async()=>{},
    sessionStore:new SQLiteSessionStore(),
    getUser,findUser,sampleUserId,
    listDemoFeed(owner) {
      return db.prepare("SELECT * FROM posts WHERE user IN (?,?) ORDER BY createdAt DESC").all(String(owner),sampleUserId).map(row=>{
        const post=postRow(row,true);
        post.likes=post.likes.filter(value=>value===String(owner));
        return post;
      });
    },
    createUser(fields) {
      if (db.prepare("SELECT count(*) AS count FROM users").get().count>=100) { const e=new Error("Demo capacity reached"); e.status=503; throw e; }
      const key=id();
      try{db.prepare("INSERT INTO users(_id,username,password,displayName,profilePic) VALUES(?,?,?,?,?)").run(key,fields.username,fields.password,fields.displayName,null);}
      catch(err){uniqueError(err);}
      return getUser(key);
    },
    updateUser(key, fields) {
      const user=getUser(key);
      if (!user) return null;
      const next={...user,...fields};
      try{db.prepare("UPDATE users SET username=?, displayName=?, profilePic=? WHERE _id=?").run(next.username,next.displayName,next.profilePic,String(key));}catch(err){uniqueError(err);}
      return getUser(key);
    },
    listPosts(owner) {
      const rows=owner ? db.prepare("SELECT * FROM posts WHERE user=? ORDER BY createdAt DESC").all(String(owner)) : db.prepare("SELECT * FROM posts ORDER BY createdAt DESC").all();
      return rows.map(row=>postRow(row,!owner));
    },
    getPost(key){return postRow(db.prepare("SELECT * FROM posts WHERE _id=?").get(String(key)),false);},
    createPost(fields){
      if (db.prepare("SELECT count(*) AS count FROM posts WHERE user=?").get(String(fields.user)).count>=10 || db.prepare("SELECT count(*) AS count FROM posts").get().count>=500) {const e=new Error("Demo capacity reached");e.status=503;throw e;}
      const key=id(),now=new Date().toISOString();
      db.prepare("INSERT INTO posts VALUES (?,?,?,?,?,?)").run(key,fields.title,fields.content,String(fields.user),now,now);
      return this.getPost(key);
    },
    updatePost(key,fields){db.prepare("UPDATE posts SET title=?, content=?, updatedAt=? WHERE _id=?").run(fields.title,fields.content,new Date().toISOString(),String(key)); return this.getPost(key);},
    deletePost(key){db.prepare("DELETE FROM posts WHERE _id=?").run(String(key));},
    toggleLike(key,user){
      db.exec("BEGIN");
      try {
        const deleted=db.prepare("DELETE FROM likes WHERE post=? AND user=?").run(String(key),String(user));
        if(!deleted.changes) db.prepare("INSERT INTO likes(post,user) VALUES(?,?)").run(String(key),String(user));
        db.exec("COMMIT");
      } catch(err){db.exec("ROLLBACK");throw err;}
    },
    close:()=>db.close()
  };
}
module.exports={openDemo};
