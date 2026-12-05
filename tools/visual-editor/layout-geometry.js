/* Design-space geometry. All inputs/outputs are logical pixels, never display zoom. */
(() => {
  'use strict';
  const width=410,height=502,inset=8,radius=54,targetSize=44;
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  const same=(a,b)=>['x','y','w','h'].every(k=>a[k]===b[k]);
  const rect=({x,y,w,h})=>({x,y,w,h});
  const valid=r=>r&&['x','y','w','h'].every(k=>Number.isInteger(r[k]))&&
    r.w>0&&r.h>0&&r.x>=0&&r.y>=0&&r.x+r.w<=width&&r.y+r.h<=height;
  function safe(r){
    if(!valid(r))return false;
    const right=width-inset,bottom=height-inset;
    return [[r.x,r.y],[r.x+r.w,r.y],[r.x,r.y+r.h],[r.x+r.w,r.y+r.h]]
      .every(([x,y])=>x>=inset&&x<=right&&y>=inset&&y<=bottom&&
        (x-clamp(x,inset+radius,right-radius))**2+(y-clamp(y,inset+radius,bottom-radius))**2<=radius**2);
  }
  const overlap=(a,b)=>Math.min(a.x+a.w,b.x+b.w)>Math.max(a.x,b.x)&&
    Math.min(a.y+a.h,b.y+b.h)>Math.max(a.y,b.y);
  function group(list){
    const x=Math.min(...list.map(r=>r.x)),y=Math.min(...list.map(r=>r.y));
    return {x,y,w:Math.max(...list.map(r=>r.x+r.w))-x,h:Math.max(...list.map(r=>r.y+r.h))-y};
  }
  function transform(r,from,to){
    const x=Math.round(to.x+(r.x-from.x)*to.w/from.w),y=Math.round(to.y+(r.y-from.y)*to.h/from.h);
    return {x,y,w:Math.max(1,Math.round(to.x+(r.x+r.w-from.x)*to.w/from.w)-x),
      h:Math.max(1,Math.round(to.y+(r.y+r.h-from.y)*to.h/from.h)-y)};
  }
  function move(r,dx,dy){
    return {...r,x:clamp(Math.round(r.x+dx),0,width-r.w),y:clamp(Math.round(r.y+dy),0,height-r.h)};
  }
  function resize(r,edge,dx,dy,aspect){
    const left=edge.includes('w'),right=edge.includes('e'),top=edge.includes('n'),bottom=edge.includes('s');
    const minW=Math.min(12,r.w),minH=Math.min(12,r.h);
    let w=r.w+(right?dx:left?-dx:0),h=r.h+(bottom?dy:top?-dy:0);
    const anchorX=left?r.x+r.w:right?r.x:r.x+r.w/2;
    const anchorY=top?r.y+r.h:bottom?r.y:r.y+r.h/2;
    const maxW=left?anchorX:right?width-anchorX:2*Math.min(anchorX,width-anchorX);
    const maxH=top?anchorY:bottom?height-anchorY:2*Math.min(anchorY,height-anchorY);
    if(aspect){
      const desired=!(left||right)?h/r.h:!(top||bottom)||Math.abs(w/r.w-1)>=Math.abs(h/r.h-1)?w/r.w:h/r.h;
      const scale=clamp(desired,Math.max(minW/r.w,minH/r.h),Math.min(maxW/r.w,maxH/r.h));
      w=Math.round(r.w*scale);h=Math.round(r.h*scale);
    }else{
      w=clamp(Math.round(w),minW,Math.floor(maxW));h=clamp(Math.round(h),minH,Math.floor(maxH));
    }
    return {x:Math.round(anchorX-(left?w:right?0:w/2)),y:Math.round(anchorY-(top?h:bottom?0:h/2)),w,h};
  }
  function snapCoordinate(points,targets,grid,threshold=4){
    let best=null;
    for(const point of points)for(const target of targets){
      const delta=target-point;
      if(Math.abs(delta)<=threshold&&(!best||Math.abs(delta)<Math.abs(best.delta)))best={delta,guide:target};
    }
    const lead=points[0];
    return best||{delta:grid?Math.round(lead/grid)*grid-lead:0,guide:null};
  }
  globalThis.ProtonLinkLayout=Object.freeze({width,height,inset,radius,targetSize,clamp,same,rect,valid,safe,overlap,group,transform,move,resize,snapCoordinate});
})();
