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

// A studio reflection probe sampled in view space. Bright window strips and
// dark returns read as distinct highlights even on a 12 mm cylindrical spout.
export function reflectionProbe() {
  const n=256, pixels=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
    const x=(i+.5)*2/n-1, y=(j+.5)*2/n-1;
    const z=Math.sqrt(Math.max(0,1-x*x-y*y));
    const u=Math.atan2(2*x*z,2*z*z-1), v=y*z*2;
    let value=.24+.24*v+.2*z;
    if(v<-.04) value=.23+.46*Math.abs(v);
    if(v>-.17 && v<-.07) value=.095;
    if(v>-.065 && v<-.044) value=.94;
    if(v>.84) value=.84;
    if(v>-.34 && v<.82) {
      if((u>-.96&&u<-.45)||(u>.34&&u<.51)||(u>1.65&&u<2.42)) value=.98;
      if((u>-1.4&&u<-.99)||(u>-.27&&u<-.17)||(u>.59&&u<.91)) value=.095;
      if(u>-.76&&u<-.73) value=.29;
    }
    value=Math.min(1,value+.45*(1-z)**4);
    const k=4*(j*n+i);
    pixels[k]=value*255;
    pixels[k+1]=value*253;
    pixels[k+2]=Math.min(255,value*(v<0?241:263));
    pixels[k+3]=255;
  }
  const t=new T.DataTexture(pixels,n,n);
  t.colorSpace=T.SRGBColorSpace;
  t.magFilter=T.LinearFilter;
  t.minFilter=T.LinearMipmapLinearFilter;
  t.generateMipmaps=true;
  t.needsUpdate=true;
  return t;
}

// Rounded closed sections with vertex occlusion, for the brushed stainless bowl.
export function steelBowl(w,d) {
  const geo=basin(w,d);
  const pos=geo.attributes.position, colors=[];
  const sections=[[w,d,.892],[w,d,.898],[w-.004,d-.004,.901],
    [w-.027,d-.027,.901],[w-.035,d-.035,.895],[w-.038,d-.038,.727],
    [w-.075,d-.075,.709],[.084,.084,.696]];
  for(let i=0;i<pos.count;i++){
    const [width,depth,h]=sections[Math.floor(i/32)];
    const angle=(Math.floor(i%32/8)+(i%8)/7)*Math.PI/2;
    const rad=i<192?.01:.022;
    const x=(i%32<8||i%32>=24?1:-1)*(width/2-rad)+Math.cos(angle)*rad;
    const z=(i%32<16?1:-1)*(depth/2-rad)+Math.sin(angle)*rad;
    pos.setXYZ(i,x,h,i>=224?z-.04:z);
    const light=[.7,.86,1,.94,.73,.25,.44,.76][Math.floor(i/32)];
    colors.push(light,light,light);
  }
  geo.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}
