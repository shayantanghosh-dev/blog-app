require("dotenv").config();

const express = require("express");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const { CloudinaryStorage } = require("multer-storage-cloudinary");
const app = express();
const port = process.env.PORT || 3000;
const production = process.env.NODE_ENV === "production";
if (!process.env.MONGO_URL || !process.env.SESSION_SECRET ||
    (production && process.env.SESSION_SECRET.length < 32)) {
  throw new Error("Set MONGO_URL and SESSION_SECRET (at least 32 characters in production).");
}
const appOrigin = new URL(process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).origin;
if (production && !appOrigin.startsWith("https://")) {
  throw new Error("Set APP_ORIGIN to the public HTTPS URL.");
}
if (production) app.set("trust proxy", 1);
app.disable("x-powered-by");
const avatarEnabled = Boolean(process.env.CLOUD_NAME && process.env.CLOUD_API_KEY && process.env.CLOUD_API_SECRET);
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
const mongoose = require("mongoose");


//post schema
const postSchema = new mongoose.Schema({
  title: {type: String, required: true, maxlength: 160},
  content: {type: String, required: true, maxlength: 10000},
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User"
  },
  likes: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    }
  ]
}, { timestamps: true });
const Post = mongoose.model("Post", postSchema);

//user schema
const bcrypt = require("bcrypt");

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true
  },

  password: {
    type: String,
    required: true
  },

  displayName: {
    type: String,
    default: ""
  },

  profilePic: {
    type: String,
    default: "/default-avatar.png"
  }
});
const User = mongoose.model("User", userSchema);

//Middleware
app.get("/healthz", (_req, res) => res.status(mongoose.connection.readyState === 1 ? 200 : 503)
  .json({status: mongoose.connection.readyState === 1 ? "ok" : "unavailable"}));
// Browser form requests must originate from this site, including avatar uploads.
app.use((req, res, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    let origin;
    try { origin = new URL(req.get("origin") || req.get("referer") || "").origin; } catch {}
    if (origin !== appOrigin) return res.status(403).send("Invalid request origin");
  }
  next();
});
app.use(express.urlencoded({extended: false, limit: "64kb"}));
app.use(express.static("public"));

const session = require("express-session");
const MongoStore = require("connect-mongo").default;

app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: process.env.MONGO_URL
  }),
  cookie: { maxAge: 1000 * 60 * 60 * 24, httpOnly: true, sameSite: "lax", secure: production }
}));

// Middleware to make currentUser available in all templates
app.use(async (req, res, next) => {
  if (req.session.userId) {
    try {
      const user = await User.findById(req.session.userId);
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
  const posts = await Post.find().populate("user").sort({ createdAt: -1 });
  res.render("index", { posts });
});

//Show form to create new posts
app.get("/new", isLoggedIn, (req,res) => {
    res.render("new");
});

//Create new post
app.post("/posts", isLoggedIn, async (req, res) => {
  const { title, content } = req.body;
  if (!cleanText(title, 160) || !cleanText(content, 10000)) return res.status(400).send("Invalid post title or content");

  await Post.create({
    title,
    content,
    user: req.session.userId
  });

  res.redirect("/");
});

// Show edit form
app.get("/edit/:id", isLoggedIn, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Post not found");
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).send("Post not found");
  if (!post.user?.equals(req.session.userId)) {
    return res.status(403).send("Not authorized");
  }

  res.render("edit", { post });
});

// Update post
app.post("/edit/:id", isLoggedIn, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Post not found");
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).send("Post not found");
  if (!post.user?.equals(req.session.userId)) {
    return res.status(403).send("Not authorized");
  }

  if (!cleanText(req.body.title, 160) || !cleanText(req.body.content, 10000)) return res.status(400).send("Invalid post title or content");
  await Post.findByIdAndUpdate(req.params.id, {
    title: req.body.title,
    content: req.body.content
  });

  res.redirect("/");
});

// Delete post
app.post("/delete/:id", isLoggedIn, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).send("Post not found");
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).send("Post not found");
  if (!post.user?.equals(req.session.userId)) {
    return res.status(403).send("Not authorized");
  }

  await Post.findByIdAndDelete(req.params.id);

  res.redirect("/");
});

// Show register page
app.get("/register", (req, res) => {
  res.render("register");
});

// Handle registration
app.post("/register", async (req, res) => {
  const { username, password } = req.body;

  if (!cleanUsername(username) || !validPassword(password)) return res.status(400).send("Username: 3–32 letters, digits, underscores or hyphens; password: at least 8 characters, maximum 72 bytes.");
  const hashedPassword = await bcrypt.hash(password, 12);

  try {
    const newUser = await User.create({
  username,
  password: hashedPassword,
  displayName: username   // 👈 ADD THIS
});

    return startSession(req, res, newUser._id);
  } catch (err) {
    if (err.code === 11000) return res.status(409).send("Username already exists");
    throw err;
  }
});

// Show login page
app.get("/login", (req, res) => {
  res.render("login");
});

// Handle login
function startSession(req, res, userId) {
  return new Promise((resolve, reject) => req.session.regenerate(error => {
    if (error) return reject(error);
    req.session.userId = userId.toString();
    req.session.save(err => {
      if (err) return reject(err);
      res.redirect("/");
      resolve();
    });
  }));
}

app.post("/login", async (req, res) => {
  const { username, password } = req.body;

  if (typeof username !== "string" || typeof password !== "string") return res.status(400).send("Invalid credentials");
  const user = await User.findOne({ username });

  if (!user) {
    return res.status(401).send("Invalid credentials");
  }

  const isMatch = await bcrypt.compare(password, user.password);

  if (!isMatch) {
    return res.status(401).send("Invalid credentials");
  }

  return startSession(req, res, user._id);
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
  const user = await User.findById(req.session.userId);
  const posts = await Post.find({ user: user._id }).sort({ createdAt: -1 });
  res.render("profile", { user, posts });
});

//toggle route
app.post("/like/:postId", isLoggedIn, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.postId)) return res.status(404).send("Post not found");
  const post = await Post.findById(req.params.postId);
  if (!post) return res.status(404).send("Post not found");

  const userId = req.session.userId;

  const alreadyLiked = post.likes.includes(userId);

  if (alreadyLiked) {
    post.likes.pull(userId); // unlike
  } else {
    post.likes.push(userId); // like
  }

  await post.save();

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
app.post("/update-profile", isLoggedIn, async (req, res) => {

  const { displayName, username } = req.body;
  if (!cleanUsername(username) || !cleanText(displayName, 80)) return res.status(400).send("Invalid display name or username");

  const existingUser = await User.findOne({ username });

  if (existingUser && existingUser._id.toString() !== req.session.userId) {
    return res.status(409).send("Username already taken");
  }

  await User.findByIdAndUpdate(req.session.userId, {
    displayName,
    username
  });

  res.redirect("/profile");

});

app.post("/update-avatar", isLoggedIn, (req,res,next) => avatarEnabled ? next() : res.status(503).send("Avatar uploads are not configured"), upload.single("avatar"), async (req, res) => {

  if (!req.file) return res.redirect("/profile");

  await User.findByIdAndUpdate(req.session.userId, {
    profilePic: req.file.path
  });

  res.redirect("/profile");

});

// Other user's profile
app.get("/profile/:username", isLoggedIn, async (req, res) => {
  const user = await User.findOne({ username: req.params.username });
  if (!user) return res.status(404).send("User not found");
  const posts = await Post.find({ user: user._id }).sort({ createdAt: -1 });
  res.render("profile", { user, posts });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError) return res.status(400).send("Invalid upload or file too large");
  if (err.code === 11000) return res.status(409).send("Username already taken");
  console.error("Request failed:", err.name);
  res.status(500).send("Something went wrong. Please try again.");
});

mongoose.connect(process.env.MONGO_URL, {serverSelectionTimeoutMS: 15000})
  .then(() => app.listen(port, "0.0.0.0", () => console.log(`Server running on port ${port}`)))
  .catch(() => { console.error("Could not connect to MongoDB"); process.exit(1); });
