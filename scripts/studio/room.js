import {kitchen} from "./kitchen.js";
import {basin,roundedPanel,slab,batch} from "./surfaces.js";
import {Reflector} from "three/examples/jsm/objects/Reflector.js";
import * as T from "three";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// All distances in metres. Back wall at z=0, finished floor at y=0.
export function buildRoom(scene, maps, state, picks) {
  const bath = state.space === "bath";
  const dark = state.style === 1;
  const night = state.night;
  const woodWall=state.style===2;
  const lift=woodWall&&bath?.035:0;
  const vx=bath?.58:-.58;
  const {width,depth,front}=picks.vanity||{width:0};
  const root = new T.Group();
  scene.add(root);
  const materials = new Set(), geometries = new Set(), extras = [];
  function material(color, roughness=.65, metalness=0, map=null) {
    const m = new T.MeshStandardMaterial({color,roughness,metalness,map});
    materials.add(m);
    return m;
  }
  const porcelain = material(0xfffcf6,.18);
  const chrome = new T.MeshMatcapMaterial({matcap:maps.probe,color:night?0xbb9e80:0xfffdfa,toneMapped:false});
  materials.add(chrome);
  const bronze = material(0xba8952,.3,.8);
  const black = material(0x282421,.36,.25);
  const shadow = material(0x423529);
  const linen = material(0xe0ceae,.94);
  const oak = material(0xe4bd94,.66,0,maps.wood);
  if(innerWidth>780) oak.roughnessMap=maps.wood;
  if(innerWidth>780) oak.bumpMap=maps.wood;
  oak.bumpScale=.00064;
  const finishes={matteGold:material(0xc5ad7c,.38,.78),black,chrome,walnut:oak,gold:bronze,white:porcelain,cream:material(0xe3d9c5,.32),
    sage:material(0x65705c,.41),copper:material(0xb26540,.25,.78),ivory:material(0xf2e7d2,.23),satin:material(0xc4c4c3,.38,.79)};
  const metal=m=>finishes[m]||chrome;
  const stone = material(0xfffbf7,dark?.32:.52,0,dark?maps["graphite.webp"]:maps.stone);
  stone.bumpMap=stone.map;
  stone.bumpScale=dark?.00045:.00125;
  const wall=stone.clone();
  materials.add(wall);
  wall.vertexColors=true;
  const floor = material(dark?0x868384:0xd9cbb9,.45,0,maps.stone);
  floor.vertexColors=true;
  const warm = new T.MeshBasicMaterial({color:0xffe6b9});
  materials.add(warm);
  let group = root;
  function mesh(geo,mat,x,y,z) {
    geometries.add(geo);
    const m = new T.Mesh(geo,mat);
    m.position.set(x,y,z);
    m.castShadow=m.receiveShadow=true;
    group.add(m);
    return m;
  }
  const cube=new T.BoxGeometry(), cylinder=new T.CylinderGeometry(1,1,1,20);
  function box(x,y,z,w,h,d,m,r=0) {
    if (r) return mesh(new RoundedBoxGeometry(w,h,d,1,r),m,x,y,z);
    const o=mesh(cube,m,x,y,z);
    o.scale.set(w,h,d);
    return o;
  }
  function rod(x,y,z,r,h,m,axis="y") {
    const o=mesh(cylinder,m,x,y,z);
    o.scale.set(r,h,r);
    if(axis==="z") o.rotation.x=Math.PI/2;
    if(axis==="x") o.rotation.z=Math.PI/2;
    return o;
  }
  function hose(path,r,m) {
    return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path.map(v=>new T.Vector3(...v))),path.length<4?9:24,r,10),m,0,0,0);
  }
  function product(key,fn) {
    group=new T.Group();
    group.userData.slot=key;
    root.add(group);
    const spec=picks[key];
    if(spec.asset) {
      const model=maps[spec.asset].clone();
      const mounts={vanity:[vx,.86,lift],tap:[vx,.862,lift+.053],shower:[-.82,1,0],
        mirror:[vx,1.61,.04],plate:[.675,.98,.226],toilet:[.675,.004,.224]};
      model.position.fromArray(mounts[key]).add(new T.Vector3(...(spec.offset||[0,0,0])));
      model.scale.setScalar(spec.scale||1);
      model.traverse(o=>{
        if(o.isMesh) {
          o.castShadow=o.receiveShadow=true;
          o.userData.slot=key;
          if(spec.asset==="wc.glb") o.material=metal(spec.color);
        }
      });
      group.add(model);
    } else fn();
    group=root;
  }
  function glow(x,y,z,color,intensity,reach) {
    const light=new T.PointLight(color,intensity,reach,1.3);
    light.position.set(x,y,z);
    root.add(light);
  }
  // Soft contact shadows below floating objects and along wall joints.
  function shade(x,y,z,w,h,vertical=false,strength=.62) {
    const mat=new T.MeshBasicMaterial({map:maps.fade,color:0x130904,transparent:true,opacity:strength,depthWrite:false});
    materials.add(mat);
    const plane=mesh(new T.PlaneGeometry(w,h),mat,x,y,z);
    plane.castShadow=plane.receiveShadow=false;
    if(!vertical) plane.rotation.x=-Math.PI/2;
  }
  const sun=new T.DirectionalLight(night?0xa4bce2:0xffeed4,night?.14:2.24);
  sun.position.set(-4.8,4.9,3.3);
  sun.target.position.set(.35,.8,.2);
  sun.castShadow=true;
  const size=innerWidth<700?768:1536;
  sun.shadow.mapSize.set(size,size);
  Object.assign(sun.shadow.camera,{left:-2.4,right:2.4,top:2.4,bottom:-2.4,near:.2,far:12});
  sun.shadow.normalBias=.003;
  sun.shadow.bias=-.00015;
  sun.shadow.radius=3.5;
  root.add(sun,sun.target,new T.HemisphereLight(0xfff4e3,0xe8c5a6,night?.48:.59));
  scene.environment=maps.garden;
  scene.environmentIntensity=night?.43:.64;
  scene.background=maps.garden;
  scene.backgroundIntensity=night?.12:1.45;
  scene.backgroundBlurriness=.14;
  scene.backgroundRotation.y=1.5;

  // Travertine slabs, oak return, full height window and timber screen.
  box(0,1.5,-.09,4,3.2,.12,shadow);
  for(let i=-1;i<=1;i++) for(let j=0;j<2;j++)
    mesh(slab(1.198,1.498,i*1.2,.75+1.5*j,vx,width,night),wall,i*1.2,.75+1.5*j,0).castShadow=false;
  for(let i=-1;i<=1;i++) for(let j=0;j<6;j++)
    mesh(slab(1.198,.998,i*1.2,.5+j,vx,width,night,true),floor,i*1.2,0,.5+j).rotation.x=-Math.PI/2;
  box(0,-.10,3,4,.1,6,shadow);
  box(1.86,1.5,2.65,.12,3,5.3,stone);
  box(0,3.04,2.65,4,.08,5.3,linen).castShadow=false;
  box(-1.81,.065,1.8,.12,.13,3.6,stone);
  for(let i=0;i<5;i++) box(-1.79,1.5,.04+i*1.25,.055,3,.038,black);
  for(let i=0;i<6;i++) {
    const slat=box(-1.74,1.5,.04+i*.11,.075,3,.032,oak);
    slat.rotation.y=.38;
    slat.castShadow=false;
  }
  if(state.space==="kitchen") {
    kitchen({maps,mesh,box,rod,hose,material,product,glow,shade,stone,oak,chrome,black,linen,warm,shadow,metal,picks,state});
  } else buildBathroom();
  function buildBathroom() {

    if(woodWall) box(.70,1.5,.015,1.56,3,.028,oak);
    for(let i=0;i<8;i++) box(1.37+i*.055,1.5,.06,.037,3,.1,oak);
    box(1.334,1.5,.052,.008,3,.015,warm);
    box(.01,2.78,.09,3.6,.15,.22,oak).castShadow=false;
    box(0,2.699,.105,3.6,.012,.09,warm);
    shade(0,.002,0,6,.68,false,.85);
    shade(1.795,.002,1,.5,6);
    glow(.44,2.58,.26,0xffcb82,night?2.45:.66,2.9);


    const wide=width>.85, basinZ=lift+depth/2, mx=vx;
    product("mirror",()=>{
      const shape=picks.mirror.shape;
      const circle=shape==="circle", capsule=shape==="capsule";
      const w=circle?.88:capsule?.54:width*.93;
      const h=circle?.88:capsule?1.07:wide?.51:.69;
      const panel=d=>circle?new T.CircleGeometry(w/2-d,64):
        roundedPanel(w-d*2,h-d*2,(capsule?.269:.028)-d);
      mesh(panel(0),metal(picks.mirror.color),mx,1.61,.073);
      mesh(panel(.007),warm,mx,1.61,.077);
      const mirror=new Reflector(panel(.015),{
        color:0xb6b0a7,textureWidth:256,textureHeight:256,multisample:0
      });
      const reflect=mirror.onBeforeRender;
      let initialized=false;
      mirror.onBeforeRender=function(...args) {
        if(initialized && scene.userData.moving) return;
        reflect.apply(this,args);
        initialized=true;
      };
      geometries.add(mirror.geometry);
      extras.push(mirror);
      mirror.position.set(mx,1.61,.08);
      group.add(mirror);
      if(shape==="panel"&&wide) box(mx,1.41,.084,.90,.008,.009,warm);
      const halo=new T.MeshBasicMaterial({map:maps.fade,color:0xffc57d,transparent:true,
        opacity:night?.62:.34,blending:T.AdditiveBlending,depthWrite:false});
      materials.add(halo);
      const light=mesh(new T.PlaneGeometry(w*1.85,h*1.98),halo,mx,1.61,.038);
      light.castShadow=false;
    });
    // Opposite wall and towel hooks seen in the mirror.
    box(0,1.5,5.25,4,3,.1,stone);
    box(-.82,1.4,5.15,1.01,2.8,.08,oak);
    for(let i=0;i<9;i++) box(.14+i*.066,1.5,5.08,.042,3,.12,oak);
    for(let i=0;i<5;i++) rod(1.13,1.05+i*.148,5.04,.015,.59,black,"x");
    for(const x of [.85,1.41]) rod(x,1.46,5.04,.016,1.1,black);
    glow(mx,1.61,.16,0xffcd93,night?1.42:.59,1.44);
    shade(vx,.002,.22,width*1.6,.94);
    shade(vx,.61,lift+.003,width*1.55,1.1,true);
    product("vanity",()=>{
      const finish=metal(picks.vanity.color);
      box(vx,.55,basinZ-.01,width-.02,.368,depth-.036,shadow,.006);
      const rows=wide?3:1;
      for(let i=0;i<rows;i++) {
        const y=.365+.454/rows*(i+.5);
        if(wide) {
          box(vx-.175,y,depth+lift-.014,.644,.145,.025,finish,.003);
          box(vx+.324,y,depth+lift-.014,.344,.145,.025,finish,.003);
        } else box(vx,y,depth+lift-.014,width-.008,.448,.023,finish,.005);
      }
      if(front==="reed") for(let i=0;i<40;i++)
        box(vx-.39+i*.02,.59,depth+lift,.014,.442,.013,finish);
      for(const dir of [-1,1]) box(vx+dir*(width/2-.012),.594,basinZ-.012,.016,.45,depth-.024,finish);
      mesh(basin(width,depth),porcelain,vx,0,basinZ);
      rod(vx,.754,basinZ+.01,.038,.01,chrome);
      box(vx,.38,basinZ,width-.08,.008,.025,warm);
    });
    glow(vx,.295,basinZ,0xffba70,.52,1.15);
    product("tap",()=>{
      const z=lift+.053;
      const shape=picks.tap.shape,m=metal(picks.tap.color);
      const tall=shape==="modica";
      const h=tall?.174:shape==="ola"?.17:.13;
      const profile=[[.028,0],[.028,.004],[tall?.024:.025,.006],[.023,h-.023],[.018,h-.016],[.017,h-.013],[.019,h-.012],[.019,h],[.001,h]];
      mesh(new T.LatheGeometry(profile.map(q=>new T.Vector2(...q)),32),m,vx,.862,z);
      if(shape==="arch") {
        hose([[vx,.936,z],[vx,1.056,z],[vx,1.09,z+.06],[vx,1.061,z+.12],[vx,1.009,z+.12]],.011,m);
        rod(vx+.028,.95,z,.006,.1,m);
      } else {
        const reach=tall?.126:.104, outlet=tall?.959:.972;
        if(tall) {
          hose([[vx,.994,z],[vx,.988,z+.043],[vx,.984,z+.108],[vx,.98,z+.121],[vx,.966,z+.126]],.012,m);
          rod(vx,1.041,z,.009,.015,m);
          hose([[vx,1.044,z],[vx,1.055,z+.008],[vx,1.061,z+.078]],.006,m);
        } else {
          box(vx,.991,z+.054,.043,.022,.129,m,.006);
          box(vx,1.039,z+.041,.035,.009,.13,m,.004).rotation.x=-.13;
        }
        rod(vx,outlet+.008,z+reach,.013,.016,m);
        rod(vx,outlet,z+reach,.011,.002,black);
        rod(vx,.862+h-.013,z,.018,.0016,black);
      }
    });
    function bottles(x,y,z) {
      for(let i=0;i<3;i++) {
        const h=[.138,.19,.116][i];
        const px=x+i*.084;
        rod(px,y+h/2,z,.034,h,i===0?porcelain:i===1?black:bronze);
        rod(px,y+h+.007,z,.018,.014,black);
        rod(px,y+h+.021,z,.007,.017,bronze);
        box(px+.012,y+h+.029,z,.055,.007,.012,bronze);
        if(i===1) {
          rod(px,y+.085,z,.0344,.068,linen);
          for(let j=0;j<3;j++) box(px,y+.08+j*.008,z+.0347,.027,.0015,.001,black);
        }
      }
    }
    if(wide) {
      bottles(vx-.424,.865,.21);
      shade(vx-.34,.865,.21,.37,.17);
    }

    if(bath) {
      const x=-.82;
      product("shower",()=>{
        const round=picks.shower.shape==="disc";
        const chrome=metal(picks.shower.color);
        rod(x,1.598,.102,.011,1.2,chrome);
        for(const y of [1.12,2.04]) {
          rod(x,y,.056,.016,.109,chrome,"z");
          rod(x,y,.01,.039,.018,chrome,"z");
        }
        const head=round?.49:.452;
        hose([[x,2.08,.102],[x,2.19,.102],[x,2.222,.147],[x,2.222,head-.032],[x,2.21,head],[x,2.18,head]],.011,chrome);
        if(round) {
          rod(x,2.17,.49,.138,.016,chrome);
          rod(x,2.161,.49,.126,.003,black);
        } else {
          box(x,2.17,head,.25,.02,.25,chrome,.009);
          box(x,2.158,head,.24,.005,.24,chrome,.002);
          const jets=new T.InstancedMesh(new T.CylinderGeometry(.002,.002,.003,5),black,120);
          for(let i=0;i<120;i++) jets.setMatrixAt(i,new T.Matrix4().makeTranslation(x+(i%12-5.5)*.019,2.154,head+(Math.floor(i/12)-4.5)*.023));
          geometries.add(jets.geometry);
          extras.push(jets);
          group.add(jets);
        }
        rod(x,1.02,.108,.029,.226,chrome,"x");
        for(const side of [-1,1]){
          rod(x+side*.136,1.02,.108,.031,.042,chrome,"x");
          rod(x+side*.114,1.02,.108,.027,.004,black,"x");
          rod(x+side*.079,1.02,.05,.018,.094,chrome,"z");
          rod(x+side*.079,1.02,.008,.035,.014,chrome,"z");
        }
        box(x,1.32,.145,.207,.012,.106,chrome,.005);
        rod(x,1.55,.105,.017,.22,chrome,"x");
        rod(x+.103,1.61,.12,.016,.228,chrome);
        if(!round) {
          box(x+.103,1.757,.133,.085,.112,.022,chrome,.009).rotation.x=.21;
          box(x+.103,1.757,.145,.076,.102,.006,black,.003).rotation.x=.21;
          for(let i=-2;i<=2;i++) box(x+.103+i*.013,1.757,.149,.002,.088,.003,chrome).rotation.x=.21;
        }
        hose([[x+.103,1.51,.12],[x+.184,.72,.24],[x+.072,.55,.215],[x-.048,.604,.19],[x-.06,.993,.112]],.008,chrome);
      });
      box(-.8,.012,.735,.66,.013,.047,black);
      box(-.8,.02,.735,.648,.003,.035,chrome);
      const glass=material(0xa1c7ce,.11,.4);
      Object.assign(glass,{opacity:.12,transparent:true,depthWrite:false});
      box(-.133,1.174,.57,.012,2.348,1.14,glass).castShadow=false;
      box(-.133,1.174,1.14,.012,2.348,.012,bronze);
      box(-.133,2.348,.57,.017,.014,1.15,bronze);
      box(-.133,1.174,.015,.021,2.348,.028,bronze);
      box(-1.377,1.23,.104,.426,.032,.205,oak);
      bottles(-1.48,1.247,.105);
    } else {
      const x=.675;
      box(.808,.612,.112,1.49,1.224,.226,stone,.01);
      box(.812,1.23,.117,1.51,.042,.253,oak,.005);
      glow(.71,1.34,.15,0xffbb73,.37,1.45);
      product("plate",()=>{
        const m=picks.plate.color==="chrome"?material(0xd4d5d6,.26,.68):metal(picks.plate.color);
        box(x,.98,.231,.246,.164,.012,m,.006);
        if(picks.plate.shape==="circle"){
          for(const dir of [-1,1]) {
            const r=dir<0?.042:.03;
            rod(x+dir*.047,.98,.238,r+.002,.004,black,"z");
            rod(x+dir*.047,.98,.242,r,.005,m,"z");
          }
        } else {
          box(x,.951,.238,.16,.049,.006,black,.003);
          box(x-.032,.951,.242,.09,.043,.009,m,.004);
          box(x+.046,.951,.242,.062,.043,.009,m,.004);
        }
      });
      product("toilet",()=>{
        const porcelain=metal(picks.toilet.color);
        box(x,.258,.451,.31,.257,.445,porcelain,.095);
        box(x,.35,.483,.36,.129,.515,porcelain,.062);
        box(x,.429,.483,.357,.032,.511,porcelain,.015);
      });
      shade(x,.002,.48,.9,1);
      shade(x,.33,.227,.68,.86,true,.8);
      shade(x,.98,.227,.41,.29,true,.46);
      shade(.32,1.253,.125,.54,.37);
      shade(1.10,1.253,.12,.41,.29);
      bottles(1.034,1.252,.12);
      for(let i=0;i<3;i++) {
        const cloth=i===1?material(0xb59c80,.95):linen;
        const px=.327+.012*Math.sin(i*3.8), py=1.289+i*.07;
        box(px,py,.141,.35,.068,.201,cloth,.017);
        box(px,py-.01,.24,.328,.005,.004,shadow);
        box(px,py+.002,.243,.324,.016,.006,cloth,.003);
      }
      box(.073,1.985,.075,.025,1.51,.134,bronze);
      rod(.207,.754,.318,.012,.19,chrome,"x");
      rod(.207,.754,.318,.059,.125,porcelain,"x");
      rod(.116,.754,.275,.014,.098,chrome,"z");
    }
    // Hand towel and a small potted olive at the window.
    const tx=bath?1.62:-1.415;
    rod(tx,1.35,.17,.011,.32,bronze,"x");
    for(const d of [-1,1]) rod(tx+d*.148,1.35,.09,.01,.17,bronze,"z");
    // Gravity folds and two woven hems on a single cloth mesh.
    const towel=new T.PlaneGeometry(.212,.468,23,12);
    const pos=towel.attributes.position, colors=[];
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),t=.5-y/.468;
      const pleat=Math.cos(x*91+Math.sin(24*x)*.75+t*.53);
      pos.setXYZ(i,x*(1+t*.058),y+pleat*.003*t,.007*pleat*(.38+t));
      const hem=t>.83&&t<1?.62:1;
      const a=hem*(.86+.14*pleat);
      colors.push(a,a,a);
    }
    towel.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    towel.computeVertexNormals();
    const fabric=material(0xe2d0af,.96);
    fabric.vertexColors=true;
    fabric.side=T.DoubleSide;
    mesh(towel,fabric,tx,1.12,.182);
    box(tx,1.12,.157,.209,.463,.018,linen,.009);
    const px=-1.34;
    const pot=material(0x907459,.89);
    mesh(new T.LatheGeometry([[0,0],[.12,0],[.157,.19],[.152,.235],[.096,.295],[.089,.36],[.074,.36],[.07,.27]].map(p=>new T.Vector2(...p)),32),pot,px,.003,.85);
    shade(px,.003,.85,.67,.67);
    const leaf=material(0x596030);
    const leaves=new T.InstancedMesh(new T.SphereGeometry(1,5,3),leaf,90);
    geometries.add(leaves.geometry);
    extras.push(leaves);
    const dummy=new T.Object3D();
    for(let i=0;i<6;i++) {
      const angle=i*2.4;
      const tip=[px+Math.cos(angle)*.25,.84+.19*Math.sin(i*7),.85+Math.sin(angle)*.28];
      hose([[px,.29,.85],[px,.46,.85],tip],.0035,shadow);
      for(let j=0;j<15;j++){
        const t=.32+j*.048;
        const a=angle+j*2.4;
        dummy.position.set(px+(tip[0]-px)*t+.043*Math.cos(a),.46+(tip[1]-.46)*t,.85+(tip[2]-.85)*t+.043*Math.sin(a));
        dummy.rotation.set(0,-a,.55+.23*Math.sin(j));
        dummy.scale.set(.074,.006,.021);
        dummy.updateMatrix();
        leaves.setMatrixAt(i*15+j,dummy.matrix);
      }
    }
    root.add(leaves);
  }
  batch(root,geometries);
  return () => {
    scene.remove(root);
    sun.shadow.dispose();
    for(const item of [...geometries,...materials,...extras]) item.dispose();
  };
}
