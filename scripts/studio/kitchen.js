import * as T from "three";
import {steelBowl} from "./surfaces.js";
// Coordinates match the room shell. Hardware shares the same pick groups as the fronts.
export function kitchen({maps,mesh,box,rod,hose,material,product,glow,shade,stone,oak,chrome,black,linen,warm,shadow,metal,picks,state}) {
  const wood=state.style===2?oak:stone;
  const glass=material(0x101113,.13,.45);
  const steel=material(0xc7c7c5,.285,.64);
  const graphite=material(0x21201f,.62,.35);
  const clay=material(0x905137,.67);
  const counter=material(0xebe3d6,.35,0,stone.map);
  const cabinet=metal(picks.cabinet.color);
  function vessel(x,y,z,r,h,m) {
    const profile=[[0,0],[.6,0],[.68,.14],[.94,.56],[1,1],[.93,1],[.84,.58],[0,.2]];
    mesh(new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(a*r,b*h)),14),m,x,y,z);
  }
  const face=(x,y,z,w,h)=>{
    const panel=box(x,y,z,w-.006,h-.006,.028,cabinet,.003);
    const uv=panel.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++) {
      const u=uv.getX(i),v=uv.getY(i);
      uv.setXY(i,(v-.5)*h*.76+y*.76,(u-.5)*w*.85+x*.85);
    }
    if(y<.9) box(x,y+h/2-.012,z+.015,w-.013,.012,.004,graphite);
    if(picks.cabinet.id==="shaker"){
      for(const dir of [-1,1]){
        box(x+dir*(w/2-.031),y,z+.018,.053,h-.01,.015,cabinet);
        box(x,y+dir*(h/2-.031),z+.018,w-.114,.053,.015,cabinet);
      }
    }
  };
  box(0,1.3,.027,3.59,2.6,.048,wood);
  box(-.35,.351,.31,2.89,.64,.54,shadow);
  box(-.35,.791,.566,2.89,.128,.029,shadow);
  box(1.446,1.318,.32,.704,2.636,.55,shadow);
  box(.13,2.1,.192,1.92,.968,.29,shadow);
  box(-1.31,2.1,.066,.96,.97,.019,oak);
  for(const h of [1.621,2.093,2.58]){
    box(-1.31,h,.198,.96,.029,.31,oak,.004);
    if(h>2) box(-1.31,h-.017,.16,.94,.005,.035,warm);
  }
  glow(-1.33,2.512,.28,0xffd099,.24,1);
  for(let j=0;j<2;j++){
    const h=1.636+j*.472;
    if(j===1){
      for(let i=0;i<3;i++) vessel(-1.605,h+i*.042,.195,.123,.094,linen);
      vessel(-1.31,h,.19,.098,.228,clay);
    } else for(let i=0;i<3;i++) {
      const x=-1.625+.196*i;
      rod(x,h+.064,.203,.069,.128,i===1?clay:linen);
      rod(x,h+.135,.203,.071,.012,oak);
    }
    for(let i=0;i<3;i++) vessel(-.996,h+i*.022,.206,.109,.047,linen);
  }
  product("cabinet",()=>{
    for(let i=0;i<6;i++) {
      const x=-1.55+i*.48;
      if(i!==1 && i!==0) face(x,2.109,.348,.48,.979);
      if(i===2||i===3) for(let j=0;j<3;j++) face(x,.201+j*.253,.609,.48,.25);
      else face(x,.452,.609,.48,.76);
    }
    face(1.445,.55,.608,.698,.976);
    face(1.445,2.126,.608,.698,.944);
    box(1.082,1.31,.34,.026,2.6,.62,cabinet);
    box(-1.793,.46,.32,.017,.86,.62,cabinet);
    box(-1.787,2.105,.195,.019,.989,.35,cabinet);
  });
  box(-.35,1.607,.208,2.875,.019,.298,steel);
  box(-.35,1.593,.235,2.845,.008,.026,warm);
  for(const x of [-1.025,.48]) glow(x,1.54,.235,0xffce93,state.night?.67:.29,1.48);
  shade(-.35,.004,.54,4.9,.67);
  // Worktop with an actual cutout for the inset bowl.
  box(-.35,.87,.129,2.88,.05,.178,counter);
  box(-.35,.87,.623,2.88,.05,.07,counter);
  box(-1.565,.87,.403,.45,.05,.37,counter);
  box(.21,.87,.403,1.76,.05,.37,counter);
  product("sink",()=>{
    const m=picks.sink.color==="chrome"?steel:metal(picks.sink.color);
    const x=-1.005;
    const bowl=material(picks.sink.color==="chrome"?0xe3e4e4:m.color,.35,.46);
    bowl.vertexColors=true;
    if(picks.sink.color==="chrome") bowl.emissive.setRGB(.059,.063,.068);
    mesh(steelBowl(.7,.401),bowl,x,0,.403);
    box(x,.898,.19,.7,.009,.062,m,.004);
    rod(x+.22,.906,.19,.014,.007,chrome);
    const double=picks.sink.id==="double";
    if(double) box(x,.823,.403,.018,.155,.372,m,.006);
    for(const dx of double?[-.155,.155]:[0]) {
      box(x+dx,.703,.363,.095,.006,.095,graphite,.003);
      box(x+dx,.707,.363,.076,.005,.076,steel,.002);
      rod(x+dx,.712,.363,.024,.004,chrome);
    }
  });
  product("mixer",()=>{
    const x=-1.005,m=metal(picks.mixer.color);
    const arch=picks.mixer.id==="modica-k",z=.19;
    rod(x,.906,z,.027,.008,m);
    rod(x,.966,z,.024,.122,m);
    // Spout centreline relative to the deck, from Shouder side elevations.
    const path=arch?[[.115,0],[.295,0],[.345,.014],[.382,.05],[.395,.099],[.382,.148],[.345,.184],[.308,.195]]:
      [[.115,0],[.307,0],[.342,.013],[.355,.045],[.355,.164],[.342,.196],[.307,.209],[.237,.209]];
    hose(path.map(([h,d])=>[x,.902+h,z+d]),arch?.014:.015,m);
    const tip=arch?.198:.209, h=arch?1.201:1.132;
    rod(x,h,z+tip,.012,.003,black);
    rod(x,h+.007,z+tip,.014,.014,m).rotation.x=arch?-.18:0;
    rod(x,1.027,z,.021,.002,graphite);
    rod(x+.055,.968,z,.023,.003,graphite,"x");
    rod(x+.066,.968,z,.022,.019,m,"x");
    rod(x+.033,.968,z,.02,.066,m,"x");
    if(arch) rod(x+.067,1.023,z,.005,.112,m);
    else box(x+.067,1.02,z,.013,.138,.036,m,.006);
  });
  product("hob",()=>{
    const x=.137,m=picks.hob.color==="black"?glass:metal(picks.hob.color);
    const inox=picks.hob.id==="v5";
    box(x,.91,.364,.86,inox?.034:.023,inox?.50:.51,m,.009);
    for(const [dx,dz,r] of [[-.293,.111,.059],[-.293,-.122,.046],[0,-.021,.091],[.293,.111,.048],[.293,-.122,.062]]) {
      rod(x+dx,.925,.35+dz,r+.012,.006,graphite);
      rod(x+dx,.932,.35+dz,r,.015,steel);
      if(!inox) mesh(new T.TorusGeometry(r+.035,.006,5,18),graphite,x+dx,.944,.35+dz).rotation.x=Math.PI/2;
      if(r>.08) rod(x+dx,.952,.35+dz,.047,.008,steel);
      rod(x+dx,.944,.35+dz,r*.91,.012,graphite);
      for(let i=0;i<4;i++){
        const a=i*Math.PI/2;
        box(x+dx+.083*Math.sin(a),.961,.35+dz+.08*Math.cos(a),.013,.023,.087,graphite).rotation.y=a;
      }
    }
    if(inox) for(const a of [-1,0,1]) {
      for(const dx of [-.283,.283]) box(x+dx,.944,.35+a*.21,.256,.03,.014,graphite);
      if(a) box(x,.944,.35+a*.21,.316,.03,.014,graphite);
    }
    if(inox) for(const dx of [-.408,-.158,.158,.408]) box(x+dx,.945,.35,.013,.032,.42,graphite);
    for(let i=-2;i<=2;i++){
      if(inox){
        rod(x-.083+i*.07,.913,.621,.019,.025,black,"z");
        continue;
      }
      rod(x+i*.057,.926,.564,.022,.006,steel);
      rod(x+i*.057,.941,.564,.019,.038,black);
      box(x+i*.057,.96,.564,.004,.002,.016,inox?steel:black);
    }
  });
  product("oven",()=>{
    const x=1.445,m=metal(picks.oven.color);

    // Project only the catalog fascia onto the door. Crops are in source pixels.
    const datees=picks.oven.id==="df675";
    const size=datees?.595:.6;
    box(x,1.348,.611,size,size,.05,m,.005);
    const photo=maps[picks.oven.id+".webp"];
    if(photo) {
      const [u,v,w,h]=datees?[188,189,704,702]:[189,67,649,634];
      const {width,height}=photo.image;
      photo.offset.set(u/width,1-(v+h)/height);
      photo.repeat.set(w/width,h/height);
      const door=material(0xffffff,.24,.09,photo);
      door.emissiveMap=photo;
      door.emissive.setScalar(.48);
      door.envMapIntensity=.23;
      // Separate the protruding handle from the printed fascia so its
      // reflection and shadow track the camera without a duplicate silhouette.
      const split=datees?[.267,.346]:[.25,.314];
      for(const [start,end] of [[0,split[0]],[split[1],1]]) {
        const geo=new T.PlaneGeometry(size,size*(end-start));
        const uv=geo.attributes.uv;
        for(let i=0;i<uv.count;i++) uv.setY(i,1-end+uv.getY(i)*(end-start));
        const plane=mesh(geo,door,x,1.348+size*(.5-(start+end)/2),.637);
        plane.castShadow=false;
      }
      box(x,1.348+size*(.5-(split[0]+split[1])/2),.636,size,size*(split[1]-split[0]),.002,glass);
    }
    const handleY=datees?1.464:1.478;
    for(const d of [-1,1]) rod(x+d*.21,handleY,.662,.011,.05,steel,"z");
    box(x,handleY,.683,datees?.565:.548,datees?.036:.027,.028,steel,.004);

  });
  for(let i=0;i<2;i++){
    const x=.75+i*.14;
    box(x,1.093,.113+i*.045,.219,.386,.029,oak,.013).rotation.z=i?-.14:.08;
    box(x,1.305,.113+i*.045,.059,.138,.029,oak,.012);
  }
  for(let i=0;i<3;i++){
    const x=.677+i*.123;
    const h=[.191,.151,.126][i];
    rod(x,.895+h/2,.323,.054,h,i===1?clay:linen);
    rod(x,.9+h,.323,.055,.014,oak);
  }
  for(let i=0;i<3;i++) vessel(-.505,.895+i*.024,.38,.107,.07,linen);
  shade(-.505,.896,.38,.31,.25);
  shade(.81,.896,.325,.54,.22);
  shade(.139,.896,.37,1.29,.77);
}
