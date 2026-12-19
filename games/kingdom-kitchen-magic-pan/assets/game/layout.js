// The same CSS-pixel geometry drives artwork, pointer hit tests and the test API.
window.kitchenLayout = function (width, height, inset, state, recipes) {
  const { min, max } = Math;
  const left = inset.left, top = inset.top;
  const w = width - left - inset.right, h = height - top - inset.bottom;
  const cx = left + w/2, small = min(w,h), tall = w < h * .96;
  const grid = ['menu','book'].includes(state.mode);
  const seam = top + h * (tall ? .321 : grid ? .355 : .39);
  const edge = max(8, small * .028);
  const size = min(68, max(44, small * .091));
  const u = min(w/8.8, h/7.7, 103);
  const bottom = top+h-edge;
  const workH = bottom - seam;
  const cy = seam + workH * .505;
  const rx = left+w-edge;
  const button = (x,y,bw,bh) => ({x:x-bw/2,y:y-bh/2,w:bw,h:bh});
  const topBtn = i => button(rx-size/2-i*size*1.15, top+edge+size/2, size,size);
  const t = {
    backButton:button(left+edge+size/2,top+edge+size/2,size,size),
    voiceButton:topBtn(2), muteButton:topBtn(1), bgmButton:topBtn(0)
  };
  const large = min(max(48,u*1.03),h*.165);
  const mainButton = () => button(cx,bottom-large*.6,min(w*.73,large*4.4),large);
  const preferLeft = left+w*(tall?.215:.235);
  const preferRight = left+w*(tall?.775:.737);
  function vessel(x,y,scale,kind) {
    // Opening projected onto a horizontal ellipse, measured from the actual artwork.
    const isPot = kind === 'pot';
    const height = scale*(isPot?.657:.779);
    return {x, y:y-height*(isPot?.18:.205), rx:scale*(isPot?.329:.448),
      ry:height*(isPot?.229:.232), width:scale,height,mid:y,kind};
  }
  const dishKind = state.recipe.hot ? 'pot' : 'bowl';
  const hot = state.recipe.hot;
  const vesselWidth = (maxWidth, maxHeight) => min(maxWidth*(hot?1:.81),maxHeight/(hot?.657:.779));
  switch (state.mode) {
    case 'menu':
    case 'book': {
      const cols = tall ? 2 : 3, rows = 6/cols;
      const space = workH*.986/rows;
      const stride = min((w-2*edge)/cols,space*1.52);
      t.recipeButtons = recipes.map(({id},i)=>({
        id,...button(cx+(i%cols-(cols-1)/2)*stride, seam+workH*.034+space*(.5+Math.floor(i/cols)),stride*.965,space*.96)
      }));
      if (state.mode === 'menu') {
        const b = min(w*.29, size*2.75);
        t.stickerBookButton = button(rx-b/2,seam-size*.55,b,size*.94);
      }
      break;
    }
    case 'order': t.orderButton = mainButton(); break;
    case 'reward': t.againButton = mainButton(); break;
    case 'wash':
    case 'prep': {
      const s = min(w*(tall?.97:.65),workH*(state.mode==='wash'?1.22:1.33));
      t.board = {x:cx,y:cy+s*.012,w:s};
      t.food = {x:cx,y:cy-s*(state.mode==='wash'?.083:.059),rx:s*.294,ry:s*.26};
      break;
    }
    case 'cook':
    case 'pour': {
      const sw = vesselWidth(tall?w*.96:w*.555, workH*(tall?.545:.895));
      const x = tall?cx:preferRight;
      const y = tall?seam+workH*.326:cy;
      t.pot = t.target = vessel(x,y,sw,dishKind);
      const sx = tall?cx:preferLeft, sy = tall?seam+workH*.804:cy;
      if (state.mode==='cook') {
        const bw = min(w*(tall?.96:.423),workH*(tall?.83:1.27));
        t.board = {x:sx,y:sy,w:bw,h:min(workH*(tall?.38:.86),bw*.67)};
        const r = min(bw*.155,t.board.h*.32);
        t.pieces = state.portions.map((kind,i) => ({
          id:i+1,kind,x:sx+(i-1)*bw*.3,y:sy+(tall?-.02:i===1?-.14:.081)*bw,r,
          placed:state.placed.includes(i+1)
        }));
      } else t.source = {x:sx,y:sy,r:min(w*(tall?.25:.151),workH*(tall?.181:.315))};
      break;
    }
    case 'stir': {
      const bh = min(65,max(44,u*.875));
      t.assistButton = button(cx,bottom-bh*.55,bh*3.28,bh);
      const usable = workH-bh*1.12;
      t.pot = vessel(cx,seam+usable*.52,vesselWidth(w*.975,usable*.965),dishKind);
      break;
    }
    case 'ladle': {
      t.pot = vessel(tall?cx:left+w*.285,tall?seam+workH*.285:cy,
        vesselWidth(w*(tall?.88:.56),workH*(tall?.503:.849)),dishKind);
      const d = min(w*(tall?.59:.326),workH*(tall?.51:.735));
      t.target = vessel(tall?cx:left+w*.78,tall?seam+workH*.778:cy,d,'bowl');
      t.source = {x:t.pot.x,y:t.pot.y,r:t.pot.rx*.84};
      break;
    }
    case 'serve': {
      const scale = min(w*(tall?.53:.32),workH*(tall?.43:.68));
      t.source = {x:tall?cx:left+.24*w,y:tall?seam+.759*workH:cy+workH*.09,r:scale*.5};
      t.target = {x:tall?cx:left+w*.73,y:seam+workH*(tall?.173:.274),rx:scale*.69,ry:scale*.32};
      break;
    }
  }
  return {width,height,left,top,w,h,cx,cy,seam,workH,edge,size,u,tall,bottom,t};
};
