"use strict";
function createRateLimiter({limit, windowMs, maxKeys = 1000, keyOf, now = Date.now}) {
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(windowMs) || windowMs < 1 || !Number.isSafeInteger(maxKeys) || maxKeys < 1 || typeof keyOf !== "function") throw new TypeError("Invalid rate limit configuration");
  const entries = new Map();
  return (req, res, next) => {
    const time = now();
    for (const [key, entry] of entries) if (entry.until <= time) entries.delete(key);
    const key = keyOf(req);
    if (!entries.has(key) && entries.size >= maxKeys) {
      const retry = Math.max(1, Math.ceil((Math.min(...Array.from(entries.values(), entry=>entry.until)) - time)/1000));
      return res.set("Retry-After", String(retry)).status(429).send("Too many requests. Try again later.");
    }
    const entry = entries.get(key) || {count: 0, until: time + windowMs};
    if (entry.count >= limit) {
      return res.set("Retry-After", String(Math.max(1, Math.ceil((entry.until - time)/1000)))).status(429).send("Too many requests. Try again later.");
    }
    entry.count++;
    entries.set(key, entry);
    next();
  };
}
module.exports = { createRateLimiter };
