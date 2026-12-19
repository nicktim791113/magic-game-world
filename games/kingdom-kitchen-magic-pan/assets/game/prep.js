// Produce stays in food-local coordinates. Each seam has its own position and hinge.
(() => {
  'use strict';
  const {min,max,abs,cos,sin,PI}=Math;
  const D=480,R=D/2,TAU=2*PI;
  const clip=x=>max(0,min(1,x));
  const ease=x=>x*x*(3-2*x);
  const mix=(a,b,t)=>a+(b-a)*t;
  function layer(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=D;
    return canvas.getContext('2d',{willReadFrequently:true});
  }
  function oval(c,x,y,rx,ry,fill){
    c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();
  }
  function sprite(c,img,x,y,w,h,angle=0){
    c.save();c.translate(x,y);c.rotate(angle);c.drawImage(img,-w/2,-h/2,w,h);c.restore();
  }
  function foodLayer(image,angle,width,height){
    const c=layer(),co=abs(cos(angle)),si=abs(sin(angle));
    const ratio=min(width/(image.width*co+image.height*si),height/(image.height*co+image.width*si));
    sprite(c,image,R,R,image.width*ratio,image.height*ratio,angle);
    return c;
  }
  // Scan actual opacity so flesh and skin terminate on the silhouette at any angle.
  function silhouette(ctx,columns){
    const pixels=ctx.getImageData(0,0,D,D).data;
    const rows=[];
    for(let i=0;i<D;i++){
      let lo=D,hi=-1;
      for(let j=0;j<D;j++){
        if(pixels[4*(columns?i+D*j:j+D*i)+3]>94){lo=min(lo,j);hi=j;}
      }
      if(hi>=lo)rows.push({i:i-R,lo:lo-R,hi:hi-R});
    }
    return rows;
  }
  function gleam(c,x,y,size) {
    c.beginPath();
    for(let i=0;i<8;i++){
      const angle=i*PI/4,r=i%2?size*.24:size;
      c.lineTo(x+r*cos(angle),y+r*sin(angle));
    }
    c.fillStyle='#fffab7';c.fill();
  }

  class Slices {
    constructor(art,kind,image){
      // Lay stemmed fruit on its side so each cut crosses the flesh, not the leaf.
      const long=['carrot','banana'].includes(kind);
      const angle={banana:.71,carrot:.94,mushroom:-.365,apple:1.47,tomato:1.48}[kind]||0;
      const base=foodLayer(image,angle,long?480:358,long?398:360);
      this.food=base.canvas;
      this.cols=silhouette(base,true);
      const offsets={apple:[.29,.545],tomato:[.30,.58],carrot:[.225,.455],mushroom:[.375,.622]}[kind]||[.345,.651];
      this.cuts=offsets.map(u=>this.cols[Math.floor(this.cols.length*u)]);
      this.count=this.cuts.length;
      this.gap=long?105:135;
      this.seams=[this.cols[0].i-2,...this.cuts.map(q=>q.i),this.cols[this.cols.length-1].i+2];
      this.ground=max(...this.cols.map(q=>q.hi));
      const core=art['face-'+kind],end=kind==='apple'?this.flesh(core):core;
      // Bake the soft upper light into the transparent surfaces once.
      this.faces=[end,core,end].map((face,i)=>{
        const surface=document.createElement('canvas');
        surface.width=192;surface.height=384;
        const f=surface.getContext('2d');
        f.scale(surface.width/D,surface.height/D);
        f.save();f.translate(R,R);f.scale(i===0?-1:1,i===2&&kind==='tomato'?-1:1);
        f.drawImage(face,-R,-R,D,D);
        f.restore();
        f.globalCompositeOperation='source-atop';
        const light=f.createLinearGradient(35,0,380,D);
        light.addColorStop(0,'#fffad478');light.addColorStop(.36,'#fff0c510');
        light.addColorStop(.81,i===0?'#72301630':'#72210b16');light.addColorStop(1,'#ffc85361');
        f.fillStyle=light;f.fillRect(0,0,D,D);
        return surface;
      });
      this.kind=kind;
    }
    flesh(face){
      // Reuse the fruit's own flesh texture, leaving pips only in the core.
      const patch=layer();
      const mask=patch.createRadialGradient(R,R,101,R,R,148);
      mask.addColorStop(0,'#fff');mask.addColorStop(1,'#fff0');
      patch.fillStyle=mask;patch.fillRect(0,0,D,D);
      patch.globalCompositeOperation='source-in';
      patch.drawImage(face,face.width*.14,face.height*.2,face.width*.18,face.height*.55,0,0,D,D);
      patch.globalCompositeOperation='destination-over';
      patch.drawImage(face,0,0,D,D);
      return patch.canvas;
    }
    aim(index){
      const q=this.cuts[min(index,this.count-1)];
      return {x:(q.i+index*this.gap*.5)/R,y:(q.hi+q.lo+8)/D};
    }
    // Project the underside after the piece tips so the shadow remains at contact.
    pose(i,last,spread,roll){
      const a=this.seams[i],b=last?this.seams[this.seams.length-1]:this.seams[i+1],center=(a+b)/2;
      const tip=this.kind==='carrot'?-.14:.14;
      const angle=(i===0?-.125:last?tip:-.04)*roll;
      const co=cos(angle),si=sin(angle);
      let floor=-D,contact=center;
      for(const q of this.cols){
        if(q.i<a||q.i>b)continue;
        const h=(q.i-center)*si+q.hi*co;
        if(h>floor){floor=h;contact=center+(q.i-center)*co-q.hi*si;}
      }
      const y=4+(this.ground-floor)*roll;
      const lift=sin(PI*roll)*7;
      return {i,a,b,center,angle,x:spread,y:y-lift,contact,bottom:y+floor,lift};
    }
    shadow(c,p){
      const {x,center,a,b,bottom,contact,lift}=p;
      c.save();c.translate(x,bottom);c.scale(1,.235);
      const shade=(at,w,alpha)=>{
        const g=c.createRadialGradient(at,0,0,at,0,w);
        g.addColorStop(0,'rgba(85,32,5,'+alpha+')');g.addColorStop(1,'rgba(112,42,3,0)');
        oval(c,at,0,w,w,g);
      };
      shade(center+9,(b-a)*.65+27,.28);
      shade(contact,min(112,(b-a)*.56+19),.48-lift*.035);
      shade(contact,min(67,(b-a)*.45),.44-lift*.05);
      c.restore();
    }
    draw(c,p,goingUp){
      const gap=this.gap;
      const done=this.cuts.map((q,i)=>ease(clip((p-i-.66)/.34)));
      // The first split reveals two opposing surfaces, the second only one.
      const spans=[done[0]*gap,done[1]*gap*.67];
      const pieces=done[1]?3:done[0]?2:1;
      const poses=[];
      let x=-(spans[0]+spans[1])*.5;
      for(let i=0;i<pieces;i++){
        const roll=i===0?done[0]:done[1];
        const pose=this.pose(i,i===pieces-1,x,roll);
        poses.push(pose);
        this.shadow(c,pose);
        x+=spans[i]||0;
      }
      for(const {i,a,b,center,angle,x,y} of poses){
        c.save();c.translate(x+center,y);c.rotate(angle);c.translate(-center,0);
        c.save();
        const j=max(0,i-1),q=this.cuts[j],h=q.hi-q.lo+1;
        const width=done[j]*min(h*.87,gap*[.965,.85,1.02][i]);
        if(i===1&&done[1]){
          // Roll the far rim around the back of the middle slice.
          const seam=this.cuts[1],bend=done[1]*(b-a)*.41;
          const top=min(q.lo,seam.lo)-1,btm=this.ground+1,mid=(top+btm)*.5;
          c.beginPath();c.moveTo(a,-R);c.lineTo(b-bend,-R);c.lineTo(b-bend,top);
          c.bezierCurveTo(b-.43*bend,top,b,mix(top,mid,.47),b,mid);
          c.bezierCurveTo(b,mix(btm,mid,.47),b-.43*bend,btm,b-bend,btm);
          c.lineTo(b-bend,R);c.lineTo(a,R);c.closePath();c.clip();
        }
        // Keep the skin behind the notch in the strawberry's heart.
        if(this.kind==='strawberry'&&width){
          const edge=i===0?a:b,at=q.i+(i===0?-1:1)*width*.26;
          c.beginPath();c.moveTo(edge,-R);c.lineTo(at,-R);c.lineTo(at,q.lo);
          c.lineTo(q.i,q.lo+h*.12);c.lineTo(q.i,R);c.lineTo(edge,R);c.closePath();c.clip();
        }
        c.drawImage(this.food,a+R,0,b-a,D,a,-R,b-a,D);
        c.restore();
        if(width>0){
          c.drawImage(this.faces[i],q.i-width*.5,q.lo,width,h);
        }
        c.restore();
      }
      const index=Math.floor(p);
      if(index>=this.count || p-index>.813)return;
      const q=this.cuts[index],at=q.i+index*gap*.5;
      const f=clip((p-index)/.67);
      const tip=mix(goingUp?q.hi:q.lo,goingUp?q.lo:q.hi,f);
      c.save();c.translate(0,4);
      // Fade the score before the adjacent faces pull apart.
      const opacity=c.globalAlpha;
      c.globalAlpha*=1-ease(clip((p-index-.61)/.06));
      c.lineWidth=4;c.strokeStyle='#fff8cb';c.setLineDash([10,12]);
      c.beginPath();c.moveTo(at,q.lo-8);c.lineTo(at,q.hi+9);c.stroke();c.setLineDash([]);
      if(f>0){
        const top=goingUp?q.hi:q.lo;
        // A narrow wedge of wet flesh appears just behind the cutter.
        const edge=c.createLinearGradient(at-9,0,at+9,0);
        edge.addColorStop(0,'#fffad6');edge.addColorStop(.5,'#9d4425');edge.addColorStop(1,'#fff4c8');
        c.beginPath();c.moveTo(at-9*f,top);c.lineTo(at,tip);c.lineTo(at+9*f,top);
        c.fillStyle=edge;c.fill();
        c.lineWidth=3.7;c.strokeStyle='#6f301a';
        c.beginPath();c.moveTo(at,top);c.lineTo(at,tip);c.stroke();
        c.globalAlpha=opacity*(1-ease(clip((p-index-.69)/.123)));
        c.translate(at,tip);c.rotate(-.53);
        const rim=c.createLinearGradient(-34,-35,22,24);
        rim.addColorStop(0,'#ebfaff');rim.addColorStop(.54,'#b5cfe6');rim.addColorStop(1,'#7994bf');
        oval(c,0,-23,30,31,'#fffad9');oval(c,0,-24,27,28,rim);
        c.fillStyle='#e2a039';c.beginPath();c.roundRect(-13,-115,26,94,13);c.fill();
        const grip=c.createLinearGradient(-17,0,17,0);
        grip.addColorStop(0,'#2461ab');grip.addColorStop(.29,'#69bcfc');grip.addColorStop(.61,'#367ad0');grip.addColorStop(1,'#1e4179');
        c.fillStyle=grip;c.beginPath();c.roundRect(-17,-127,34,77,15);c.fill();
        oval(c,0,-26,11,11,'#ffc92f');gleam(c,0,-26,9);
      } else gleam(c,at,q.lo-4,18);
      c.restore();
    }
  }

  // Peels are split into ribbons along the curved surface, from crown to base.
  // The point where a ribbon is still attached follows the drag; its free end curls out.
  class Skin {
    constructor(art,kind){
      this.kind=kind;this.art=art;
      const banana=kind==='banana';
      this.banana=banana;
      this.count=3;
      this.base=foodLayer(art[banana?'banana-peeled':'bare-orange'],banana?-.41:0,377,379);
      const bounds=silhouette(this.base,false);
      const skin=layer();
      skin.drawImage(this.base.canvas,0,0);
      skin.globalCompositeOperation='source-in';
      if(banana){
        const g=skin.createLinearGradient(99,100,367,294);
        for(const [i,col] of [[0,'#fec916'],[.32,'#fff367'],[.63,'#ffcd18'],[.92,'#ec8d14']])g.addColorStop(i,col);
        skin.fillStyle=g;skin.fillRect(0,0,D,D);
        skin.globalCompositeOperation='source-atop';
        // Wrap a strip of light around the curve instead of shading the
        // bounding box. Bake the texture once when this ingredient is picked.
        const strip=layer(),light=strip.createLinearGradient(0,0,D,0);
        for(const [u,color] of [[0,'#c98524'],[.06,'#ffd225'],[.22,'#fff68e'],[.29,'#fff9ae'],
          [.39,'#ffe635'],[.59,'#fece16'],[.72,'#ffba0c'],[.94,'#c67011'],[1,'#ffbc39']]){
          light.addColorStop(u,color);
        }
        strip.fillStyle=light;strip.fillRect(0,0,D,1);
        skin.globalAlpha=.82;
        for(const {lo,hi,i} of bounds){
          skin.drawImage(strip.canvas,0,0,D,1,R+lo,R+i,hi-lo+1,1);
        }
        skin.globalAlpha=.13;skin.drawImage(this.base.canvas,0,0);
        for(let i=11;i<bounds.length;i+=7){
          const {lo,hi,i:y}=bounds[i];
          oval(skin,R+mix(lo,hi,.5+.46*sin(i*17)),R+y,1.7,2.3,'#9a4b09');
        }
      }else skin.drawImage(art.orange,24,-10,434,452);
      this.skin=skin.canvas;
      this.rows=bounds.map(({lo,hi,i})=>{
        const l=lo-2,r=hi+2;
        return {y:i,edge:[l,mix(l,r,.32),mix(l,r,.68),r]};
      });
    }
    aim(i){const row=this.rows[Math.floor(this.rows.length*.38)],j=[1,0,2][i]??1;
      return {x:(row.edge[j]+row.edge[j+1])/D,y:row.y/R};}
    draw(c,p){
      c.save();
      const {a,b}=c.getTransform(),scale=Math.hypot(a,b);
      c.shadowColor='#7a350d80';c.shadowBlur=21*scale;c.shadowOffsetY=13*scale;
      c.drawImage(this.base.canvas,-R,-R);
      c.restore();
      const attached=[];
      [1,0,2].forEach((j,i)=>{
        const f=clip(p-i),index=Math.floor(f*(this.rows.length-1));
        const rows=this.rows;
        if(f<1){
          c.save();c.beginPath();
          for(let n=index;n<rows.length;n+=2)c.lineTo(rows[n].edge[j]-1,rows[n].y-1);
          for(let n=rows.length-1;n>=index;n-=2)c.lineTo(rows[n].edge[j+1]+1,rows[n].y);
          c.closePath();c.clip();c.drawImage(this.skin,-R,-R);
          c.beginPath();
          for(let n=index;n<rows.length;n+=3)c.lineTo(rows[n].edge[j],rows[n].y);
          c.lineWidth=this.banana?7:4;c.strokeStyle='#94400447';c.stroke();
          c.translate(2,0);c.lineWidth=3;c.strokeStyle='#fffee09c';c.stroke();c.restore();
        }
        if(f>0)attached.push([j,f,rows[index]]);
      });
      for(const [j,f,row] of attached)this.ribbon(c,j,f,row,scale);
      if(p<.15){
        c.save();c.globalAlpha*=1-ease(p/.15);
        const q=this.rows[3],x=(q.edge[0]+q.edge[3])*.5;
        if(this.banana){
          const stem=c.createLinearGradient(x-12,0,x+12,0);
          stem.addColorStop(0,'#b8791c');stem.addColorStop(.3,'#ffe775');stem.addColorStop(1,'#ae6912');
          c.fillStyle=stem;c.beginPath();c.roundRect(x-12,q.y-22,25,30,7);c.fill();
          oval(c,x,q.y-20,12,5,'#75411f');
        }
        gleam(c,x-22,q.y+29,16);c.restore();
      }
    }
    ribbon(c,j,f,row,scale){
      // The fold follows the silhouette until the last tug. Keep the width
      // perpendicular to the curved peel so a resting strip retains its volume.
      const sign=j===0?-1:j===2?1:(this.banana?1:-1);
      const drop=ease(clip((f-.79)/.21)),open=ease(clip(f/.16));
      const x=mix((row.edge[j]+row.edge[j+1])*.5,j===1?-sign*95:sign*(this.banana?87:135),drop);
      const rest=this.banana?167:149;
      const y=mix(row.y,j===1?rest:129,drop)-sin(drop*PI)*17;
      const endX=mix(x+sign*min(121,184*f),sign*(j===1?85:247),ease(clip((f-.42)/.58)));
      const endY=mix(min(y+f*308,176),j===1?rest+2:(this.banana?49:77),drop);
      const w=mix((row.edge[j+1]-row.edge[j])*.48,this.banana?26:38,drop)*open;
      const tip=(this.banana?28:39)*open;
      const edge=(t,side)=>{
        const arch=sin(PI*t),sweep=t*t*(2-t);
        const cx=mix(x,endX,mix(sweep,t,drop));
        const cy=mix(y,endY,t)+arch*open*mix(23,this.banana?-24:22,drop);
        const tilt=sign*mix(0,Math.atan2(abs(endX-x),max(-42,endY-y)),mix(t*1.12,1,drop));
        const depth=mix(w,tip,t)*(.87+.25*arch-.67*t**8);
        return [cx+side*depth*cos(tilt),cy-side*depth*sin(tilt)];
      };
      const rib=new Path2D();
      for(let i=0;i<=20;i++)rib.lineTo(...edge(i/20,-1));
      const [tx,ty]=edge(1,1);
      rib.quadraticCurveTo(endX+sign*15*open,endY+12*open*(1-drop),tx,ty);
      for(let i=19;i>=0;i--)rib.lineTo(...edge(i/20,1));
      rib.quadraticCurveTo(x-sign*drop*28,y-15*open,...edge(0,-1));rib.closePath();
      c.save();c.lineJoin='round';
      c.save();c.translate(1,open*7);
      c.shadowColor='#79320e91';c.shadowBlur=scale*mix(18,8,drop);c.shadowOffsetY=open*scale*mix(15,6,drop);
      c.fillStyle=this.banana?'#cb7411':'#bf4a08';c.fill(rib);c.restore();
      const g=c.createLinearGradient(x,y-5,endX,endY);
      g.addColorStop(0,'#f4c162');g.addColorStop(.12,'#fffde4');g.addColorStop(.32,'#fff6be');
      g.addColorStop(.66,this.banana?'#e9b449':'#f59638');g.addColorStop(.9,'#ffeaac');
      g.addColorStop(1,this.banana?'#f9bd12':'#fa7805');
      c.fillStyle=g;c.fill(rib);c.strokeStyle=this.banana?'#efb326':'#fb8520';c.lineWidth=4*open;c.stroke(rib);
      c.clip(rib);
      if(!this.banana){
        // Orange pith is porous rather than fibrous. Keep pits fixed to
        // the unfurling surface, even on a slow or cancelled drag.
        c.beginPath();
        for(let i=0;i<69;i++){
          const [u,v]=edge((i%17+.5+.44*sin(8*i))/17,.85*sin(4.5*i));
          c.moveTo(u+1.75,v);c.arc(u,v,1.75,0,TAU);
        }
        c.fillStyle='#bb541631';c.fill();c.translate(-.7,-1.2);
        c.fillStyle='#fffbd86e';c.fill();
      }else for(let d=-4;d<=4;d++){
        c.beginPath();
        for(let i=0;i<=16;i++)c.lineTo(...edge(i/16,d*.205));
        c.strokeStyle=d===-4?'#ffffedc4':d%2?'#ffffe55c':'#b2640a24';c.lineWidth=d===-4?4:1.7;c.stroke();
      }
      c.restore();
    }
  }
  class Calyx {
    constructor(art){this.art=art;this.count=1;}
    aim(){return {x:0,y:-.44};}
    draw(c,p){
      const lift=ease(clip(p/.62)),flight=clip((p-.58)/.42),release=ease(flight);
      const land=ease(clip((flight-.75)/.25));
      const berryY=-lift*12*(1-ease(clip(flight*3)));
      const {a,b}=c.getTransform(),scale=Math.hypot(a,b);
      c.save();c.shadowColor='#73241380';c.shadowOffsetY=scale*(12-berryY);c.shadowBlur=scale*(21-berryY);
      sprite(c,this.art['bare-strawberry'],0,berryY,319,342);c.restore();
      const y=-119-lift*56+release*230-35*sin(PI*flight)-13*sin(PI*land);
      const x=release*235+sin(PI*flight)*39;
      if(flight<.12){
        const stem=c.createLinearGradient(-14,0,14,0);
        stem.addColorStop(0,'#93a642');stem.addColorStop(.4,'#fff7ca');stem.addColorStop(1,'#a9bf67');
        c.save();c.globalAlpha*=1-ease(flight/.12);
        c.beginPath();c.moveTo(-13,berryY-125);
        c.quadraticCurveTo(-3,berryY-129,x-7,y-2);
        c.lineTo(x+9,y-2);c.quadraticCurveTo(5,berryY-130,13,berryY-125);
        c.fillStyle=stem;c.fill();c.restore();
      }
      const height=lift*(1-release);
      c.save();c.shadowColor='#520e0bcc';c.shadowBlur=scale*(9+height*25);
      c.shadowOffsetY=scale*(8+height*34);
      sprite(c,this.art['top-strawberry'],x,y,219-47*lift,117+19*lift-41*release,.17*lift+release*.6+sin(PI*flight)*.58);
      c.restore();
    }
  }

  // Each frame comes from the same mesh and camera. The end of the third
  // leaf and the start of shelling share the very same frame (48).
  function cobFrame(c,art,n){
    const sheet=art['cob-'+Math.floor(n/16)],w=sheet.width/4,h=sheet.height/(n<48?4:3);
    c.drawImage(sheet,n%4*w,Math.floor(n%16/4)*h,w,h,-300,-220,600,440);
  }
  class Husk {
    constructor(art){
      this.art=art;this.count=3;
      const buffer=document.createElement('canvas');
      buffer.width=600;buffer.height=440;
      this.blend=buffer.getContext('2d');
      this.blend.translate(300,220);
    }
    aim(i){return {x:-.46,y:[-.15,.016,-.4][i]};}
    draw(c,p){
      const frame=16*p,stage=frame%16,start=frame-stage;
      // The root stays put up to the release. Only the fully detached
      // blade clears the work surface. A cancelled pull can rewind it.
      if(stage<13){
        cobFrame(c,this.art,Math.round(frame));
        return;
      }
      const b=this.blend;
      const weight=ease((stage-13)/3);
      b.clearRect(-300,-220,600,440);
      b.save();
      b.globalAlpha=1-weight;
      cobFrame(b,this.art,min(Math.round(frame),start+15));
      b.globalAlpha=weight;
      b.globalCompositeOperation='lighter';
      cobFrame(b,this.art,start+16);
      b.restore();
      c.drawImage(b.canvas,-300,-220);
    }
  }

  class Kernels {
    constructor(art){
      this.art=art;this.count=3;
      this.grains=[];
      // Three, four and three rings respectively. Project each loose grain
      // from the same position as its attachment on the tilted ear.
      for(let row=0;row<10;row++){
        const part=row<3?0:row<7?1:2;
        const start=[0,3,7][part],length=[3,4,3][part];
        const at=part+.028+.61*(row-start)/(length-1);
        const along=-167+35*row;
        const radius=71-46*ease(clip((12-along)/212))-34*ease(clip((along-75)/111))-(row===9?5:0);
        for(let j=0;j<4;j++){
          const seed=row*5+j;
          const a=(j-3)*TAU/12+.15*sin(along/106);
          const y=radius*sin(a);
          const z=8+6*cos(along/113)+10*ease(clip((-along-30)/150))+radius*cos(a);
          this.grains.push({at,row,
            x0:along*.778+y*.628,y0:along*.429-y*.531-z*.731+row/10*(16-along/20.8)*.731,
            x:-200+row*34+(j-2)*17+sin(seed*1.91)*23,
            y:70+row*5.2+j*19+cos(seed*2.51)*13,
            size:37+cos(seed*3)*3,angle:seed*2.29,spin:sin(seed*13)*3.4,
            duration:.27+sin(seed*3)*.056});
        }
      }
      this.grains.sort((a,b)=>a.y-b.y);
    }
    aim(i){return {x:[-.49,-.04,.43][i],y:[-.23,-.08,.064][i]};}
    draw(c,p){
      let rings=0;
      for(const g of this.grains)if(p>=g.at)rings=max(rings,g.row+1);
      cobFrame(c,this.art,48+rings);
      for(const g of this.grains){
        if(p<g.at)continue;
        const t=clip((p-g.at)/g.duration);
        const roll=1-(1-t)**2;
        const x=mix(g.x0,g.x,roll);
        const flight=min(1,t/.77);
        const contact=mix(g.y0+58,g.y,flight);
        const lift=(1-flight)*58+sin(PI*flight)*58+sin(PI*clip((t-.77)/.23))*10;
        const y=contact-lift;
        if(t>.42){
          c.save();
          c.globalAlpha*=clip((t-.42)*2.6);
          oval(c,x+4,contact+11,17,7,'#79390447');
          oval(c,x+2,contact+10,11,4,'#68270250');
          c.restore();
        }
        sprite(c,this.art['cut-corn'],x,y,g.size,g.size*(1+.12*sin(roll*TAU)),g.angle+roll*g.spin);
      }
    }
  }

  class Wedges {
    constructor(art){
      this.art=art;this.count=3;
      // All three pieces use the same local coordinates with their rind below.
      // Cache the mask so the cast shadow follows the cut edges, too.
      this.sections=[0,-1,1].map(side=>{
        const part=layer();part.translate(R,R);
        part.beginPath();part.moveTo(0,-1.5);part.lineTo(-194,110);
        part.lineTo(-194,182);part.lineTo(194,182);part.lineTo(194,110);
        part.closePath();part.clip();
        sprite(part,art['bare-orange'],0,0,343,346,side*TAU/3);
        return part.canvas;
      });
    }
    aim(i){return {x:[0,-.32,.32][i]||0,y:-.2};}
    draw(c,p){
      const {a,b}=c.getTransform(),scale=Math.hypot(a,b);
      // Roll around each segment's own centre, exposing the full cut face
      // along the same chord as the outer membrane tucks underneath.
      for(let i=2;i>=0;i--){
        const f=ease(clip(p-i)),side=[0,-1,1][i];
        const x=side*f*119,y=side?-f*21:f*45;
        const angle=-side*(TAU/3-.35*f),spring=sin(PI*f);
        c.save();c.translate(x,y-5-spring*14);c.rotate(angle);
        c.shadowColor='#84380780';c.shadowOffsetY=(12+spring*10)*scale;c.shadowBlur=(17+spring*12)*scale;
        if(f<1){
          c.save();
          c.globalAlpha*=1-ease(clip((f-.74)/.26));
          c.translate(0,104*f);c.scale(1-.25*f,1-.74*f);
          c.drawImage(this.sections[i],-R,-R);
          c.restore();
        }
        if(f>0){
          c.translate(0,68+f*9);
          c.scale(1,f);
          sprite(c,this.art['cut-orange'],2,-7,265,207,.398);
        }
        c.restore();
      }
    }
  }

  window.KitchenPrep=class {
    constructor(art,task){
      this.kind=task.kind;
      this.tapSpeed=task.kind==='corn'?2.8:4.9;
      const key=task.kind;
      this.up=task.peel&&key==='strawberry';
      this.peel=!!task.peel;
      this.model=task.peel ?
        key==='strawberry'?new Calyx(art):key==='corn'?new Husk(art):new Skin(art,key) :
        key==='orange'?new Wedges(art):key==='corn'?new Kernels(art):
          new Slices(art,key,art[({strawberry:'bare-strawberry',banana:'banana-peeled'})[key]||key]);
      this.count=this.model.count;
      this.steps=0;
      this.shown=0;
      this.pull=0;
      this.upwards=this.up;
    }
    drag(dx,dy){
      if(!this.pull)this.upwards=this.peel?this.up:dy<0;
      const span=this.peel?(this.up?-dy:dy):max(abs(dy),abs(dx)*.78);
      this.pull=clip(span/.84);
      return this.pull>=1;
    }
    commit(){
      this.steps++;
      this.pull=0;
      return this.steps/this.count;
    }
    cancel(){this.pull=0;}
    finishTime(){return max(.96,(this.count-this.shown)/this.tapSpeed+.42);}
    update(dt){
      const target=this.steps+this.pull;
      const step=min(dt,.08);
      // Keep slow drags attached. Short taps and the last part of a stroke finish visibly.
      const speed=this.pull?24:this.tapSpeed;
      const delta=(target-this.shown)*(1-Math.exp(-step*(this.pull?34:11)));
      this.shown+=max(-step*speed,min(delta,step*speed));
      if(abs(target-this.shown)<.014)this.shown=target;
    }
    aim(){return this.model.aim(min(this.steps,this.count-1));}
    draw(c,x,y,r){
      c.save();c.translate(x,y);c.scale(r/R,r/R);
      this.model.draw(c,this.shown,this.upwards);
      c.restore();
    }
  };
})();
