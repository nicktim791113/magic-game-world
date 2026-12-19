(() => {
  'use strict';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', {alpha:false});
  const status = document.getElementById('status');
  const home = document.querySelector('[data-world-home]');
  const sound = new KitchenSound();
  const soup = new KitchenMotion();
  const recipes = [
    {id:'corn',name:'皇家玉米濃湯',hot:true,liquid:'牛奶',color:'#ffcb43',guest:'princess'},
    {id:'apple',name:'蜜煮蘋果',hot:true,liquid:'蜂蜜水',color:'#f7a641',guest:'knight'},
    {id:'banana',name:'香蕉牛奶',liquid:'牛奶',color:'#ffeaa9',guest:'prince'},
    {id:'strawberry',name:'草莓優格',liquid:'優格',color:'#ffced4',guest:'wizard'},
    {id:'orange',name:'鮮榨柳橙汁',liquid:'柳橙汁',color:'#ffac1a',guest:'princess'},
    {id:'carrot',name:'田園蔬菜湯',hot:true,liquid:'高湯',color:'#e4842f',guest:'knight'}
  ];
  const names = {corn:'玉米',apple:'蘋果',banana:'香蕉',strawberry:'草莓',orange:'柳橙',
    carrot:'紅蘿蔔',tomato:'番茄',mushroom:'蘑菇'};
  const prep = {
    corn:['往下剝玉米葉','把玉米粒撥下來'], banana:['往下剝香蕉皮','把香蕉切成片'],
    apple:['把蘋果切小塊'], strawberry:['往上拔掉綠葉蒂','把草莓切小塊'], orange:['剝開柳橙皮','把柳橙分成瓣'],
    carrot:['把紅蘿蔔切片'],tomato:['把番茄切小塊'],mushroom:['把蘑菇切片']
  };
  const art = {};
  const assetNames = ['brand','room','bear','wink','wow','yum',
    'face-apple','face-tomato','face-banana','face-strawberry','face-carrot','face-mushroom','pot','bowl','jug','spoon',
    'board','basin','cob-0','cob-1','cob-2','cob-3','banana-peeled','princess','prince','knight','wizard',
    'bare-orange','bare-strawberry','top-strawberry','peel-orange','peel-banana',
    ...Object.keys(names),...Object.keys(names).map(id=>'cut-'+id),...recipes.map(r=>'dish-'+r.id)];
  const storageKey = 'kingdomKitchenStickers';
  function readStickers(){
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey));
      if (raw && typeof raw==='object' && !Array.isArray(raw)) return raw;
    } catch { /* Continue in memory when storage is disabled. */ }
    return {};
  }
  const stickers = readStickers();
  function count(id){
    const raw = stickers[id]?.count ?? stickers[id];
    return raw === true ? 1 : Number.isSafeInteger(raw) && raw>0 ? raw : 0;
  }
  let view;
  const s = {
    ready:false,mode:'menu',recipe:recipes[0],step:0,steps:[],clock:0,lastInput:0,entered:0,
    task:{},portions:[],placed:[],wash:0,prep:0,station:null,selected:null,hand:null,particles:[],
    transition:null, spoon:{x:0,y:0}, saved:true
  };
  const clamp = (x,lo=0,hi=1) => Math.max(lo,Math.min(hi,x));
  const dist = (p,b) => Math.hypot(p.x-b.x,p.y-b.y);
  const inside = (p,b,pad=0) => b && Math.abs(p.x-b.x-b.w/2)<=b.w/2+pad &&
    Math.abs(p.y-b.y-b.h/2)<=b.h/2+pad;
  const radius = (p,b) => Math.hypot((p.x-b.x)/b.rx,(p.y-b.y)/b.ry);
  const local = (p,b) => ({x:(p.x-b.x)/b.rx,y:(p.y-b.y)/b.ry});
  const direction = p => {
    const r = Math.max(1,Math.hypot(p.x,p.y)/.82);
    return {x:p.x/r,y:p.y/r};
  };
  function updateLayout(){
    const rect = canvas.getBoundingClientRect();
    const css = getComputedStyle(document.getElementById('safe'));
    const inset = Object.fromEntries(['Left','Right','Top','Bottom'].map(k=>[k.toLowerCase(),parseFloat(css['padding'+k])||0]));
    view = kitchenLayout(rect.width,rect.height,inset,s,recipes);
  }
  function cancel(){
    if (s.hand) {
      const {id} = s.hand;
      if(s.hand.food && s.mode==='prep')s.station.cancel();
      s.hand=null;
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    }
    soup.end();
  }
  function resize(){
    cancel();
    s.selected=null;
    s.particles=[];
    updateLayout();
    const dpr = Math.min(2,devicePixelRatio || 1);
    canvas.width = Math.round(view.width*dpr);
    canvas.height = Math.round(view.height*dpr);
    ctx.setTransform(canvas.width/view.width,0,0,canvas.height/view.height,0,0);
    draw();
  }
  function order(recipe) {
    s.recipe=recipe;
    const items = recipe.id==='carrot'?['carrot','tomato','mushroom']:[recipe.id];
    s.portions = items.length===3?items:Array(3).fill(recipe.id);
    s.steps=items.flatMap(kind=>[
      {mode:'wash',kind,title:'搓一搓，洗乾淨',detail:'用手指搓洗'+names[kind]},
      ...prep[kind].map((title,index)=>({mode:'prep',kind,title,index,
        peel:index===0 && prep[kind].length===2,detail:(index===0&&kind==='strawberry'?'往上拉':index===0&&prep[kind].length===2?'從上往下拉':kind==='corn'||kind==='orange'?'用手指撥開':'沿著虛線滑動')+'，也可以點一下'}))
    ]);
    const target = recipe.hot?'鍋':'碗';
    s.steps.push(
      {mode:'cook',title:'把食材放進'+target+'裡',detail:'拖進'+target+'裡，或點食材再點'+target},
      recipe.id==='orange' ? {mode:'pour',title:'擠出柳橙汁',detail:'把柳橙移到碗口'} :
        {mode:'pour',title:'倒入'+recipe.liquid,detail:'把小壺移到'+target+'口'},
      {mode:'stir',title:recipe.id==='orange'?'繞圈壓出果汁':recipe.id==='banana'?'繞圈拌成香蕉奶':'畫圈圈，拌一拌',detail:'在'+target+'裡慢慢畫圈'},
      {mode:'ladle',title:recipe.hot?'舀一匙，裝進碗裡':'舀一匙，準備裝盤',detail:'把木匙移到小碗'},
      {mode:'serve',title:'上菜囉！',detail:'把料理送到金色餐墊'},
      {mode:'reward',title:'小主廚，真好吃！'}
    );
    s.step=0;
    s.placed=[];
    s.prep=s.wash=0;
    soup.reset();
    enter({mode:'order',title:recipe.name});
  }
  function enter(task){
    cancel();
    s.transition=null;
    s.mode=task.mode;
    s.task=task;
    s.selected=null;
    s.entered=s.lastInput=s.clock;
    s.station=null;
    if(s.mode==='wash'){
      s.wash=0;
      s.station=new KitchenRinse(art[task.kind],task.kind);
    }
    if(s.mode==='prep'){
      s.prep=0;
      s.station=new KitchenPrep(art,task);
    }
    if (s.mode==='stir') s.spoon={x:.22,y:.05};
    if (s.mode==='reward') {
      const id=s.recipe.id;
      const old=stickers[id];
      stickers[id]={...(typeof old==='object'?old:{}),count:count(id)+1};
      try {localStorage.setItem(storageKey,JSON.stringify(stickers));}
      catch {s.saved=false;}
    }
    updateLayout();
    status.textContent=task.title||'選一道料理';
    const cue={order:'welcome',wash:'wash',book:'book',reward:'reward',cook:s.recipe.hot?'pot':'bowl',
      pour:s.recipe.id==='orange'?'juice':'pour',stir:'stir',ladle:'ladle',serve:'serve',
      prep:task.peel?({corn:'leaf',strawberry:'berry'})[task.kind]||'peel':
        ['orange','corn'].includes(task.kind)?task.kind:'slice'};
    sound.speak(cue[s.mode]);
    if (s.mode==='reward') {
      sound.effect('reward');
      burst({x:view.cx,y:view.cy},'star',35);
    }
  }
  function next(){enter(s.steps[s.step++]);}
  function burst(p,type,n=8){
    const u=view.u;
    for (let i=0;i<n;i++){
      const a=Math.random()*2*Math.PI, speed=u*(.5+Math.random()*2.4);
      const gain=type==='star'?2:1;
      s.particles.push({x:p.x,y:p.y,vx:Math.cos(a)*speed*gain,vy:(Math.sin(a)*speed-u)*gain,
        size:u*(.07+Math.random()*.1),age:0,life:(.38+Math.random()*.24)*gain,type});
    }
  }
  // All animations use the game clock. Their endpoints are re-projected after resize.
  function transition(type,time,info={}){
    s.transition={type,time,age:0,...info};
    s.selected=null;
    cancel();
  }
  function finishAction(a){
    s.transition=null;
    if (a.type==='return') return;
    if (a.type==='drop'){
      const p=view.t.pieces.find(p=>p.id===a.id), pot=view.t.pot;
      s.placed.push(a.id);
      const quantity=p.kind==='corn'?5:3;
      for (let i=0;i<quantity;i++){
        const angle=2*Math.PI*i/quantity;
        soup.add(p.id*10+i,a.landing.x+.15*Math.cos(angle),a.landing.y+.15*Math.sin(angle),p.kind);
      }
      burst({x:pot.x+a.landing.x*pot.rx,y:pot.y+a.landing.y*pot.ry},'glint');
      sound.effect('drop');
      if (s.placed.length<3){updateLayout();return;}
    } else sound.effect('success');
    next();
  }
  function clean(p,previous,tap=false){
    const food=view.t.food;
    const pos=q=>({x:(q.x-food.x)/food.rx,y:(q.y-food.y)/food.rx});
    const before=s.wash;
    s.wash=s.station.rub(pos(p),pos(previous),tap,s.clock);
    if(s.clock-(s.bubbled||0)>.09){
      burst(p,'bubble',2);
      s.bubbled=s.clock;
    }
    sound.effect('wash',tap?.78:clamp(.46+(s.wash-before)*3,.46,.95));
    if(s.wash===1)transition('finish',.86);
  }
  function portion(){
    s.prep=s.station.commit();
    const {peel,kind}=s.task;
    const soundName=peel?'peel':kind==='corn'?'pluck':kind==='orange'?'peel':'cut';
    sound.effect(soundName);
    // Allow the last blade to release even after three rapid taps.
    if(s.prep===1)transition('finish',s.station.finishTime());
  }
  function mixed(){
    sound.effect('stir');
    if (soup.progress>=.9999) transition('mix',.78);
  }
  function press(button){
    if (button==='muteButton') {sound.toggleMute();return;}
    if (button==='voiceButton') {sound.toggleVoice();return;}
    if (button==='bgmButton') {sound.toggleBgm();return;}
    sound.effect('tap');
    if (button==='backButton'){
      if (s.mode==='menu') {if (location.protocol!=='file:') home.click();}
      else enter({mode:'menu'});
    } else if (button==='stickerBookButton') enter({mode:'book',title:'我的貼紙簿'});
    else if (button==='againButton') enter({mode:'menu'});
    else if (button==='orderButton') next();
    else if (button==='assistButton') {soup.assist();mixed();}
    else order(recipes.find(r=>r.id===button));
  }
  function getPoint(e){
    const r=canvas.getBoundingClientRect();
    return {x:(e.clientX-r.left)*view.width/r.width,y:(e.clientY-r.top)*view.height/r.height};
  }
  function pick(p,t){
    if (s.mode==='cook'){
      return t.pieces.filter(b=>!b.placed && dist(b,p)<Math.max(27,b.r*1.19))
        .sort((a,b)=>dist(a,p)-dist(b,p))[0];
    }
    if (s.mode==='ladle' && radius(p,t.pot)<1.28) return t.source;
    if (t.source && dist(p,t.source)<=Math.max(30,t.source.r*1.22)) return t.source;
  }
  function dropPoint(p,hand){
    const b=view.t.target;
    const visual={x:p.x,y:p.y-hand.lift};
    const pos=radius(p,b)<radius(visual,b)?p:visual;
    if (radius(pos,b)<=1.2 || Math.hypot((pos.x-b.x)/(b.rx+12),(pos.y-b.y)/(b.ry+14))<=1)
      return direction(local(pos,b));
  }
  function complete(hand,p){
    const pos=dropPoint(p,hand);
    const info={id:hand.item.id,from:{x:p.x/view.width,y:(p.y-hand.lift)/view.height},landing:pos};
    if (!pos){
      sound.effect('oops');
      transition('return',.28,info);
      return;
    }
    if (s.mode==='pour') sound.effect('pour');
    transition(s.mode==='cook'?'drop':s.mode, {cook:.25,pour:1.14,ladle:.94,serve:.86}[s.mode],info);
  }
  function down(e){
    if (!s.ready || s.hand || s.transition || !e.isPrimary || e.button!==0) return;
    e.preventDefault();
    sound.unlock();
    const p=getPoint(e),t=view.t;
    const h=s.hand={id:e.pointerId,start:p,p,travel:0,stamp:e.timeStamp,lift:0};
    s.lastInput=s.clock;
    canvas.setPointerCapture(e.pointerId);
    for (const key of Object.keys(t).filter(k=>k.endsWith('Button'))){
      if (inside(p,t[key],2)) {h.button=key;h.bounds=t[key];return;}
    }
    if (s.mode==='menu'){
      const card=t.recipeButtons.find(b=>inside(p,b));
      if (card) {h.button=card.id;h.bounds=card;}
    } else if (t.food && radius(p,t.food)<1.28){
      h.food=true;
    } else if (s.mode==='stir' && radius(p,t.pot)<1.52){
      h.stir=true;
      const loc=local(p,t.pot);
      soup.begin(loc.x,loc.y);
      s.spoon=direction(loc);
    } else if (t.target){
      h.item=pick(p,t);
      if (h.item){
        sound.effect('pick');
        s.selected=null;
        h.lift=Math.min(46,view.u*.66,h.item.r*.75);
        h.grip={x:h.item.x-p.x,y:h.item.y-p.y};
      } else if (s.selected && dropPoint(p,h)) h.deposit=true;
      else s.selected=null;
    }
  }
  function move(e){
    const h=s.hand;
    if (!h || h.id!==e.pointerId) return;
    const p=getPoint(e),d=dist(p,h.p),t=view.t,dt=(e.timeStamp-h.stamp)/1000;
    if (!d) return;
    const old=h.p;
    h.p=p; h.travel+=d; h.stamp=e.timeStamp; s.lastInput=s.clock;
    if(h.food){
      const food=t.food;
      if(s.mode==='wash'){
        if(radius(p,food)<1.3 && radius(old,food)<1.45)clean(p,old);
      }else if(!h.worked){
        const dx=(p.x-h.start.x)/food.rx,dy=(p.y-h.start.y)/food.ry;
        if(s.station.drag(dx,dy)){
          h.worked=true;portion();
        }
      }
    } else if (h.stir){
      const loc=local(p,t.pot);
      soup.move(loc.x,loc.y,dt);
      s.spoon=direction(loc);
      mixed();
    } else if (h.item) h.over=!!dropPoint(p,h);
  }
  function up(e){
    const h=s.hand;
    if (!h || h.id!==e.pointerId) return;
    const p=getPoint(e);
    sound.unlock();
    if (h.stir || h.food) move(e);
    if (s.transition) return;
    cancel();
    s.lastInput=s.clock;
    if (h.button && inside(p,h.bounds,5)) press(h.button);
    else if(h.food && !h.worked && radius(p,view.t.food)<1.35 && h.travel<14){
      if(s.mode==='wash')clean(p,p,true);else portion();
    }
    else if (h.item){
      if (dist(p,h.start)<12 && h.travel<28) s.selected=h.item;
      else complete(h,p);
    } else if (h.deposit && s.selected && dropPoint(p,h)){
      const item=s.selected;
      complete({...h,item,lift:0},p);
      s.transition.from={x:item.x/view.width,y:item.y/view.height};
      s.transition.time+=.17;
    }
  }
  function tick(dt){
    if (!s.ready) return;
    s.clock+=dt;
    soup.update(dt);
    s.station?.update(dt);
    for (const p of s.particles){
      p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
      p.vy+=(p.type==='bubble'?-1.3:6.4)*view.u*dt;
    }
    s.particles=s.particles.filter(p=>p.age<p.life);
    const a=s.transition;
    if (a && (a.age+=dt)>=a.time) finishAction(a);
  }
  function draw(){
    if (s.ready) kitchenRender(ctx,art,view,s,soup,sound,recipes,count);
  }
  window.render_game_to_text=()=>JSON.stringify({
    ready:s.ready,mode:s.mode,recipe:s.recipe.id,ingredient:s.task.kind||s.recipe.id,
    step:s.step,pending:!!s.transition,progress:{wash:s.wash,prep:s.prep,stir:soup.progress},
    prepState:s.mode==='prep'?{shown:s.station.shown,total:s.station.count,pull:s.station.pull,steps:s.station.steps}:null,
    collection:recipes.map(({id})=>({id,count:count(id)})),
    soup:{velocity:soup.velocity,pieces:soup.pieces},selected:s.selected?.id||!!s.selected,
    coordinates:'CSS px, origin top left, x right, y down. Soup pieces use unit ellipse.',
    interactiveTargets:view.t
  });
  window.advanceTime=ms=>{
    for (let left=ms/1000;left>0;left-=1/60) tick(Math.min(left,1/60));
    draw();
  };
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',down);
  canvas.addEventListener('pointermove',move);
  canvas.addEventListener('pointerup',up);
  for (const name of ['pointercancel','lostpointercapture']) canvas.addEventListener(name,e=>{
    if (s.hand?.id===e.pointerId) cancel();
  });
  window.addEventListener('blur',cancel);
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',cancel);
  resize();
  if ('serviceWorker' in navigator && location.protocol!=='file:') navigator.serviceWorker.register('./sw.js')
    .catch(()=>{ /* The online trial also works without installation. */ });
  Promise.all(assetNames.map(async key=>{
    const img=art[key]=new Image();
    img.src='./assets/royal/'+key+'.webp';
    await img.decode();
  })).then(()=>{
    status.className='live';
    s.ready=true;
    enter({mode:'menu'});
    let last=performance.now();
    function frame(now){
      tick(clamp((now-last)/1000,0,.08));last=now;draw();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }).catch(err=>{status.className='';status.textContent='廚房還沒準備好，請重新整理。';console.error(err);});
})();
