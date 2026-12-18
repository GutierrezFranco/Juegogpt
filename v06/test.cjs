const assert=require('node:assert/strict'),g=require('./geo.js');const b=g.bounds();
assert.equal(g.decode(128,0,0),0);assert.equal(g.decode(130,1,128),513.5);
for(const [lat,lon] of [[-31.31,-64.20833],[-31.42,-64.19],[-31.37,-64.48]]){const p=g.point(lat,lon),r=g.inverse(p.x,p.z);assert(Math.abs(r.lat-lat)<1e-9);assert(Math.abs(r.lon-lon)<1e-9);}
assert(b.tileSize>8000&&b.tileSize<9000);
g.installTestData((x,z)=>490+x*.002+z*.003);
assert.equal(g.height(0,-1020),0);assert.equal(g.height(30,-2670),0);assert(Math.abs(g.height(10000,-1020)-20)<.001);
const seam=(Math.floor(b.ox)+1-b.ox)*b.tileSize;assert(Math.abs(g.height(seam-.01,12000)-g.height(seam+.01,12000))<.01);
global.FlightGeo=g;const p=require('./physics.js');let s=p.initial('runway');assert(s.ground&&s.agl>2);assert.equal(p.requestGear(s),false);assert.equal(p.terrain(10000,-1020),g.height(10000,-1020));
let low=p.initial('low');assert(Math.abs(low.v*3.6-1000)<1e-6);
console.log('PASS projection, Terrarium decoding, tile seams, runway, shared collision and initial velocity (synthetic data only)');
