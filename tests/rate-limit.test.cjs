const test = require("node:test");
const assert = require("node:assert/strict");
const { createRateLimiter } = require("../lib/rate-limit");
test("rate limiter bounds attempts, isolates keys, returns retry time and expires entries", () => {
  let clock = 1000;
  const middleware = createRateLimiter({limit:2,windowMs:10000,maxKeys:2,keyOf:req=>req.ip,now:()=>clock});
  function hit(ip) {
    const result = {status:200,headers:{}};
    const res = {set(k,v){result.headers[k]=v;return this;},status(n){result.status=n;return this;},send(){return this;}};
    middleware({ip},res,()=>{});
    return result;
  }
  assert.equal(hit("a").status,200);
  assert.equal(hit("a").status,200);
  assert.equal(hit("a").status,429);
  assert.equal(hit("a").headers["Retry-After"],"10");
  assert.equal(hit("b").status,200);
  assert.equal(hit("c").status,429);
  clock+=10000;
  assert.equal(hit("c").status,200);
  assert.equal(hit("a").status,200);
});
test("invalid limiter configuration fails closed", () => {
  assert.throws(()=>createRateLimiter({limit:0,windowMs:10,keyOf:req=>req.ip}), TypeError);
});
