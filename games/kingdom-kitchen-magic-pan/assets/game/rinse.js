// The speckled layer is generated once per wash, in the same local space as the fruit.
// A low-resolution moisture field softens the edges of individual finger strokes.
(() => {
  'use strict';
  const N=48, SIZE=384, clamp=x=>Math.min(1,Math.max(0,x));
  function surface(n,read=false){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=n;
    return canvas.getContext('2d',{willReadFrequently:read});
  }
  function noiseField(seed){
    const table=new Float32Array(256*256);
    for(let i=0;i<table.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      table[i]=seed/4294967296;
    }
    function sample(i,j){return table[(i&255)+((j&255)<<8)];}
    return (x,y)=>{
      const i=Math.floor(x),j=Math.floor(y);
      const dx=x-i,dy=y-j;
      const a=dx*dx*(3-2*dx),b=dy*dy*(3-2*dy);
      return (sample(i,j)*(1-a)+sample(i+1,j)*a)*(1-b)
        +(sample(i,j+1)*(1-a)+sample(i+1,j+1)*a)*b;
    };
  }

  window.KitchenRinse=class {
    constructor(image,kind){
      this.base=surface(SIZE,true);
      this.dirt=surface(SIZE);
      this.mask=surface(N);
      this.layer=surface(SIZE);
      this.cover=this.mask.createImageData(N,N);
      this.weight=new Float32Array(N*N);
      this.left=new Float32Array(N*N).fill(1);
      this.visible=new Float32Array(N*N).fill(1);
      this.drops=[];
      this.rings=[];
      this.startMass=0;
      this.taps=0;
      this.dirty=true;
      const scale=Math.min(.94*SIZE/image.width,.82*SIZE/image.height);
      const w=scale*image.width,h=scale*image.height;
      this.base.drawImage(image,(SIZE-w)/2,(SIZE-h)/2,w,h);
      const pixels=this.base.getImageData(0,0,SIZE,SIZE).data;
      const mud=this.dirt.createImageData(SIZE,SIZE);
      const grain=noiseField(kind.length*511+kind.charCodeAt(0));
      const root=kind==='carrot'||kind==='mushroom';
      for(let j=0;j<SIZE;j++) for(let i=0;i<SIZE;i++){
        const p=(i+SIZE*j)*4;
        if(pixels[p+3]<24)continue;
        const x=i/SIZE,y=j/SIZE;
        const speck=grain(i,j);
        const body=.51*grain(x*5,y*6)+.23*grain(x*13,y*17)+.16*grain(x*37,y*46)+.1*grain(x*130,y*117);
        const strength=clamp((body-(root?.442:.482))*4.7+.33*(speck-.5));
        const alpha=clamp(strength*(.54+.37*speck)+.07)*(pixels[p+3]/255);
        const light=40*speck+pixels[p]*.172+20*grain(x*23,y*20);
        mud.data[p]=62+light;mud.data[p+1]=31+light*.71;mud.data[p+2]=16+light*.42;
        mud.data[p+3]=alpha*255;
        const index=Math.floor(x*N)+Math.floor(y*N)*N;
        this.weight[index]+=alpha;
        this.startMass+=alpha;
        if(i%37===0 && j%41===0 && speck>.58 && pixels[p+3]>246)
          this.drops.push({x:x*2-1,y:y*2-1,r:.018+.028*speck,index});
      }
      this.dirt.putImageData(mud,0,0);
    }

    // Four optional taps guide a child through a complete assisted rinse.
    // Normal swipes remove mud only within reach of the fingertip.
    rub(p,previous,tap,clock){
      const length=Math.hypot(p.x-previous.x,p.y-previous.y);
      const steps=Math.max(1,Math.ceil(length/.075));
      if(tap)this.taps++;
      const water=tap?.35:Math.min(.65,length/steps*1.51);
      for(let j=1;j<=steps;j++){
        const px=previous.x+(p.x-previous.x)*j/steps;
        const py=previous.y+(p.y-previous.y)*j/steps;
        for(let n=0;n<this.left.length;n++){
          if(!this.left[n])continue;
          const dx=(n%N+.5)*2/N-1-px, dy=(Math.floor(n/N)+.5)*2/N-1-py;
          const brush=clamp(1-(dx*dx+dy*dy)/.385);
          const loss=tap?.208+water*brush:water*brush*brush;
          this.left[n]=Math.max(0,this.left[n]-loss);
        }
      }
      let mass=0;
      for(let n=0;n<this.left.length;n++)mass+=this.left[n]*this.weight[n];
      // Once most dirt is gone, let the basin water carry away the last traces.
      const finish=.83;
      if(this.taps>=4 || mass<=this.startMass*(1-finish)){this.left.fill(0);mass=0;}
      if(!this.rings.length || clock-this.rings.at(-1).at>.12){
        this.rings.push({...p,at:clock});
      }
      this.dirty=true;
      return clamp((1-mass/this.startMass)/finish);
    }
    aim(){
      let best=-1,point={x:0,y:0};
      for(let n=0;n<this.weight.length;n++){
        const weight=this.left[n]*this.weight[n];
        if(weight>best){
          best=weight;
          point={x:(n%N+.5)*2/N-1,y:(Math.floor(n/N)+.5)*2/N-1};
        }
      }
      return point;
    }
    update(dt){
      if(!this.dirty)return;
      this.dirty=false;
      const follow=1-Math.exp(-13*dt);
      for(let n=0;n<this.left.length;n++){
        const d=this.left[n]-this.visible[n];
        if(Math.abs(d)>.004){this.visible[n]+=d*follow;this.dirty=true;}
        else this.visible[n]=this.left[n];
        this.cover.data[n*4+3]=Math.round(this.visible[n]*255);
      }
      this.mask.putImageData(this.cover,0,0);
      this.layer.globalCompositeOperation='copy';
      this.layer.drawImage(this.dirt.canvas,0,0);
      this.layer.globalCompositeOperation='destination-in';
      this.layer.drawImage(this.mask.canvas,0,0,SIZE,SIZE);
      this.layer.globalCompositeOperation='source-over';
    }
    draw(c,x,y,r,time){
      c.save();c.translate(x,y);c.scale(r,r);
      c.drawImage(this.base.canvas,-1,-1,2,2);
      c.drawImage(this.layer.canvas,-1,-1,2,2);
      for(const drop of this.drops){
        const clean=1-this.visible[drop.index];
        if(clean<.18)continue;
        const px=drop.x,py=drop.y+.022*Math.sin(time*3+drop.x*7),d=drop.r;
        c.globalAlpha=clean*.85;
        c.beginPath();c.ellipse(px,py,d,d*1.18,.37,0,Math.PI*2);
        c.fillStyle='rgba(210,245,255,.29)';c.fill();
        c.strokeStyle='rgba(72,103,114,.45)';c.lineWidth=.007;c.stroke();
        c.beginPath();c.arc(px-d*.26,py-d*.37,d*.38,0,Math.PI*2);c.fillStyle='#fff';c.fill();
      }
      this.rings=this.rings.filter(q=>time-q.at<.57);
      for(const q of this.rings){
        const age=(time-q.at)/.57;
        c.globalAlpha=(1-age)*.8;
        c.beginPath();c.ellipse(q.x,q.y+.055+age*.17,.1+age*.46,.05+age*.23,0,.1,Math.PI*.93);
        c.strokeStyle='white';c.lineWidth=.022*(1-age*.73);c.stroke();
        c.beginPath();c.ellipse(q.x,q.y+.6+age*.23,.15+age*.475,.052+age*.16,0,0,Math.PI);
        c.strokeStyle='rgba(232,255,255,.64)';c.stroke();
      }
      // Water line at the front of the food. The translucent edge catches the light.
      c.globalAlpha=1;
      c.beginPath();c.moveTo(-.98,.53);
      for(let i=-22;i<=22;i++)c.lineTo(i/22,.543+.019*Math.sin(i*.48-time*4)+.06*(1-(i/22)**2));
      c.bezierCurveTo(.83,.97,-.82,.97,-.98,.53);
      const glow=c.createLinearGradient(0,.53,0,.87);
      glow.addColorStop(0,'rgba(130,232,255,.18)');glow.addColorStop(1,'rgba(25,180,233,.65)');
      c.fillStyle=glow;c.fill();
      c.beginPath();c.moveTo(-.78,.56);c.quadraticCurveTo(-.54,.63,-.15,.586+Math.sin(time*4)*.016);
      c.strokeStyle='rgba(225,255,255,.83)';c.lineWidth=.017;c.stroke();
      c.restore();
    }
  };
})();
