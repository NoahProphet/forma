/* A perspective camera over a textured depth mesh. Coordinates are normalized
   to frame width. The flat image stack remains available without WebGL. */
window.createRoomCamera = function (plane, controls) {
  const canvas = document.createElement("canvas");
  canvas.className = "k-render";
  canvas.setAttribute("aria-hidden","true");
  plane.querySelector(".k-layer-stack").after(canvas);
  const texture = document.createElement("canvas");
  const ctx = texture.getContext("2d");
  const slider = controls.querySelector("input");
  let render, room, timer, tone, frame, lastRoom, dirty;
  const clamp = x => Math.max(0,Math.min(x,1));

  // Surfaces recede to the backsplash, side walls and shower enclosure.
  // Continuous ramps across edges keep the texture closed at oblique views.
  function depth(u,v) {
    const kitchen = room.slots.hob;
    const floor = clamp((v-(kitchen ? .916 : .88))/.12);
    if (kitchen) {
      const wall = clamp((u-.17)*22)*clamp((.97-u)*20);
      const counter = clamp((v-.565)*16);
      return 1.03-.1*(1-wall+wall*counter)-.14*floor;
    }
    const partition = clamp((u-.74)*15)*clamp((.85-u)*24);
    return 1.01-.08*partition-.16*floor-.14*clamp((.1-u)*12);
  }

  function renderer() {
    const gl = canvas.getContext("webgl",{alpha:false,antialias:false,depth:false});
    if (!gl) return null;
    const program = gl.createProgram();
    function shader(type, source) {
      const code = gl.createShader(type);
      gl.shaderSource(code,source);
      gl.compileShader(code);
      gl.attachShader(program,code);
      gl.deleteShader(code);
    }
    shader(gl.VERTEX_SHADER, `
      attribute vec3 point;
      uniform float eye;
      varying vec2 uv;
      void main() {
        uv = point.xy;
        float z = point.z;
        float x = (uv.x-.5)*z-eye;
        float w = z-eye*x;
        float crop = 1.+abs(eye)*.78;
        gl_Position = vec4(2.*(x+eye*z)*crop,
          (1.-2.*uv.y)*z*sqrt(1.+eye*eye)*crop, 0., w);
      }`);
    shader(gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform sampler2D photo;
      varying vec2 uv;
      void main(){ gl_FragColor = texture2D(photo,uv); }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    const location = gl.getAttribLocation(program,"point");
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location,3,gl.FLOAT,false,0,0);
    const eye = gl.getUniformLocation(program,"eye");
    const triangles = [];
    for (let y=0;y<64;y++) for (let x=0;x<96;x++) {
      const i = y*97+x;
      triangles.push(i,i+1,i+97,i+1,i+98,i+97);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(triangles),gl.STATIC_DRAW);
    return (t,upload) => {
      if (room !== lastRoom) {
        const points = [];
        for (let y=0;y<=64;y++) for (let x=0;x<=96;x++)
          points.push(x/96,y/64,depth(x/96,y/64));
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
        lastRoom = room;
      }
      if (upload) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,texture);
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform1f(eye,t);
      gl.drawElements(gl.TRIANGLES,triangles.length,gl.UNSIGNED_SHORT,0);
    };
  }

  function surface() {
    const [base,...patches] = frame;
    texture.width = base.naturalWidth;
    texture.height = base.naturalHeight;
    ctx.drawImage(base,0,0);
    ctx.scale(texture.width/1536,texture.height/1024);
    for (const patch of patches) {
      const [x,y,r,b] = patch.box;
      ctx.drawImage(patch.img,x,y,r-x,b-y);
    }
    if (!tone) return;
    ctx.setTransform(texture.width/640,0,0,texture.height/427,0,0);
    const kitchen = room.slots.hob;
    const mask = new Path2D(kitchen ?
      "M0 0H113V158H21V262H113V390H0Z M115 269H632V383H115Z" :
      "M0 390L49 354H190L213 373H472L516 399V374H640V427H0Z");
    ctx.clip(mask);
    ctx.globalCompositeOperation = "color";
    ctx.fillStyle = tone;
    ctx.fillRect(0,0,640,427);
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = .45;
    ctx.fillRect(0,0,640,427);
  }

  function move(upload=false) {
    if (!frame) return;
    const t = Number(slider.value)*.0012;
    dirty ||= upload;
    if (t && render === undefined) {
      render = renderer();
      upload = true;
    }
    const flat = !t || !render;
    const stack = plane.querySelector(".k-layer-stack");
    if ((dirty || upload) && (tone || t)) surface();
    if (!flat) {
      if (dirty || upload) {
        canvas.width = texture.width;
        canvas.height = texture.height;
      }
      render(t,dirty || upload);
      dirty=false;
    }
    if (!texture.isConnected) canvas.after(texture);
    texture.className = "k-render";
    canvas.hidden = flat;
    texture.hidden = !flat || !tone;
    stack.style.opacity = flat && !tone ? "1" : "0";
    plane.style.perspective = t && flat ? plane.clientWidth+"px" : "";
    const fallback = t && flat ? "scale(1.13) rotateY("+(-t)+"rad)" : "";
    for (const layer of [stack,texture,plane.querySelector(".k-hit-layer")]) layer.style.transform = fallback;
    for (const hit of plane.querySelectorAll(".k-hit")) {
      const [l,a,r,b] = room.slots[hit.dataset.slot].hit;
      const u=(l+r)/3072, v=(a+b)/2048, z=depth(u,v), x=(u-.5)*z-t;
      const k=(1+Math.abs(t)*.78)/(z-t*x);
      const dx=.5+(x+t*z)*k-u, dy=.5+(v-.5)*z*Math.hypot(1,t)*k-v;
      hit.style.transform = flat ? "" : "translate("+dx*plane.clientWidth+"px,"+dy*plane.clientHeight+"px)";
    }
  }
  canvas.addEventListener("webglcontextlost",event => {
    event.preventDefault();
    render=null;
    move(true);
  });
  canvas.addEventListener("webglcontextrestored",() => {
    render=undefined;
    lastRoom=null;
    move(true);
  });
  slider.oninput = () => {
    cancelAnimationFrame(timer);
    timer=requestAnimationFrame(() => move());
  };
  return {
    set(scene,images,sources,color) {
      room=scene;
      frame=images.map((img,i) => i ? {img,box:sources[i].box} : img);
      tone=color;
      move(true);
    },
    clear() {
      frame=null;
      slider.value=0;
      canvas.hidden=texture.hidden=true;
    },
    finish(color) { tone=color; move(true); }
  };
};
