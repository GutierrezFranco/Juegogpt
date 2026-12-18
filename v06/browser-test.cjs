const {chromium}=require('playwright');
(async()=>{const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});try{
const page=await browser.newPage({viewport:{width:1280,height:720}});page.on('pageerror',e=>console.log('PAGE ERROR',e.message));page.on('console',msg=>{if(msg.type()==='error')console.log('BROWSER',msg.text());});
await page.goto('http://localhost:8000/v06/',{waitUntil:'domcontentloaded'});
await page.waitForFunction(()=>window.__flight?.getState(),{},{timeout:180000});
await page.waitForFunction(()=>/imágenes [1-9]/.test(document.getElementById('geo-status').textContent),{},{timeout:90000});
await page.click('#scenic');await page.waitForTimeout(2500);
await page.screenshot({path:'v06-check.png'});const state=await page.evaluate(()=>({crash:__flight.getState().crash,status:document.getElementById('geo-status').textContent,triangles:__flight.scene.renderer.info.render.triangles}));
console.log(state);if(state.crash||state.triangles<1000)throw Error('Simulation not rendering');}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
