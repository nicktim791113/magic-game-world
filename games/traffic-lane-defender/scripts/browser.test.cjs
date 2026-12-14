'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = process.argv[2] || 'http://127.0.0.1:4196/magic-game-world/games/traffic-lane-defender/';
const out = process.argv[3] || 'test-results/traffic-browser';
const home = new URL('../../',url).href;
const errors = [];
fs.mkdirSync(out,{recursive:true});
const result = {errors};
const state = page => page.evaluate(()=>JSON.parse(window.render_game_to_text()));
const shot = (page,name) => page.screenshot({path:path.join(out,name+'.png')});
function watch(page) {
  page.setDefaultTimeout(9000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('response',r=>{ if (r.status() >= 400) errors.push(r.url()+' '+r.status()); });
}
async function waitWorker(page,scope) {
  await page.waitForFunction(scope=>navigator.serviceWorker.controller?.scriptURL.startsWith(scope),scope);
  await page.waitForFunction(async scope=>(await navigator.serviceWorker.ready).scope===scope,scope);
}
async function desktop(browser) {
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  watch(page);
  // Use a repeatable traffic seed only during game creation.
  await page.addInitScript(()=>{
    document.addEventListener('click',e=>{
      if (!e.target.closest('#startBtn,#restartBtn')) return;
      const stamp=Date.now;
      Date.now=()=>8;
      setTimeout(()=>{Date.now=stamp;},0);
    },true);
  });
  await page.goto(home);
  await waitWorker(page,home);
  await page.evaluate(()=>localStorage.setItem('trafficLaneDefenderBestScore','822'));
  const link = 'a[href*="games/traffic-lane-defender/"]';
  await page.click(link);
  await page.waitForURL(url);
  await waitWorker(page,url);
  await page.waitForFunction(()=>window.render_game_to_text);
  assert.equal((await state(page)).bestScore,822);
  result.precache=await page.evaluate(async()=> {
    const name=(await caches.keys()).find(k=>k.includes('traffic-lane-defender'));
    return {name, files:(await (await caches.open(name)).keys()).length};
  });
  assert.ok(result.precache.files>=36);
  await page.click('#helpBtn'); assert.ok(await page.locator('#help').isVisible());
  await page.keyboard.press('Escape');
  await page.click('#volumeBtn');
  await page.click('[data-music="classic"]');
  await page.waitForFunction(()=>JSON.parse(render_game_to_text()).audio.classicLoaded);
  await page.click('#soundTestBtn');
  assert.ok((await state(page)).audio.testing);
  await page.click('#muteBtn');
  assert.equal((await state(page)).audio.testing,false);
  await page.locator('#musicVolumeSlider').press('Home');
  await page.keyboard.press('Escape');
  await page.reload();
  await page.waitForFunction(()=>window.render_game_to_text);
  const s=await state(page);
  assert.ok(s.audio.muted && s.volume.music===0 && s.audio.musicMode==='classic');
  await page.keyboard.press('m');
  await page.click('#volumeBtn');
  await page.click('[data-music="adaptive"]');
  await page.locator('#musicVolumeSlider').press('ArrowRight');
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).obstacleChallenge.menuChecked,false);
  await page.click('[data-route-mode="1"]');
  await page.check('#obstacleChallengeToggle');
  await page.locator('#speedSlider').press('Home');
  await page.click('#startBtn');
  await page.waitForFunction(()=>JSON.parse(render_game_to_text()).time>.1);
  assert.equal((await state(page)).routeMode.laneCount,3);
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(()=>JSON.parse(render_game_to_text()).cars[0].parkedOnShoulder);
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(()=>{const c=JSON.parse(render_game_to_text()).cars[0];return !c.changingLane&&c.laneIndex===0});
  await page.keyboard.press('Space');
  await page.waitForTimeout(120);
  await page.keyboard.press('p');
  const paused=await state(page);
  await page.keyboard.press('ArrowDown');
  await page.evaluate(()=>advanceTime(1200));
  assert.equal(paused.time,(await state(page)).time);
  assert.ok(paused.audio.paused && paused.state==='paused');
  assert.deepEqual((await state(page)).cars,paused.cars);
  await page.click('#resumeBtn');
  await page.evaluate(()=>advanceTime(2900));
  const box=await page.locator('canvas').boundingBox();
  const car=(await state(page)).cars[0];
  const x=box.x+car.x*box.width/1440,y=box.y+car.y*box.height/810;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x,y+110,{steps:4});
  await page.mouse.up();
  assert.equal((await state(page)).cars[0].laneIndex,1);
  await page.keyboard.press('Tab');
  assert.notEqual((await state(page)).selectedCarId,car.id);
  await page.evaluate(()=>{for(let i=0;i<65&&!JSON.parse(render_game_to_text()).obstacles.length;i++) advanceTime(100)});
  await page.keyboard.press('e');
  assert.equal((await state(page)).obstacleClearCount,1);
  await page.click('#endGameBtn');
  assert.equal((await state(page)).endReason,'manual');
  await page.click('#restartBtn');
  await page.evaluate(()=>advanceTime(90000));
  const over=await state(page);
  assert.equal(over.state,'gameover');
  assert.ok(['head-on','side','rear-end'].includes(over.endReason));
  await page.waitForTimeout(260);
  await shot(page,'result');
  await page.click('#backToMenuBtn');
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForFunction(()=>window.render_game_to_text);
  await page.click('#startBtn');
  await page.waitForFunction(()=>JSON.parse(render_game_to_text()).vehicleSoundBuffersLoaded===10);
  const offline=await state(page);
  assert.ok(offline.state==='playing' && offline.vehicleSoundLoadFailures.length===0);
  await page.click('#pauseBtn');
  await page.click('#pauseEnd');
  await page.click('#backToMenuBtn');
  await page.click('[data-world-home]');
  await page.waitForURL(home);
  await page.click(link);
  await page.waitForURL(url);
  await page.click('#startBtn');
  await page.waitForFunction(()=>JSON.parse(render_game_to_text()).time>.4);
  result.desktop={mouse:true,keys:true,pausedTime:paused.time,manualEnd:true,crash:over.endReason,save:true,classic:true,offlineWavs:offline.vehicleSoundBuffersLoaded,offlineRoundTrip:true};
  console.log('desktop',result.desktop);
  await page.close();
}
async function mobile(browser) {
  const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
  watch(page);
  await page.goto(url);
  await page.tap('[data-route-mode="3"]');
  await page.tap('#startBtn');
  await page.waitForFunction(()=>JSON.parse(render_game_to_text()).time>.4);
  const box=await page.locator('canvas').boundingBox();
  const c=(await state(page)).cars[0];
  const x=box.x+c.x*box.width/1440, y=box.y+c.y*box.height/810;
  const session=await page.context().newCDPSession(page);
  for (const [type,dy] of [['touchStart',0],['touchMove',24],['touchMove',68],['touchEnd',68]]) {
    await session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:y+dy}]});
  }
  await page.waitForTimeout(400);
  assert.equal((await state(page)).cars[0].laneIndex,1);
  await page.tap('#brakeBtn');
  await shot(page,'mobile-run');
  await page.setViewportSize({width:844,height:390});
  await page.waitForTimeout(250);
  await shot(page,'mobile-wide');
  await page.tap('#pauseBtn');
  assert.equal((await state(page)).state,'paused');
  assert.equal(await page.locator('#course').evaluate(node=>node.inert),true);
  await page.tap('#resumeBtn');
  await page.tap('#endGameBtn');
  await page.tap('#backToMenuBtn');
  result.mobile={swipeOneLane:true,pause:true,resume:true,rotate:true};
  console.log('mobile',result.mobile);
  await page.close();
}
async function clocks(browser){
  let reference;
  result.fps=[];
  for (const rate of [30,60,90,120,144]) {
    const page=await browser.newPage({viewport:{width:960,height:540}});
    watch(page);
    await page.addInitScript(()=>{
      let queue=[];
      window.requestAnimationFrame=cb=>queue.push(cb);
      window.frameAt=t=>{const batch=queue; queue=[];for(const cb of batch)cb(t);};
    });
    await page.goto(url);
    const snapshot=await page.evaluate(rate=>{
      const now=Date.now;
      Date.now=()=>85;
      document.querySelector('[data-route-mode="2"]').click();
      document.querySelector('#startBtn').click();
      Date.now=now;
      for(let i=0;i<=rate*5;i++){
        frameAt(1000+i*1000/rate);
        if(i===rate) window.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown'}));
        if(i===rate*2) window.dispatchEvent(new KeyboardEvent('keydown',{key:' '}));
      }
      const {time,score,cars,warnings,stats}=JSON.parse(render_game_to_text());
      frameAt(7600);
      if(JSON.parse(render_game_to_text()).state!=='paused') throw Error('stall not paused');
      return {time,score,cars,warnings,stats};
    },rate);
    assert.equal(snapshot.time,5);
    if(reference) assert.deepEqual(snapshot,reference);
    reference=snapshot;
    result.fps.push(rate);
    await page.close();
  }
  console.log('clock',result.fps);
}
(async()=>{
  const browser=await chromium.launch({headless:true});
  result.browser=browser.version();
  try {
    await desktop(browser);
    await mobile(browser);
    await clocks(browser);
    assert.deepEqual(errors,[]);
    result.ok=true;
  } finally {
    fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(result,null,2));
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
