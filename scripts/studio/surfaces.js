import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";

// A single cast surface from the outer rim down to the drain.
export function basin(width,depth) {
  const opening=Math.min(width-.084,.566);
  const pos=[],indices=[];
  const rings=[
    [width,depth,.819,.012,0],[width,depth,.855,.012,0],
    [width-.005,depth-.005,.862,.013,0],
    [opening+.023,depth-.118,.862,.044,.026],
    [opening,depth-.142,.856,.046,.026],
    [opening-.018,depth-.161,.782,.061,.026],
    [opening-.056,depth-.195,.759,.063,.026],
    [.075,.075,.751,.036,.01]
  ];
  const steps=7, count=4*(steps+1);
  rings.forEach(([w,d,y,r,z],i)=>{
    for(let corner=0;corner<4;corner++) {
      const x0=(corner===0||corner===3?1:-1)*(w/2-r);
      const z0=(corner<2?1:-1)*(d/2-r);
      for(let j=0;j<=steps;j++) {
        const a=(corner+j/steps)*Math.PI/2;
        pos.push(x0+Math.cos(a)*r,y,z+z0+Math.sin(a)*r);
      }
    }
    if(!i) return;
    for(let j=0;j<count;j++){
      const a=i*count+j,b=i*count+(j+1)%count;
      indices.push(a-count,a,b,b,b-count,a-count);
    }
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function roundedPanel(w,h,r) {
  const x=w/2,y=h/2;
  const path=new T.Shape();
  path.moveTo(-x+r,-y);
  path.lineTo(x-r,-y);
  path.absarc(x-r,-y+r,r,-Math.PI/2,0);
  path.lineTo(x,y-r);
  path.absarc(x-r,y-r,r,0,Math.PI/2);
  path.lineTo(-x+r,y);
  path.absarc(-x+r,y-r,r,Math.PI/2,Math.PI);
  path.lineTo(-x,-y+r);
  path.absarc(-x+r,-y+r,r,Math.PI,Math.PI*1.5);
  return new T.ShapeGeometry(path,16);
}

// Bake wall corner occlusion and warm strip light falloff once per configuration.
export function slab(w,h,x,y,vx,width,night,floor=false) {
  const geo=new T.PlaneGeometry(w,h,10,12);
  const pos=geo.attributes.position;
  const rgb=[];
  for(let i=0;i<pos.count;i++) {
    const u=pos.getX(i)+x,v=y+(floor?-1:1)*pos.getY(i);
    const edge=Math.max(0,Math.min(1.8-Math.abs(u),v,floor?4:2.78-v));
    const ambient=.92-.69*Math.exp(-edge*6);
    const dx=Math.max(0,Math.abs(u-vx)-width/2);
    const distance=Math.hypot(dx,Math.max(0,Math.abs(v-.585)-.232));
    const contact=floor?0:.62*Math.exp(-distance*9);
    const glow=Math.exp(-Math.abs(v-2.67)*6)*(night?3:.82);
    const under=Math.exp(-dx*11-Math.abs(v-.24)*6)*(night?2.45:.95);
    const warm=floor?under*.45:under+glow;
    const a=ambient*(1-contact);
    rgb.push(a+warm,a+warm*.63,a+warm*.31);
  }
  geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
  return geo;
}

// Preserve each interactive group so picking never crosses product boundaries.
export function batch(parent,geometries) {
  const batches=new Map();
  for(const item of parent.children) {
    if(item.isGroup&&item.userData.slot) batch(item,geometries);
    if(!item.isMesh||item.isInstancedMesh||item.isReflector||item.material.transparent||item.geometry.attributes.color) continue;
    const key=[item.material.id,item.castShadow,!!item.geometry.index,Object.keys(item.geometry.attributes).sort()].join(":");
    if(!batches.has(key)) batches.set(key,[]);
    batches.get(key).push(item);
  }
  for(const items of batches.values()) {
    if(items.length<2) continue;
    const chunks=items.map(item=>{
      item.updateMatrix();
      return item.geometry.clone().applyMatrix4(item.matrix);
    });
    const combined=mergeGeometries(chunks);
    chunks.forEach(g=>g.dispose());
    if(!combined) continue;
    geometries.add(combined);
    const output=new T.Mesh(combined,items[0].material);
    output.castShadow=items[0].castShadow;
    output.receiveShadow=items[0].receiveShadow;
    parent.remove(...items);
    parent.add(output);
  }
}
