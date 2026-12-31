require("dotenv").config();

const express = require("express");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const { CloudinaryStorage } = require("multer-storage-cloudinary");
const app = express();
const port = process.env.PORT || 3000;
const production = process.env.NODE_ENV === "production";
const hostedDemo = process.env.BLOG_STORAGE === "sqlite-demo";
const { randomBytes, randomUUID } = require("node:crypto");
const { createRateLimiter } = require("./lib/rate-limit");
app.locals.hostedDemo = hostedDemo;
if ((!hostedDemo && !process.env.MONGO_URL) || !process.env.SESSION_SECRET ||
    (production && process.env.SESSION_SECRET.length < 32)) {
  throw new Error("Set MONGO_URL and SESSION_SECRET (at least 32 characters in production).");
}
const appOrigin = new URL(process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).origin;
if (production && !appOrigin.startsWith("https://")) {
  throw new Error("Set APP_ORIGIN to the public HTTPS URL.");
}
if (production) app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use((req, res, next) => {
  const requestId = randomUUID();
  const start = process.hrtime.bigint();
  res.set({"X-Request-Id": requestId, "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin", "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'"});
  if (production) res.set("Strict-Transport-Security", "max-age=31536000");
  res.on("finish", () => {
    if (process.env.NODE_ENV !== "test") console.info(JSON.stringify({event:"http_request",requestId,method:req.method,route:typeof req.route?.path === "string" ? req.route.path : "unmatched",status:res.statusCode,durationMs:Number(process.hrtime.bigint()-start)/1e6}));
  });
  next();
});
const avatarEnabled = !hostedDemo && Boolean(process.env.CLOUD_NAME && process.env.CLOUD_API_KEY && process.env.CLOUD_API_SECRET);
app.locals.avatarEnabled = avatarEnabled;
const cleanUsername = value => typeof value === "string" && /^[a-zA-Z0-9_-]{3,32}$/.test(value);
const validPassword = value => typeof value === "string" && value.length >= 8 && Buffer.byteLength(value) <= 72;
const cleanText = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;

cloudinary.config({
  cloud_name: process.env.CLOUD_NAME,
  api_key: process.env.CLOUD_API_KEY,
  api_secret: process.env.CLOUD_API_SECRET
});

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: "blog_avatars",
    allowed_formats: ["jpg", "png", "jpeg"]
  }
});

const upload = multer({storage, limits: {fileSize: 4 * 1024 * 1024, files: 1},
  fileFilter: (_req, file, cb) => cb(null, ["image/jpeg","image/png"].includes(file.mimetype))});

//Database
const mongoose = hostedDemo ? null : require("mongoose");


//post schema
const bcrypt = require("bcrypt");
const session = require("express-session");
let store;
if (hostedDemo) {
  store = require("./storage/sqlite-demo").openDemo(process.env.DEMO_DB_PATH || "/tmp/devblog-demo.sqlite3");
} else {
  const MongoStore = require("connect-mongo").default;
  const Post = mongoose.model("Post", new mongoose.Schema({
    title: {type:String, required:true,maxlength:160},
    content: {type:String, required:true,maxlength:10000},
    user: {type:mongoose.Schema.Types.ObjectId,ref:"User"},
    likes: [{type:mongoose.Schema.Types.ObjectId,ref:"User"}]
  }, {timestamps:true}));
  const User = mongoose.model("User", new mongoose.Schema({
    username: {type:String,required:true,unique:true}, password:{type:String,required:true},
    displayName:{type:String,default:""}, profilePic:{type:String,default:"/default-avatar.png"}
  }));
  store = {
    healthy: () => mongoose.connection.readyState===1,
    connect: () => mongoose.connect(process.env.MONGO_URL,{serverSelectionTimeoutMS:15000}),
    sessionStore: MongoStore.create({mongoUrl:process.env.MONGO_URL}),
    getUser: key => User.findById(key),
    findUser: username => User.findOne({username}),
    createUser: fields => User.create(fields),
    updateUser: (key,fields) => User.findByIdAndUpdate(key,fields,{runValidators:true}),
    listPosts: owner => owner ? Post.find({user:owner}).sort({createdAt:-1}) : Post.find().populate("user","username displayName profilePic").sort({createdAt:-1}),
    getPost: key => Post.findById(key),
    createPost: fields => Post.create(fields),
    updatePost: (key,fields) => Post.findByIdAndUpdate(key,fields,{runValidators:true}),
    deletePost: key => Post.findByIdAndDelete(key),
    toggleLike: (key,user) => {
      const uid=new mongoose.Types.ObjectId(user);
      return Post.updateOne({_id:key},[{$set:{likes:{$cond:[{$in:[uid,{$ifNull:["$likes",[]]}]},{$filter:{input:"$likes",cond:{$ne:["$$this",uid]}}},{$concatArrays:[{$ifNull:["$likes",[]]},[uid]]}]}}}],{updatePipeline:true});
    }
  };
}
const validId = value => typeof value === "string" && /^[a-fA-F0-9]{24}$/.test(value);

//Middleware
app.get("/healthz", (_req, res) => res.status(store.healthy() ? 200 : 503)
  .json({status: store.healthy() ? "ok" : "unavailable"}));
// No shared Basic Auth credential: each visitor has a separate session and feed.
if (hostedDemo) app.use((_req,res,next)=>{res.set("Cache-Control","no-store");next();});
const authLimit = createRateLimiter({limit:15, windowMs:600000, maxKeys:1000, keyOf:req=>req.ip});
const writeLimit = createRateLimiter({limit:60, windowMs:600000, maxKeys:1000, keyOf:req=>String(req.session.userId)});
// Browser form requests must originate from this site, including avatar uploads.
app.use((req, res, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    let origin;
    try { origin = new URL(req.get("origin") || req.get("referer") || "").origin; } catch {}
    if (origin !== appOrigin && !(hostedDemo && req.path.startsWith("/api/portfolio/") && origin === "https://devblog-shayantan.vercel.app")) return res.status(403).send("Invalid request origin");
  }
  next();
});
app.use(express.urlencoded({extended: false, limit: "64kb"}));
app.use("/api/portfolio", express.json({limit:"64kb"}));
if (process.env.NODE_ENV === "test" && process.env.PORTFOLIO_TEST_FRONTEND === "1") app.use(express.static("frontend"));
app.use(express.static("public"));

app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: store.sessionStore,
  cookie: { maxAge: 1000 * 60 * 60 * 24, httpOnly: true, sameSite: "lax", secure: production }
}));

// Middleware to make currentUser available in all templates
app.use(async (req, res, next) => {
  if (req.session.userId) {
    try {
      const user = await store.getUser(req.session.userId);
      res.locals.currentUser = user;  // now available in EJS
    } catch (err) {
      console.log(err);
      res.locals.currentUser = null;
    }
  } else {
    res.locals.currentUser = null;
  }
  next();
});

function isLoggedIn(req, res, next) {
  if (!req.session.userId || !res.locals.currentUser) {
    return res.redirect("/login");
  }
  next();
}

//Set EJS
app.set("view engine", "ejs");

//Temporary in-memory storage
//let posts = [];

//Home route - show all posts
app.get("/", async (req, res) => {
  if (hostedDemo && !res.locals.currentUser) return res.redirect("/login");
  const posts = hostedDemo ? store.listDemoFeed(req.session.userId) : await store.listPosts();
  res.render("index", { posts });
});

//Show form to create new posts
app.get("/new", isLoggedIn, (req,res) => {
    res.render("new");
});

//Create new post
app.post("/posts", isLoggedIn, writeLimit, async (req, res) => {
  const { title, content } = req.body;
  if (!cleanText(title, 160) || !cleanText(content, 10000)) return res.status(400).send("Invalid post title or content");

  await store.createPost({
    title,
    content,
    user: req.session.userId
  });

  res.redirect("/");
});

// Show edit form
app.get("/edit/:id", isLoggedIn, async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).send("Post not found");
  const post = await store.getPost(req.params.id);
  if (!post) return res.status(404).send("Post not found");
  if (String(post.user) !== req.session.userId) {
    return res.status(403).send("Not authorized");
  }

  res.render("edit", { post });
});

// Update post
app.post("/edit/:id", isLoggedIn, writeLimit, async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).send("Post not found");
  const post = await store.getPost(req.params.id);
  if (!post) return res.status(404).send("Post not found");
  if (String(post.user) !== req.session.userId) {
    return res.status(403).send("Not authorized");
  }

  if (!cleanText(req.body.title, 160) || !cleanText(req.body.content, 10000)) return res.status(400).send("Invalid post title or content");
  await store.updatePost(req.params.id, {
    title: req.body.title,
    content: req.body.content
  });

  res.redirect("/");
});

// Delete post
app.post("/delete/:id", isLoggedIn, writeLimit, async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).send("Post not found");
  const post = await store.getPost(req.params.id);
  if (!post) return res.status(404).send("Post not found");
  if (String(post.user) !== req.session.userId) {
    return res.status(403).send("Not authorized");
  }

  await store.deletePost(req.params.id);

  res.redirect("/");
});

// Show register page
app.get("/register", (req, res) => {
  res.render("register");
});

// Handle registration
app.post("/register", authLimit, async (req, res) => {
  const { username, password } = req.body;

  if (!cleanUsername(username) || !validPassword(password)) return res.status(400).render("register",{error:"Username: 3–32 letters, digits, underscores or hyphens; password: 8–72 bytes."});
  const hashedPassword = await bcrypt.hash(password, 12);

  try {
    const newUser = await store.createUser({
  username,
  password: hashedPassword,
  displayName: username
});

    return startSession(req, res, newUser._id);
  } catch (err) {
    if (err.code === 11000) return res.status(409).render("register",{error:"This username is unavailable. Choose another."});
    throw err;
  }
});

// Show login page
app.get("/login", (req, res) => {
  res.render("login");
});

// Handle login
function startSession(req, res, userId, json = false) {
  return new Promise((resolve, reject) => req.session.regenerate(error => {
    if (error) return reject(error);
    req.session.userId = userId.toString();
    req.session.save(err => {
      if (err) return reject(err);
      if (json) res.json({user: safePortfolioUser(store.getUser(userId))});
      else res.redirect("/");
      resolve();
    });
  }));
}

app.post("/login", authLimit, async (req, res) => {
  const { username, password } = req.body;

  if (!cleanUsername(username) || !validPassword(password)) return res.status(401).render("login",{error:"Invalid credentials"});
  const user = await store.findUser(username);

  if (!user || (hostedDemo && user._id===store.sampleUserId)) {
    return res.status(401).render("login",{error:"Invalid credentials"});
  }

  const isMatch = await bcrypt.compare(password, user.password);

  if (!isMatch) {
    return res.status(401).render("login",{error:"Invalid credentials"});
  }

  return startSession(req, res, user._id);
});

// A fresh synthetic guest cannot see or modify another account's posts.
app.post("/demo", authLimit, async (req,res) => {
  if(!hostedDemo) return res.sendStatus(404);
  const username="guest_"+randomBytes(8).toString("hex");
  const user=await store.createUser({username, password:await bcrypt.hash(randomBytes(24).toString("hex"),12), displayName:"Guest writer"});
  return startSession(req,res,user._id);
});

//Log-out
app.post("/logout", (req, res, next) => {
  req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie("connect.sid");
    res.redirect("/login");
  });
});

// My own profile
app.get("/profile", isLoggedIn, async (req, res) => {
  const user = await store.getUser(req.session.userId);
  const posts = await store.listPosts(user._id);
  res.render("profile", { user, posts });
});

//toggle route
app.post("/like/:postId", isLoggedIn, writeLimit, async (req, res) => {
  if (!validId(req.params.postId)) return res.status(404).send("Post not found");
  const post = await store.getPost(req.params.postId);
  if (!post) return res.status(404).send("Post not found");

  const userId = req.session.userId;
  if(hostedDemo && String(post.user)!==userId && String(post.user)!==store.sampleUserId) return res.status(403).send("Not authorized");

  await store.toggleLike(req.params.postId, userId);

  res.redirect("/");
});

// Edit Profile page
app.get("/edit-profile", isLoggedIn, async (req, res) => {
    res.redirect("/profile#profile-settings");
});


// My Posts page
app.get("/my-posts", isLoggedIn, async (req, res) => {
    res.redirect("/profile#posts");
});

//update routes
app.post("/update-profile", isLoggedIn, writeLimit, async (req, res) => {

  const { displayName, username } = req.body;
  if (!cleanUsername(username) || !cleanText(displayName, 80)) return res.status(400).send("Invalid display name or username");

  const existingUser = await store.findUser(username);

  if (existingUser && existingUser._id.toString() !== req.session.userId) {
    return res.status(409).send("Username already taken");
  }

  await store.updateUser(req.session.userId, {
    displayName,
    username
  });

  res.redirect("/profile");

});

app.post("/update-avatar", isLoggedIn, writeLimit, (req,res,next) => avatarEnabled ? next() : res.status(503).send("Avatar uploads are not configured"), upload.single("avatar"), async (req, res) => {

  if (!req.file) return res.redirect("/profile");

  await store.updateUser(req.session.userId, {
    profilePic: req.file.path
  });

  res.redirect("/profile");

});

// Other user's profile
app.get("/profile/:username", isLoggedIn, async (req, res) => {
  const user = await store.findUser(req.params.username);
  if (!user || (hostedDemo && String(user._id)!==req.session.userId && String(user._id)!==store.sampleUserId)) return res.status(404).send("User not found");
  const posts = await store.listPosts(user._id);
  res.render("profile", { user, posts });
});

// JSON interface for the static portfolio frontend. Existing EJS routes remain available.
const safePortfolioUser = user => user && ({id: String(user._id), username: user.username, displayName: user.displayName});
const api = express.Router();
api.use((_req,res,next) => hostedDemo ? next() : res.sendStatus(404));
const authenticated = (req,res,next) => req.session.userId && res.locals.currentUser
  ? next() : res.status(401).json({error:"Please sign in."});
const bad = (res,status,error) => res.status(status).json({error});
api.get("/session", (_req,res) => res.json({user:safePortfolioUser(res.locals.currentUser)}));
api.post("/register", authLimit, async (req,res) => {
  const {username,password} = req.body || {};
  if (!cleanUsername(username) || !validPassword(password)) return bad(res,400,"Use a username of 3–32 letters, digits, underscores or hyphens and a password of 8–72 bytes.");
  try {
    const user = await store.createUser({username,password:await bcrypt.hash(password,12),displayName:username});
    return startSession(req,res,user._id,true);
  } catch (err) { if(err.code===11000) return bad(res,409,"Username unavailable."); throw err; }
});
api.post("/login", authLimit, async (req,res) => {
  const {username,password} = req.body || {};
  if(!cleanUsername(username)||!validPassword(password)) return bad(res,401,"Invalid credentials.");
  const user=await store.findUser(username);
  if(!user||user._id===store.sampleUserId||!await bcrypt.compare(password,user.password)) return bad(res,401,"Invalid credentials.");
  return startSession(req,res,user._id,true);
});
api.post("/guest", authLimit, async (req,res) => {
  const user=await store.createUser({username:"guest_"+randomBytes(8).toString("hex"),password:await bcrypt.hash(randomBytes(24).toString("hex"),12),displayName:"Guest writer"});
  return startSession(req,res,user._id,true);
});
api.post("/logout", authenticated, (req,res,next) => req.session.destroy(err => {
  if(err) return next(err); res.clearCookie("connect.sid"); res.json({ok:true});
}));
api.get("/feed", authenticated, (req,res) => {
  const id=req.session.userId;
  res.json({posts:store.listDemoFeed(id).map(p=>({id:p._id,title:p.title,content:p.content,createdAt:p.createdAt,author:safePortfolioUser(p.user),owned:p.user?._id===id,liked:p.likes.includes(id)}))});
});
const article = (req,res,next) => {
  const post=validId(req.params.id) && store.getPost(req.params.id);
  if(!post || (post.user!==req.session.userId && post.user!==store.sampleUserId)) return bad(res,404,"Article not found.");
  req.article=post; next();
};
const owner = (req,res,next) => req.article.user===req.session.userId ? next() : bad(res,403,"You can only change your own articles.");
const validArticle = (req,res,next) => {
  const {title,content}=req.body||{};
  if(!cleanText(title,160)||!cleanText(content,10000)) return bad(res,400,"Enter a title (maximum 160 characters) and article (maximum 10,000 characters).");
  req.articleFields={title:title.trim(),content:content.trim()}; next();
};
api.post("/posts",authenticated,writeLimit,validArticle,(req,res)=>{
  const post=store.createPost({...req.articleFields,user:req.session.userId}); res.status(201).json({id:post._id});
});
api.post("/posts/:id/edit",authenticated,writeLimit,article,owner,validArticle,(req,res)=>{
  store.updatePost(req.params.id,req.articleFields); res.json({ok:true});
});
api.post("/posts/:id/delete",authenticated,writeLimit,article,owner,(req,res)=>{
  store.deletePost(req.params.id); res.json({ok:true});
});
api.post("/posts/:id/like",authenticated,writeLimit,article,(req,res)=>{
  store.toggleLike(req.params.id,req.session.userId); res.json({ok:true});
});
api.post("/profile",authenticated,writeLimit,(req,res)=>{
  const {username,displayName}=req.body||{};
  if(!cleanUsername(username)||!cleanText(displayName,80)) return bad(res,400,"Enter a valid username and display name.");
  try {res.json({user:safePortfolioUser(store.updateUser(req.session.userId,{username,displayName:displayName.trim()}))});}
  catch(err){if(err.code===11000) return bad(res,409,"Username unavailable."); throw err;}
});
app.use("/api/portfolio",api);

app.use((_req, res) => res.status(404).send("Page not found"));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.status === 503) return res.status(503).send("Demo capacity reached");
  if (err instanceof multer.MulterError) return res.status(400).send("Invalid upload or file too large");
  if (err.code === 11000) return res.status(409).send("Username already taken");
  if (err.status === 413) return res.status(413).send("Request is too large");
  if (err.status === 400) return res.status(400).send("Invalid request");
  console.error("Request failed:", err.name);
  res.status(500).send("Something went wrong. Please try again.");
});

store.connect()
  .then(() => app.listen(port, "0.0.0.0", () => console.log(`Server running on port ${port}`)))
  .catch(() => { console.error("Could not initialize database"); process.exit(1); });

