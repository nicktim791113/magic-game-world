// Rendering consumes the layout's exact touch geometry. No separate design resolution.
window.kitchenRender = function (c,art,v,s,soup,sound,recipes,count) {
  const {min,max,PI,sin,cos,abs} = Math;
  const {width,height,left,top,w,h,cx,cy,u,seam,workH,size,edge,tall,t,bottom} = v;
  const {mode,recipe,clock,hand,selected,task} = s;
  const grid = mode==='menu' || mode==='book';
  const a=s.transition, k=a?min(1,a.age/a.time):0;
  const tau=2*PI, pulse=sin(clock*3), idle=clock-s.lastInput;
  const amber='#824113', blue='#204fa5', gold='#f4ae24', ivory='#fff8dc';
  const middle = b=>({x:b.x+b.w/2,y:b.y+b.h/2});
  const mix = (x,y,f)=>x+(y-x)*f;
  function ellipse(x,y,rx,ry,fill,line,lw=2){
    c.beginPath(); c.ellipse(x,y,rx,ry,0,0,tau);
    if (fill){c.fillStyle=fill;c.fill();}
    if (line){c.strokeStyle=line;c.lineWidth=lw;c.stroke();}
  }
  function round(x,y,w,h,r,fill,line,lw=2){
    c.beginPath(); c.roundRect(x,y,w,h,r);
    if (fill){c.fillStyle=fill;c.fill();}
    if (line){c.strokeStyle=line;c.lineWidth=lw;c.stroke();}
  }
  function gradient(y,h,from,to){
    const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,from);g.addColorStop(1,to);return g;
  }
  function label(str,x,y,sz,color,maxW,stroke){
    c.font='900 '+Math.round(sz)+'px "Arial Rounded MT Bold","Microsoft JhengHei","PingFang TC",system-ui,sans-serif';
    c.textAlign='center';c.textBaseline='middle';
    if (stroke){c.strokeStyle=stroke;c.lineWidth=sz*.15;c.strokeText(str,x,y,maxW);}
    c.fillStyle=color;c.fillText(str,x,y,maxW);
  }
  function artAt(key,x,y,bw,bh,angle=0,alpha=1){
    const img=art[key], r=min(bw/img.width,bh/img.height);
    const dw=r*img.width,dh=r*img.height;
    c.save();c.translate(x,y);c.rotate(angle);c.globalAlpha*=alpha;
    c.drawImage(img,-dw/2,-dh/2,dw,dh);c.restore();
  }
  function shadow(x,y,rx,ry,opacity=.31){
    c.save();c.translate(x,y);c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,.16,0,0,1);
    g.addColorStop(0,'rgba(84,32,2,'+opacity+')');g.addColorStop(1,'rgba(88,28,0,0)');
    ellipse(0,0,1,1,g);c.restore();
  }
  function star(x,y,r,color,points=4,rotation=0){
    c.save();c.translate(x,y);c.rotate(rotation);c.beginPath();
    for(let i=0;i<points*2;i++){
      const dist=i%2?r*(points===4?.32:.52):r;
      c.lineTo(sin(i*PI/points)*dist,-cos(i*PI/points)*dist);
    }
    c.closePath();c.fillStyle=color;c.fill();c.restore();
  }
  function panel(x,y,bw,bh,theme='cream',pressed=false){
    const [face,base,side,border]={
      cream:['#fffef0','#ffe5ad','#b75d19','#ffcc5c'],
      blue:['#4184da','#113a94','#082660','#ffd162'],
      green:['#9ed941','#399942','#1b6637','#ffdf79']
    }[theme];
    const depth=bh*.083;
    if(pressed)y+=depth;
    round(x-bw/2,y-bh/2+(pressed?0:depth),bw,bh,bh*.5,side);
    round(x-bw/2,y-bh/2,bw,bh,bh*.5,gradient(y-bh/2,bh,face,base),border,max(1.3,bh*.045));
    c.save();c.globalAlpha=.61;
    round(x-bw/2+bh*.048,y-bh/2+bh*.048,bw-bh*.096,bh*.904,bh*.5,null,'#fff',bh*.025);c.restore();
  }
  function pill(key,title,theme='blue'){
    const b=t[key],p=middle(b),pressed=hand?.button===key;
    panel(p.x,p.y,b.w,b.h,theme,pressed);
    label(title,p.x,p.y+b.h*(pressed?.095:.015),b.h*.46,'white',b.w*.84,theme==='blue'?'#123985':'#267536');
  }
  function icon(key,type,off){
    const b=t[key],p=middle(b),pressed=hand?.button===key;
    panel(p.x,p.y,b.w,b.h,'cream',pressed);
    c.save();c.translate(p.x,p.y+(pressed?size*.083:0));c.scale(size/48,size/48);
    c.fillStyle=c.strokeStyle=off?'#ab8358':amber;c.lineWidth=3.7;
    const path=(d,stroke=false)=>stroke?c.stroke(new Path2D(d)):c.fill(new Path2D(d));
    if(type==='home') {
      path('M-13 0L0 -12L13 0 M-9 -2V10H-3V3H3V10H9V-2',true);
      path('M-9 -2L0 -10L9 -2V9H4V2H-4V9H-9Z');
    }
    if(type==='back') path('M-3 -10L-13 0L-3 10 M-12 0H3Q12 0 12 10',true);
    if(type==='sound'){
      path('M-13 -5H-8L0 -12V12L-8 5H-13Z');
      path('M5 -6Q11 0 5 6 M10 -10Q20 0 10 10',true);
    }
    if(type==='music'){
      path('M-6 7V-8L10 -12V4 M-6 -4L10 -8',true);
      ellipse(-10,8,6,5,c.fillStyle);ellipse(6,5,6,5,c.fillStyle);
    }
    if(off){c.strokeStyle=ivory;c.lineWidth=6;path('M-12 -12L12 12',true);
      c.strokeStyle='#d24a26';c.lineWidth=3;path('M-12 -12L12 12',true);}
    c.restore();
  }
  function hint(x,y,r){
    c.save();c.translate(x,y);c.scale(r/30,r/30);c.rotate(-.28);
    const path=new Path2D('M-9 24L-23 6Q-26 -3 -18 -1L-10 5V-20Q-5 -29 0 -20V-3Q5 -8 9 -2Q15 -5 18 1Q24 0 24 7L21 21Q18 28 11 29H0Q-6 29 -9 24Z');
    c.strokeStyle='#a26428';c.lineWidth=5;c.stroke(path);c.fillStyle='#fffdfa';c.fill(path);
    round(-11,23,30,10,5,blue,'#ffcc42',2);c.restore();
  }
  function background(){
    const img=art.room, wall=396;
    const sw=min(img.width,wall*width/seam*1.15);
    const sx=min(img.width-sw,(img.width-sw)*.815);
    c.drawImage(img,sx,0,sw,wall,0,0,width,seam);
    c.drawImage(img,sx,wall-1,sw,img.height-wall+1,0,seam,width,height-seam+1);
    const portrait=tall;
    const bh=min((seam-top)*(portrait?.78:1.02),w*(portrait?.325:.245));
    const bx=left+w*(portrait?.168:.219);
    const guest=mode==='serve';
    const expression=mode==='reward'?'yum':hand?.over?'wow':a && a.type!=='return'?'wink':'bear';
    shadow(bx,seam,bh*.52,bh*.062);
    artAt(expression,bx,seam-bh*.453+sin(clock*2)*1.5,bh,bh);
    if (guest) {
      const ht=min(w*.49,(seam-top)*(tall?1.15:1.47));
      c.save();c.beginPath();c.rect(0,0,width,seam+1);c.clip();
      artAt(recipe.guest,t.target.x,seam-ht*.037+sin(clock*3)*2,ht,ht);
      c.restore();
    }
    if (mode==='menu'){
      const bw=min(w*(tall?.646:.397),(seam-top)*(tall?1.34:2.43));
      const tablet=tall && w/h>.58;
      artAt('brand',cx+w*(tablet?.135:tall?.059:.031),top+(seam-top)*(tablet?.492:tall?.424:.46)+pulse*1.3,tablet?bw*.92:bw,seam-top);
    } else if (!guest){
      const x=tall?left+w*.65:left+w*.566;
      const bw=min(w*(tall?.634:.424),u*6.85);
      const full=['order','reward','book'].includes(mode);
      const bh=min(u*(full?1.03:1.43),(seam-top)*(tall?.45:.535));
      const y=seam-(seam-top)*(tall?.386:.46);
      panel(x,y,bw,bh);
      const title=selected?'再點一下亮圈':a?.type==='mix'?(recipe.hot?'咕嚕咕嚕，煮好囉！':'拌好囉！'):task.title;
      label(title,x,y-(full?0:bh*.154),min(bh*(full?.47:.325),bw*.119),amber,bw*.88);
      if(!full) {
        const progress=mode==='wash'?s.wash:mode==='prep'?s.prep:mode==='cook'?s.placed.length/3:
          mode==='stir'?soup.progress:a&&a.type!=='return'?k:0;
        if((progress>0 || !task.detail) && !selected) {
          const bar=bw*.69,barH=bh*.092;
          round(x-bar/2,y+bh*.161,bar,barH,barH,'#e1b877');
          if(progress>0)round(x-bar/2,y+bh*.161,max(barH,bar*progress),barH,barH,'#58ad47');
          star(x-bar/2+bar*progress,y+bh*.201,bh*.105,'#fa9915',5);
          star(x-bar/2+bar*progress,y+bh*.192,bh*.071,'#ffeb77',5);
        } else {
          label(selected?'點亮圈就能放下':task.detail,x,y+bh*.192,max(13,bh*.194),blue,bw*.85);
        }
      }
    } else {
      const x=tall?left+w*.25:left+w*.491;
      const bw=min(w*(tall?.432:.266),u*3.35),bh=min(u*.87,size*.97);
      const y=tall?top+size+edge+bh*.59:seam*.52;
      panel(x,y,bw,bh);
      label(task.title,x,y,bh*.5,amber,bw*.84);
    }
  }
  function tray(x,y,r,ry,active=false){
    shadow(x,y+ry*.45,r*1.2,ry*1.19,.45);
    ellipse(x,y+ry*.158,r,ry,'#b66622');
    ellipse(x,y,r,ry,gradient(y-ry,ry*2,'#fffde8','#ffe3a5'),active?'#fff960':'#eaa030',max(2,r*.032));
    ellipse(x,y,r*.9,ry*.84,null,active?'#92c628':'#e3a649',max(1,r*.017));
  }
  function menu(){
    const book=mode==='book';
    t.recipeButtons.forEach((b,i)=>{
      const p=middle(b),r=recipes[i],n=count(r.id);
      const scale=min(b.w*.86,b.h*1.23);
      const bh=min(b.h*.225,b.w*.225);
      const down=hand?.button===r.id;
      const y=p.y+(down?bh*.18:0);
      const dw=min(b.w*.79,b.h*.967),dh=b.h*.743;
      const lineY=y+b.h*.166;
      const locked=book && !n;
      c.save();
      if(locked)c.globalAlpha=.61;
      tray(p.x,lineY,scale*.44,b.h*.171,down);
      shadow(p.x,lineY,dw*.52,b.h*.119);
      const f=down?.93:1;
      artAt('dish-'+r.id,p.x,y-b.h*.117,dw*f,dh*f,0,locked?.36:1);
      const title=book?(n?r.name+' × '+n:'待收集'):r.name;
      const bw=min(b.w*.924,max(bh*3.71,(title.length+.91)*bh*.526));
      const py=y+b.h*.36;
      const featured=book?n:i===0;
      panel(p.x,py,bw,bh,featured?'blue':'cream',down);
      label(title,p.x,py+bh*(down?.095:.025),bh*.544,featured?'white':amber,bw*.88);
      if (n || (!book && i===0)){
        const x=p.x+dw*.395,y1=y-b.h*.323;
        const sz=bh*.4;
        for(let j=0;j<(book?min(n,3):1);j++){
          const yy=y1+j*sz*1.703;
          star(x,yy+sz*.14,sz,'#bc691f',5,.22);
          star(x,yy,sz,'#ffd234',5,.22);
          star(x-sz*.18,yy-sz*.21,sz*.39,'#fff4ab');
        }
      }
      c.restore();
    });
    if (!book) pill('stickerBookButton','貼紙簿');
  }
  function showcase(){
    const reward=mode==='reward';
    const btn=reward?t.againButton:t.orderButton;
    const free=btn.y-seam;
    const dish='dish-'+recipe.id;
    const big=min(free*(reward?.94:.808),w*.761);
    const y=seam+free*(reward?.473:.406);
    tray(cx,y+big*.285,big*.606,big*.181);
    shadow(cx,y+big*.281,big*.47,big*.137);
    artAt(dish,cx,y+2*pulse,big,big*.82);
    if (reward){
      const bw=min(w*.86,u*5.33), bh=min(u*.68,free*.182);
      const tag=s.saved?recipe.name+'  × '+count(recipe.id):'這次貼紙只留在本頁';
      panel(cx,seam+free*.845,bw,bh,'blue');
      label(tag,cx,seam+free*.85,bh*.51,'white',bw*.9);
      pill('againButton','再做一道','green');
    } else {
      const foods=[...new Set(s.portions),recipe.id==='orange'?'cut-orange':'jug'];
      const sz=min(free*.24,w*.219);
      foods.forEach((key,i)=>{
        const x=cx+(i-(foods.length-1)/2)*sz*1.05;
        const y=seam+free*.836;
        shadow(x,y+sz*.364,sz*.62,sz*.17);
        artAt(key,x,y,sz*.912,sz*.89);
      });
      pill('orderButton','開始做菜','green');
    }
  }
  function board(b){
    const bh=b.h || b.w*.665;
    shadow(b.x,b.y+bh*.425,b.w*.579,bh*.174,.5);
    c.drawImage(art.board,b.x-b.w/2,b.y-bh/2,b.w,bh);
  }
  function foodPortion(kind,x,y,r,angle=0){
    const corn=kind==='corn';
    const layout=corn?[[-.42,.13],[.47,.12],[0,.36],[-.25,-.33],[.24,-.28],[0,0]]:[[0,0]];
    const n=corn?r*.72:r*1.565;
    c.save();c.translate(x,y);c.rotate(angle);
    layout.forEach(([dx,dy],i)=>artAt('cut-'+kind,r*dx,r*dy,n,n,i*2.3));
    c.restore();
  }
  function washPrep(){
    const b=t.board,f=t.food,kind=task.kind;
    const wash=mode==='wash';
    if (wash){
      shadow(b.x,b.y+b.w*.322,b.w*.52,b.w*.094,.51);
      artAt('basin',b.x,b.y,b.w,b.w);
      if (hand?.food) {
        const p=hand.p;
        ellipse(p.x,p.y,f.rx*.29,f.ry*.21,null,'#dbfffd',3);
      }
    } else board(b);
    const progress=s.prep;
    const r=f.rx;
    let key=kind;
    const peeled=({corn:'bare',banana:'banana-peeled',orange:'bare-orange',strawberry:'bare-strawberry'})[kind];
    if(!wash && task.index===1) key=peeled;
    const cut=!wash && !task.peel;
    const sz=r*(cut?1.68:1.82);
    const x=f.x-(cut?progress*r*.62:0), y=f.y+sin(clock*3)*(wash?r*.033:0);
    const squash=hand?.food?.96:1;
    shadow(x,f.y+r*.578,r*.928,r*.226);
    const tween=min(1,(clock-s.cutAt)/.218);
    if (!wash && task.peel) {
      const ratio=max(0,progress-(1-tween)**2/3);
      const skin=({corn:'leaf',banana:'peel-banana',orange:'peel-orange',strawberry:'top-strawberry'})[kind];
      if (ratio>0) {
        artAt(peeled,x,y,sz*squash,sz*.901);
        const upward=kind==='strawberry';
        const yy=upward?-.583-sin(ratio*PI)*.38+ratio*.51:ratio*.6;
        artAt(skin,x-r*ratio*1.16,y+r*yy,r*.75,r*.7,-1.14*ratio);
      }
      if (ratio<1) artAt(kind,x,y,sz*squash,sz*.9,0,1-ratio);
    } else {
      const start=cut?1-progress*.68:1;
      if(start>.34) artAt(key,x,y,sz*start*squash,sz*.913*start*squash,hand?.food?.041*sin(clock*28):0);
    }
    if (wash){
      for(const d of s.clean){
        if (!d.life) continue;
        const xx=x+d.x*r,yy=y+d.y*f.ry;
        c.save();c.globalAlpha=d.life*.78;
        ellipse(xx,yy,r*.099,r*.071,'#a66535');
        ellipse(xx+r*.085,yy-r*.043,r*.061,r*.063,'#93522c');
        ellipse(xx+r*.093,yy+r*.076,r*.03,r*.029,'#93522c');c.restore();
      }
      for (let i=0;i<6;i++){
        const a=i*1.047+clock*.31;
        bubble(x+cos(a)*r*1.12,y+sin(a)*r*.59,r*(.065+.04*sin(i+clock)));
      }
    } else if(cut){
      for(let i=0;i<Math.round(progress*3);i++){
        const motion=i===Math.round(progress*3)-1?tween:1;
        const x=f.x+r*(.94-i*.73)*motion,y=f.y+r*((i%2?.292:-.078)-sin(motion*PI)*.244);
        shadow(x,y+r*.28,r*.357,r*.11);
        foodPortion(kind,x,y,r*.41,i*.39);
      }
    }
    if (!wash && !task.peel && !a){
      const dx=f.x+r*(.25-progress*.58);
      c.save();c.setLineDash([r*.069,r*.071]);
      c.lineWidth=max(3,r*.036);c.strokeStyle='white';
      c.beginPath();c.moveTo(dx,f.y-r*.61);c.lineTo(dx,f.y+r*.56);c.stroke();c.restore();
      star(dx,f.y-r*.61,r*.13,'#fff8a3');
    }
    if(hand?.food && !wash){
      const p=hand.p;
      star(p.x,p.y,r*.153,'#ffde59');star(p.x,p.y,r*.087,'white');
    }
    if (!hand && !a && idle>1.32 && idle%4<3.26){
      const phase=(idle%1.35)/1.35;
      const flip=task.kind==='strawberry' && task.peel?-1:1;
      hint(f.x+(wash?cos(phase*tau)*r*.42:0),f.y+(wash?sin(phase*tau)*r*.256:(phase-.5)*r*flip)+u*.31,u*.502);
    }
  }
  function bubble(x,y,r){
    ellipse(x,y,r,r,'#a3e8ff60','#effeff',max(1.3,r*.09));
    ellipse(x-r*.3,y-r*.38,r*.19,r*.14,'white');
  }
  function soupColor(){
    const g=c.createLinearGradient(0,t.pot.y-t.pot.ry,0,t.pot.y+t.pot.ry);
    g.addColorStop(0,recipe.color);g.addColorStop(1,recipe.id==='strawberry'?'#ffebdf':'#fff1ac');return g;
  }
  function drawVessel(b,level=0,showPieces=true){
    const {x,y,width:bw,height:bh,mid,rx,ry}=b;
    shadow(x,mid+bh*.413,bw*.52,bh*.163,.501);
    if (b.kind==='pot') {
      ellipse(x,mid+bh*.319,bw*.364,bh*.207,'#bd7433');
      const hot=mode==='stir'||mode==='ladle';
      ellipse(x,mid+bh*.292,bw*.365,bh*.201,hot?'#ff8e2d':'#ffe3ae','#c88641',2);
      if(hot){
        c.save();
        c.shadowColor='#ff9029';c.shadowBlur=17;
        ellipse(x,mid+bh*.296,bw*.332,bh*.18,null,'#ffec72',bh*(.019+.004*pulse));c.restore();
      }
    }
    artAt(b.kind,x,mid,bw,bh);
    if (!level && (!soup.pieces.length || !showPieces)) return;
    c.save();
    ellipse(x,y-bh*.027,rx*1.01,ry*1.102);c.clip();
    const depth=(1-level)*ry*.46;
    if(level){
      ellipse(x,y+depth,rx*(.905+level*.095),ry,soupColor(),'#fff8be',max(2,bw*.007));
      c.clip();
      for(let i=0;i<3;i++){
        c.beginPath();
        const start=soup.phase+i*tau/3;
        c.ellipse(x,y+depth,rx*(.71+i*.069),ry*(.71+i*.069),0,start,start+.81);
        c.strokeStyle='#fff9c9b8';c.lineWidth=bw*.009;c.stroke();
      }
    }
    if(showPieces){
      for(const p of soup.pieces){
        const dx=x+p.x*rx*(1-depth/ry*.49);
        const dy=y+(p.y*(1-depth/ry*.49)+p.bob)*ry+depth;
        const tiny=p.kind==='corn';
        const pulp=['banana','orange'].includes(recipe.id)?1-soup.progress*.68:1;
        const sz=rx*(tiny?.247:.353)*(1+p.y*.086)*pulp;
        shadow(dx,dy+sz*.233,sz*.55,sz*.232,.27);
        artAt('cut-'+p.kind,dx,dy,sz,sz*.917,p.angle);
      }
    }
    if(level && recipe.hot && (mode==='stir' || mode==='ladle')){
      for(let i=0;i<7;i++){
        const f=(clock*.81+i*.861)%1;
        ellipse(x+cos(i*2.4)*rx*.76,y+sin(i*2.4)*ry*.71,f*rx*.064,f*ry*.07,null,'#fff3b1',1.8);
      }
    }
    c.restore();
    if(level && recipe.hot && (mode==='stir' || mode==='ladle')){
      for(let i=0;i<3;i++){
        const f=(clock*.61+i/3)%1;
        const xx=x+(i-1)*rx*.49+sin(clock*3+i)*rx*.056,yy=y-ry*.46-f*ry*1.1;
        c.beginPath();c.moveTo(xx,yy);c.bezierCurveTo(xx-rx*.135,yy-ry*.451,xx+rx*.17,yy-ry*.56,xx,yy-ry*.94);
        c.strokeStyle='rgba(255,255,255,'+sin(f*PI)*.612+')';c.lineWidth=rx*.043;c.stroke();
      }
    }
  }
  function spoon(x,y,r,angle,filled){
    c.save();c.translate(x,y);c.rotate(angle);
    c.drawImage(art.spoon,-r*1.472,-r*.588,r*2,r*1.175);
    if(filled){
      ellipse(0,0,r*.371,r*.418,recipe.color,'#ffefaf',2);
      artAt('cut-'+recipe.id,0,0,r*.47,r*.471,.52);
    }
    c.restore();
  }
  function stir(){
    const b=t.pot;
    drawVessel(b,1);
    const theta=soup.phase;
    const point=hand?.stir?s.spoon:{x:cos(theta)*.44,y:sin(theta)*.44};
    const x=b.x+point.x*b.rx,y=b.y+point.y*b.ry;
    if(!hand && !a){
      c.save();c.strokeStyle='#fffcde';c.lineWidth=max(3,b.rx*.028);
      c.setLineDash([b.rx*.058,b.rx*.074]);
      ellipse(b.x,b.y,b.rx*.741,b.ry*.741,null,'#fffef0',c.lineWidth);c.restore();
    }
    spoon(x,y,b.rx*.555,1.041-.296*point.x,false);
    if(idle>1.2 && !a && !hand && idle%4<3.52){
      const angle=idle*3;
      hint(b.x+cos(angle)*b.rx*.741,b.y+sin(angle)*b.ry*.741+u*.311,u*.542);
    }
    pill('assistButton','幫我攪拌','green');
  }
  function guide(src,dest,hover){
    c.save();
    const r=u*(hover?.11:.077);
    c.setLineDash([r*.21,r*2.56]);c.lineWidth=r;
    c.strokeStyle=hover?'#faff9d':'#fff9da';
    if(!hover){
      c.beginPath();c.moveTo(src.x,src.y);
      c.quadraticCurveTo((src.x+dest.x)/2+(tall?u:0),(src.y+dest.y)/2-(tall?0:u),dest.x,dest.y);c.stroke();
    }
    c.setLineDash(hover?[]:[r,r*1.4]);
    ellipse(dest.x,dest.y,dest.rx*1.026,dest.ry*1.026,hover?'#ffff7844':null,hover?'#eaff89':'#fff8b6',max(3,r*.913));
    c.restore();
  }
  function movable(item,x,y,angle=0){
    const r=item.r;
    if(mode==='cook') foodPortion(item.kind,x,y,r,angle);
    if(mode==='pour'){
      if(recipe.id==='orange'){
        const squeeze=a?.type==='pour'?sin(k*PI):0;
        artAt('cut-orange',x,y,r*(1.9-squeeze*.61),r*1.5,angle-.4);
      } else artAt('jug',x,y,2*r,2*r,angle);
    }
    if(mode==='ladle') spoon(x,y,r*.836,angle,a?.type!=='ladle' || k<.624);
    if(mode==='serve') artAt('dish-'+recipe.id,x,y,r*2,r*2,angle);
  }
  function transfer(){
    const cook=mode==='cook',pour=mode==='pour',ladle=mode==='ladle',serve=mode==='serve';
    const dest=t.target;
    const current=hand?.item || selected || (a?(cook?t.pieces.find(p=>p.id===a.id):t.source):null);
    const source=current || (cook?t.pieces.find(p=>!p.placed):t.source);
    if(cook)board(t.board);
    if(!serve) {
      const filling=a && a.type==='pour';
      drawVessel(t.pot,ladle?1:filling?max(0,(k-.25)/.75):0);
    }
    if (ladle){
      const fill=a?.type==='ladle'?max(0,(k-.537)/.463):0;
      if(fill<.91)drawVessel(dest,fill,false);
      if(fill>0)artAt('dish-'+recipe.id,dest.x,dest.mid,dest.width,dest.height*1.16,0,min(1,fill*1.28));
    }
    if (serve) {
      tray(dest.x,dest.y,dest.rx,dest.ry,true);
      star(dest.x,dest.y,dest.ry*.53,'#e6a541',5);
    }
    if(!a)guide(hand?.item?hand.p:source,dest,hand?.over);
    for(const b of (cook?t.pieces:[t.source])){
      if(b.placed || b===current || (ladle && current)) continue;
      if(!ladle)shadow(b.x,b.y+b.r*(cook?.62:.803),b.r*1.06,b.r*.32,.45);
      movable(b,b.x,b.y+sin(clock*2.4+(b.id||0))*u*.025,ladle?.36:0);
    }
    if(current){
      let x=current.x,y=current.y-u*.237,angle=ladle?.326:0;
      if(hand?.item){
        const settle=max(0,1-hand.travel/max(18,current.r*.61));
        x=hand.p.x+settle*hand.grip.x;
        y=hand.p.y+settle*hand.grip.y-hand.lift*(1-settle*.56);
      }
      else if(a){
        const fx=a.from.x*width,fy=a.from.y*height;
        const easing=1-(1-k)**3;
        if(a.type==='return'){
          const spring=1-(1-k)**2*cos(k*5.63);
          x=mix(fx,current.x,spring);y=mix(fy,current.y,spring)-sin(k*PI)*u*.395;
        } else if(pour){
          const f=min(1,k*3);
          const r=current.r;
          const orange=recipe.id==='orange';
          x=mix(fx,dest.x-r*(orange?.08:.98),f); y=mix(fy,dest.y-r*1.44,f);
          angle=f*1.06;
          if(k>.29 && k<.966){
            const x1=x+r*(orange?.08:.92),y1=y+r*(orange?.35:.363);
            c.beginPath();c.moveTo(x1,y1);
            c.quadraticCurveTo(x1+r*.276,y1+r*.094,dest.x+r*.125,dest.y+dest.ry*.141);
            c.strokeStyle=['orange','apple','carrot'].includes(recipe.id)?'#ffd467':'#fff9e8';
            c.lineWidth=u*.189*sin((k-.29)*PI/.676);c.stroke();
            ellipse(dest.x+r*.125,dest.y+dest.ry*.141,u*.235,u*.096,'#fff7df');
          }
        } else {
          const nx=dest.x+(a.landing?.x||0)*dest.rx*(cook?1:0);
          const ny=dest.y+(a.landing?.y||0)*dest.ry*(cook?1:0);
          x=mix(fx,nx,easing);
          y=mix(fy,ny,cook?k*k:easing)-sin(k*PI)*u*.49;
          if(ladle) {
            angle=.287+k*1.16;
            if(k>.524)y-=current.r*(k-.524)*1.805;
            if(k>.81)x-=current.r*(k-.81)*4;
          }
          if(serve)y-=current.r*.55*k;
        }
      } else {
        ellipse(x,y,current.r*1.08,current.r*.99,'#fffe9333','#fff694',u*.069);
      }
      movable(current,x,y,angle);
    }
    if(!a && !hand && idle>1.28 && idle%4<3.5){
      const f=selected?1:min(1,(idle%2.14)/1.61);
      hint(mix(source.x,dest.x,f),mix(source.y,dest.y,f)+u*.28,u*.531);
    }
  }
  c.lineJoin='round';c.lineCap='round';
  background();
  if(grid)menu();
  else if(mode==='order' || mode==='reward') showcase();
  else if(mode==='wash'||mode==='prep') washPrep();
  else if(mode==='stir')stir();
  else transfer();
  for(const p of s.particles){
    c.save();c.globalAlpha=min(1,(1-p.age/p.life)*2.6);
    if (p.type==='bubble')bubble(p.x,p.y,p.size);
    else if (p.type==='star') {
      star(p.x,p.y,p.size,'#ffbd28',5,p.age*4);
      star(p.x,p.y,p.size*.58,'#fffa9a',5,p.age*4);
    } else star(p.x,p.y,p.size,'#fffcd3',4,p.age*4);
    c.restore();
  }
  icon('backButton',mode==='menu'?'home':'back');
  icon('muteButton','sound',sound.mute);
  icon('bgmButton','music',sound.bgmMute);
};
