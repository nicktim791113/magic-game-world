"""Generate the interactive corn model and animation sheets offline.
Run python tools/corn.py from this game with numpy, numba, scipy and Pillow.
No 3D engine or dependencies are downloaded by the game.
"""
import sys
from pathlib import Path
import numpy as np
from numpy import sin,cos,pi
from numba import njit
from PIL import Image
from scipy.ndimage import gaussian_filter

OUT=Path("output/corn3d")
OUT.mkdir(exist_ok=True,parents=True)
ART=Path("assets/royal")
W,H=600,440
SS=2
FRAMES=16
def unit(x):
    return x/np.maximum(1.e-8,np.linalg.norm(x,axis=-1,keepdims=True))
def vector(x,y,z):
    return np.stack(np.broadcast_arrays(x,y,z),axis=-1)
def col(a):
    return a[...,None]
def clamp(x):
    return np.clip(x,0.,1.)
def curve(x):
    t=clamp(x)
    return t*t*(3.-2.*t)
def orientation(eye):
    z=unit(np.array(eye,dtype=float))
    x=unit(np.cross([0.,0.,1.],z))
    return np.stack([x,np.cross(x,z),z],axis=1)
CAM=orientation([.525,-.65,.78])
origin=np.array([0,0,86])
def add_grid(parts,pos,rgb,mat,normal=None):
    if normal is None:
        normal=unit(np.cross(np.gradient(pos,axis=0),np.gradient(pos,axis=1)))
    a,b=pos.shape[:2]
    v=np.concatenate([pos,normal,rgb+np.zeros_like(pos),np.full((a,b,1),mat)],axis=2)
    i=np.arange(a*b).reshape(a,b)[:-1,:-1].ravel()
    tri=i[:,None]+np.array([0,b,1,1,b,b+1])
    parts.append((v.reshape(-1,10),tri.reshape(-1,3)))
def combine(parts):
    vertices=[];indices=[]
    n=0
    for v,i in parts:
        vertices.append(v);indices.append(i+n);n+=len(v)
    return np.concatenate(vertices).astype('f'),np.concatenate(indices).astype('i')
def signed(t,e):
    return np.sign(t)*abs(t)**e
def egg(parts,x,y,z,rad,angle,color,ex=.77,mat=1,n=12):
    a,b=np.mgrid[-pi/2:pi/2:complex(n+1),0:pi*2:complex(n*2+1)]
    def basis(e,sz):
        i,j,k=sz
        u=signed(cos(a)*cos(b),e)*i
        v=signed(cos(a)*sin(b),e)*j
        w=signed(sin(a),e)*k
        return vector(u,v*cos(angle)+w*sin(angle),w*cos(angle)-v*sin(angle))
    xyz=basis(ex,rad)
    normal=unit(basis(2.-ex,1/np.array(rad)))
    tint=np.array(color)*col(1-.085*(1-sin(a)))
    add_grid(parts,xyz+[x,y,z],tint,mat,normal)

# The profile is shared by pith, kernel seats and all three leaf surfaces.
# Ten plump rings remain readable at the phone's 180 px working size.
RINGS=10
AROUND=12
CENTRES=np.linspace(-167,148,RINGS)
def profile(x):
    return 91-46*curve((12-x)/212)-34*curve((x-75)/111)
def axis(x):
    return 94+6*cos(x/113)+10*curve((-x-30)/150)
def shoulder(x,index):
    return 113.-65*clamp((x-83)/100)**2.52-index*6.5*(1.-.55*curve((x-159)/23))
def body():
    core=[]
    x,a=np.mgrid[-184.:176.:205j,0:2*pi:201j]
    r=(profile(x)-23)*np.sqrt(1-clamp((abs(x)-146)/(np.where(x<0,38,30)))**3)
    k=(a-.15*sin(x/106))*AROUND/(2*pi)
    u=(x+167-3.1*sin(np.round(k)%AROUND*1.35))*(RINGS-1)/315
    d=np.hypot(2*(u-np.round(u)),2*(k-np.round(k)))
    socket=np.exp(-(d/.53)**3)*curve((182-abs(x))/20)
    lip=np.exp(-((d-.64)/.25)**2)*curve((182-abs(x))/20)
    r+=lip*2.0-socket*4.5
    pith=[251,211,135]-col(socket)*[20,56,53]+col(lip)*[5,21,16]
    add_grid(core,vector(x,r*sin(a),axis(x)+r*cos(a)),pith,2)
    # Rounded green calyx, short stalk and lighter end grain.
    egg(core,171,0,94,[23,54,54],0,[122,175,31],.88,6,25)
    egg(core,198,0,94,[29,30,30],0,[160,189,34],.58,6,24)
    egg(core,226,0,94,[4,24,24],0,[216,213,75],.82,6,20)
    rng=np.random.default_rng(773)
    kernels=[]
    for j,x0 in enumerate(CENTRES):
        group=[]
        for k in range(AROUND):
            a=2*pi*k/AROUND+.15*sin(x0/106)+rng.uniform(-.022,.022)
            x=x0+3.1*sin(k*1.35)+rng.uniform(-1.45,1.45)
            r=profile(x)
            size=np.array([21.4,(r-6)*.288,23.0])*rng.uniform(.967,1.052,3)
            t=r-20+rng.normal(0,1.1)-(4.5 if j==RINGS-1 else 0)
            lit=rng.random()
            egg(group,x,t*sin(a),axis(x)+t*cos(a),size,a,[273,169+lit*31,15+lit*22],.855,1,20)
        # Round off the last ring beneath the inner leaf. Using the same
        # profile here prevents highlights peeking through the green surface.
        vertices,triangles=combine(group)
        x=vertices[:,0]
        axis_z=axis(x)
        radial=vertices[:,1:3].copy()
        radial[:,1]-=axis_z
        radius=np.linalg.norm(radial,axis=1)
        limit=shoulder(x,2)-2.
        excess=radius-limit
        inset=.5*(excess+np.sqrt(excess**2+1.4))
        vertices[:,1:3]-=radial*col(inset/np.maximum(.01,radius))
        kernels.append((vertices,triangles))
    return [combine(core)],kernels

def silk(parts,progress):
    # Three tapered locks fan out from a common point inside the tip.
    s,phi=np.mgrid[0:1:65j,0:2*pi:17j]
    locks=[
        [(-3,0),(-36,-6),(-95,-57),(-94,-8),(-93,8),(-68,-2),(-84,-11)],
        [(-4,1),(-59,-21),(-33,-68),(-14,-55),(-3,-47),(-15,-37),(-17,-45)],
        [(-2,4),(-64,-8),(-88,-86),(-48,-83),(-32,-82),(-36,-65),(-45,-67)]]
    for i,points in enumerate(locks):
        start=np.array([-165,0,115])
        length=1.-curve((progress-.76)/.24)
        if length<.01: return
        # Two joined Beziers per lock. Start behind the tip kernels.
        xy=np.zeros(s.shape+(2,))
        for j in range(2):
            a,b,c,d=np.array(points[3*j:3*j+4])
            u=col(clamp(2*s-j))
            piece=(1-u)**3*a+3*u*(1-u)**2*b+3*u*u*(1-u)*c+u**3*d
            xy=np.where(col((s<.5)==(j==0)),piece,xy)
        form=vector(xy[:,:,0],xy[:,:,1],-15+21*s+6*i)
        pos=start+length*(form@CAM.T)
        tangent=unit(np.gradient(pos,axis=0))
        lat=unit(np.cross(tangent,CAM[:,2]))
        norm=np.cross(lat,tangent)
        rad=(6.9-.5*i)*(1.-s)**.96*length
        pos+=col(rad)*(lat*col(cos(phi))+norm*col(sin(phi)))
        add_grid(parts,pos,[259,169+i*18,27],7)

def husk(parts,index,f):
    # Each strip is parameterized from tip to stem, and across its width.
    t,v=np.mgrid[0:1:129j,-1:1:145j]
    x=-196+378*t+[0,24,5][index]*(1-t)+v*v*(13*(1-t)**6-3*t**5)
    start=.039+.961*curve(t/.358)**.62
    end=curve((186.-x)/36)**.65
    # Broad rounded shoulders taper continuously into the green collar.
    neck=curve((x-78)/48)
    rad=profile(x-17*np.tanh(x/45))+[22.,15.,9.][index]+7*curve((-x-108)/61)
    rad=rad*(1-neck)+shoulder(x,index)*neck
    # The overlapping S-curves are cut to reveal a V of gold at the tip.
    half=[.81,1.035,1.02][index]*start*(1+.26*curve((t-.73)/.25))
    center=[-1.03,-2.07,.4][index]+[-.444,-.05,.152][index]*cos(pi*t)+[.25,.05,-.176][index]*sin(2*pi*t-1.95)
    angle=center+v*half-.088*sin(pi*t)
    if index==1: angle+=.51*(1.-start)-.10*sin(pi*t)
    if index==2: angle+=.068*sin(pi*t)
    ridge=v-.16*sin(4*t)-.095
    keel=np.exp(-(ridge/.064)**2)
    edge=curve((abs(v)-.85)/.15)
    rib=.6*sin(ridge*9)+.16*sin(ridge*21)
    rad+=(rib+2.25*keel+3.6*edge)*start*end+15*(1-start)**4
    # Keep the original three-step gesture, moving crease and release timing.
    side=1 if index==2 else -1
    sweep=curve((f*1.58-t*.86)/.49)
    free=curve((f*1.58-t*.86-.19)/.53)
    angle+=side*sweep*[1.11,.31,.61][index]
    rad+=sin(sweep*pi)*[39.,26.,37.][index]
    y=rad*sin(angle)
    z=axis(x)+rad*cos(angle)
    spread=side*(153+37*sin(pi*t)-43*t)
    roll=sin(pi*free)
    x+=free*(49-34*t)+roll*28
    y+=(spread+(-v if index==2 else v)*(43+18*sin(pi*t))*start*(.2+.8*end)-y)*free
    z+=(23+23*v*v*start+57*(1-t)**6+(rib+keel*2)*start-z)*free+roll*[59,24,40][index]
    drop=curve((f-.784)/.216)
    x+=(95-x)*drop*.42
    y+=side*drop*71
    z+=drop*(58 if index!=2 else 9)
    z=np.where(z>13,z,13.-13.*np.tanh((13.-z)/13.))
    color=np.array([[72,152,21],[42,134,31],[82,149,23]][index])
    light=curve((v+.17+.33*sin(6*t))/.74)
    accent=curve((ridge-.08)*40)*curve((.5-ridge+sin(t*6)*.38)*39)
    rgb=color+col(light)*[32,17,-2]+col(accent)*[39,22,0]
    rgb+=col(edge+keel*.96)*[96,52,11]+col(free)*[24,12,2]
    rgb-=col(np.exp(-((ridge+.079)/.027)**2))*[64,67,13]
    rgb+=col(curve((v-.62)*28)*curve((.8-v+.16*sin(10*t))*46))*[24,14,1]
    rgb+=col(curve((t-.6)/.4))*[27,12,4]-col(1.-curve((v+1.)/.45))*[34,11,-3]
    add_grid(parts,vector(x,y,z),rgb,3+index)

@njit(cache=True,fastmath=True)
def raster(verts,tri,attrs,h,w,main):
    depth=np.full((h,w),-9999.,np.float32)
    data=np.zeros((h,w,7 if main else 0),np.float32)
    for idx in range(len(tri)):
        a,b,c=tri[idx]
        x,y,z=verts[a]
        u,v,t=verts[b]
        p,q,s=verts[c]
        x0=max(0,int(min(x,u,p)));x1=min(w,int(max(x,u,p))+1)
        y0=max(0,int(min(y,v,q)));y1=min(h,int(max(y,v,q))+1)
        u-=x;v-=y;p-=x;q-=y
        det=u*q-v*p
        if abs(det)<1.e-7: continue
        for j in range(y0,y1):
            for i in range(x0,x1):
                m=((i-x)*q-(j-y)*p)/det
                n=((j-y)*u-(i-x)*v)/det
                if m<0 or n<0 or m+n>1: continue
                r=1.-m-n
                d=z*r+t*m+s*n
                if d<depth[j,i]:continue
                depth[j,i]=d
                if main:
                    for k in range(7):
                        data[j,i,k]=attrs[a,k+3]*r+attrs[b,k+3]*m+attrs[c,k+3]*n
    return depth,data

@njit(cache=True,fastmath=True)
def lighting(frame,mask,shadow,positions,material,rot,view,ldir,half,scale,strength):
    for y in range(frame.shape[0]):
        for x in range(frame.shape[1]):
            px,py,pz=positions[y,x]
            u=px*rot[0,0]+py*rot[1,0]+pz*rot[2,0]
            v=px*rot[0,1]+py*rot[1,1]+pz*rot[2,1]
            i=round(u*scale+shadow.shape[1]*.5)
            j=round(v*scale+shadow.shape[0]*.5)
            hit=0.
            if 0<=j<shadow.shape[0] and 0<=i<shadow.shape[1]:
                d=px*ldir[0]+py*ldir[1]+pz*ldir[2]
                hit=min(1.,max(0.,(shadow[j,i]-d-.92)*.49))
            nx,ny,nz,r,g,b,mat=material[y,x]
            if mat<.5:
                mask[y,x]+=hit
                continue
            inv=1/np.sqrt(nx*nx+ny*ny+nz*nz+1.e-10)
            facing=(nx*view[0]+ny*view[1]+nz*view[2])*inv
            if facing<0:inv=-inv
            nl=(nx*ldir[0]+ny*ldir[1]+nz*ldir[2])*inv
            h=max(0.,(nx*half[0]+ny*half[1]+nz*half[2])*inv)
            diffuse=(.055+.68*max(nl,0.)+.265*min(1.,max(0.,(nl-.33)*24.)))*(1.-hit)
            spec=(h**18*.14+h**105*.79)*(1.-hit)*max(nl,0.)
            if mat>2.5:spec=(h**15*.115+h**65*.19)*(1.-hit)
            elif mat>1.5:spec*=.22
            frame[y,x,0]+=strength*(r*diffuse+spec*225)
            frame[y,x,1]+=strength*(g*diffuse+spec*226)
            frame[y,x,2]+=strength*(b*diffuse+spec*221)
            mask[y,x]+=hit
@njit(cache=True,fastmath=True)
def ink(frame,alpha,depth,data,ss,stroke):
    """Ink only silhouettes, creases and overlaps in camera space.
    The line is wider against the board than between touching kernels.
    """
    h,w=depth.shape
    ink=np.empty_like(frame)
    outer=round(4.15*ss*stroke)
    inner=round(2.5*ss*stroke)
    for y in range(h):
        for x in range(w):
            m=round(data[y,x,6])
            ink[y,x]=frame[y,x]
            if x<outer or x>=w-outer or y<outer or y>=h-outer:continue
            offset=(outer if m==0 else inner)
            nearest=0
            difference=0.
            for dx,dy in [(0.,1.),(0.,-1.),(1.,0.),(-1.,0.),(.707,.707),(-.707,.707),(.707,-.707),(-.707,-.707)]:
                j=y+round(offset*dy)
                i=x+round(offset*dx)
                other=round(data[j,i,6])
                if not other:continue
                if m==0:
                    if other==7:
                        j=y+round(inner*dy)
                        i=x+round(inner*dx)
                        if round(data[j,i,6])!=7: continue
                    nearest=other
                    break
                if other!=m and depth[j,i]>=depth[y,x]-2.:
                    nearest=other
                if m==other:
                    difference=max(difference,depth[j,i]-depth[y,x])
            if not m and nearest:
                ink[y,x,0]=152 if nearest==7 else 103 if nearest<3 else 78
                ink[y,x,1]=48
                ink[y,x,2]=11
                alpha[y,x]=255.
            elif m and (nearest or difference>15.):
                if m==1 and not nearest:
                    amount=min(.59,(difference-15.)*.045)
                    r,g,b=169,66,0
                else:
                    amount=.93 if nearest else .66
                    r,g,b=(67,57,11) if m>=3 and m<7 else (141,65,8)
                ink[y,x,0]=frame[y,x,0]*(1.-amount)+r*amount
                ink[y,x,1]=frame[y,x,1]*(1.-amount)+g*amount
                ink[y,x,2]=frame[y,x,2]*(1.-amount)+b*amount
    return ink

def render(parts,ground=True,shelled=0,stroke=1.):
    v,tr=combine(parts)
    if shelled:
        # As the supporting rows go, the lighter tip tilts down first.
        frac=shelled/RINGS
        v[:,2]-=frac*(16.-10.*v[:,0]/208.)
    w,h=W*SS,H*SS
    pos=v[:,:3]-origin.astype('f')
    screen=pos@CAM.astype('f')
    screen[:,:2]=screen[:,:2]*SS+[w/2,h/2]
    depth,attrs=raster(screen,tr,v,h,w,True)
    empty=depth<-9000
    y,x=np.mgrid[-h//2:h//2,-w//2:w//2].astype('f')/SS
    depth[empty]=((-origin[2]-x*CAM[2,0]-y*CAM[2,1])/CAM[2,2])[empty]
    xyz=vector(x,y,depth)@CAM.T.astype('f')
    frame=np.zeros((h,w,3),np.float32)
    mask=np.zeros((h,w),np.float32)
    count=18
    view=CAM[:,2]
    for k in range(count):
        t=2.39996*k
        rad=np.sqrt((k+.5)/count)
        sun=unit(np.array([-.58+.49*rad*cos(t),-.38+.39*rad*sin(t),1.15]))
        rot=orientation(sun)
        scale=1.6
        lightpos=pos@rot.astype('f')
        dim=1024
        lightpos[:,:2]=lightpos[:,:2]*scale+dim/2
        shadow,_=raster(lightpos,tr,v,dim,dim,False)
        lighting(frame,mask,shadow,xyz,attrs,rot,view,sun,unit(view+sun),scale,.76/count)
    ao=1.-mask/count
    normals=attrs[:,:,:3]
    nv=normals@view.astype('f')
    normals*=np.sign(nv)[:,:,None]
    rgb=attrs[:,:,3:6]
    rim=clamp(normals@unit(np.array([-.12,.94,.61],dtype='f')))
    fill=clamp(normals@unit(np.array([1.,-.43,.11],dtype='f')))
    frame+=rgb*((.31+col(ao)*.122)+col(fill)*.21+col(rim)*.26)
    frame+=col(rim**4)*(49.+col(ao)*12.)+[8,1,0]
    frame+=col(fill**13)*28.+col((1.-clamp(abs(nv)))**3)*16.
    frame+=col(clamp(-normals[:,:,2]))*[13.,4.,1.]
    # Saturated warm bounce and crisp painted highlight inside a broad shine.
    mat=attrs[:,:,6]
    yellow=((mat>.5)&(mat<1.5))|(mat>6.5)
    leaf=(mat>2.5)&(mat<6.5)
    frame[yellow,0]=frame[yellow,0]*.64+107
    frame[yellow,1]=frame[yellow,1]*.89+27
    frame[yellow,2]=frame[yellow,2]*.82+2
    frame[leaf,1]+=7
    sparkle=normals@unit(np.array([-.14,-.537,.85],dtype='f'))
    frame+=col(curve((sparkle-.974)/.022)*clamp(ao*1.7)*yellow)*[67,74,126]
    alpha=np.full((h,w),255.,'f')
    if ground:
        opacity=gaussian_filter(mask/count,SS*9)*.215+gaussian_filter(mask/count,SS*2)*.125
        for dx,dy,a,b,k in [(9,63,165,45,.52),(1,59,153,22,.58)]:
            opacity+=np.exp(-(((x-dx)*.878+(y-dy)*.478)**2/a**2+
                              ((x-dx)*.478-(y-dy)*.878)**2/b**2))*k
        opacity*=curve((W/2-abs(x))/32)*curve((H/2-abs(y))/26)
        alpha[empty]=np.minimum(opacity[empty],.83)*255.
        frame[empty]=[87,39,11]
    else:alpha[empty]=0.
    frame=ink(frame,alpha,depth,attrs,SS,stroke)
    pixels=np.concatenate([frame,col(alpha)],axis=2).clip(0,255).astype('uint8')
    return Image.fromarray(pixels).resize((W,H),Image.Resampling.LANCZOS)

CORE,ROWS=body()
def pose(n,ground=True):
    parts=CORE+ROWS[max(0,n-48):]
    if n<48: silk(parts,n/48)
    for i in range(2,-1,-1):
        if n<(i+1)*FRAMES:
            husk(parts,i,max(0,n/FRAMES-i))
    return render(parts,ground,max(n-48,0))
def grain():
    # A free kernel uses the same rounded body and painted highlight as the ear.
    parts=[]
    egg(parts,0,0,86,[99,110,113],-.42,[272,184,23],.78,1,54)
    v,_=parts[0]
    v[:,:2]*=col(.78+.22*curve((v[:,2]-5)/108))
    img=render(parts,False,stroke=2.15)
    return img.crop(img.getbbox())

def generate(n):
    pose(n).save(OUT/f'pose{n}.png',compress_level=1)
    if n==0:
        grain().save(ART/'cut-corn.webp',quality=95,method=6)
        wrapped=pose(n,False)
        wrapped.crop(wrapped.getbbox()).save(ART/'corn.webp',quality=93,method=6)
    return n

def write_atlas():
    # 4 x 4 per leaf, then 4 x 3 for the 11 shelling poses.
    for i in range(4):
        w,h=510,374
        sheet=Image.new('RGBA',(4*w,(4 if i<3 else 3)*h))
        for j in range(16 if i<3 else RINGS+1):
            with Image.open(OUT/f'pose{i*16+j}.png') as pose_img:
                cell=pose_img.resize((w,h),Image.Resampling.LANCZOS)
                sheet.paste(cell,(j%4*w,j//4*h))
        sheet.save(ART/f'cob-{i}.webp',method=5,quality=90)

if __name__=="__main__" and len(sys.argv)==1:
    from multiprocessing import Pool
    with Pool(4) as pool:
        for n in pool.imap_unordered(generate,range(49+RINGS)):
            print('Rendered',n,flush=True)
    write_atlas()
elif __name__=="__main__":
    import time
    for num in sys.argv[1:]:
        n=int(num)
        t=time.time()
        im=pose(n) if n>=0 else grain()
        im.save(OUT/f'pose{n}.png')
        print(n,round(time.time()-t,2),flush=True)
