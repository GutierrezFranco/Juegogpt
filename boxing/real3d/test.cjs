const assert=require('assert'),fs=require('fs'),path=require('path');
global.THREE=require('../../lib/three.min.js');require('./fighter.js');
const dir=path.join(__dirname,'assets'),m=JSON.parse(fs.readFileSync(path.join(dir,'fighter.json'))),asset=RealFighter.decode(m,Buffer.concat(m.parts.map(p=>fs.readFileSync(path.join(dir,p)))));
function sim(gap,block){let a=new RealFighter.Fighter(asset,0x990000,'a'),b=new RealFighter.Fighter(asset,0x334466,'b');a.group.position.z=gap/2;b.group.position.z=-gap/2;a.look(b);b.look(a);b.block=block;a.pose(0);b.pose(0);assert(a.strike('L'));let count=0;for(let i=0;i<30;i++){a.pose(1/60);b.pose(1/60);if(RealFighter.contact(a,b))count++;}return {count,hp:b.hp};}
assert.equal(m.bones.length,17);assert.equal(asset.geo.attributes.position.count,13380);console.log('Mesh: '+m.vertices+' vertices, '+m.indexes/3+' triangles, '+m.bones.length+' bones');
const near=sim(.78,false),far=sim(1.4,false),guard=sim(.78,true);assert(near.count===1&&near.hp<100);assert(far.count===0&&far.hp===100);assert(guard.count===1&&guard.hp>near.hp);console.log({near,far,guard});
