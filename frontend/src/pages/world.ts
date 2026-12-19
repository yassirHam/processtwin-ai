import * as THREE from "three";
import {createWall} from "./wall";
import {makeSculpture} from "./sculpture";
import {createFilm} from "./exhibits";

function lettering() {
  const canvas=document.createElement("canvas");
  canvas.width=3584; canvas.height=512;
  const ctx=canvas.getContext("2d")!;
  const texture=new THREE.CanvasTexture(canvas);
  function print(){
    ctx.save();
    ctx.clearRect(0,0,3584,512);
    ctx.fillStyle="#fff";
    ctx.font='900 380px "DM Sans", sans-serif';
    ctx.letterSpacing="-21px";
    const text="PROCESSTWIN";
    const m=ctx.measureText(text);
    ctx.scale(3550/(m.actualBoundingBoxLeft+m.actualBoundingBoxRight),498/(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent));
    ctx.fillText(text,m.actualBoundingBoxLeft+4,m.actualBoundingBoxAscent+3);
    ctx.restore();
    texture.needsUpdate=true;
  }
  print();
  return {texture,print};
}

function orientation(canvas:HTMLCanvasElement) {
  const ctx=canvas.getContext("2d")!;
  const axes=[new THREE.Vector3(1,0,0),new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,1)];
  const point=new THREE.Vector3();
  return (q:THREE.Quaternion) => {
    ctx.clearRect(0,0,192,192);
    ctx.lineWidth=1.6;
    ctx.font="bold 16px monospace";
    ctx.textAlign="center"; ctx.textBaseline="middle";
    for(const [i,axis] of axes.entries()) {
      point.copy(axis).applyQuaternion(q);
      const x=96+point.x*69, y=96-point.y*69;
      ctx.beginPath();ctx.moveTo(192-x,192-y);ctx.lineTo(x,y);
      ctx.strokeStyle="#d1e3ff85";ctx.stroke();
      ctx.fillStyle=["#ff756c","#7ef1cb","#789bff"][i];
      ctx.beginPath(); ctx.arc(x,y,13,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#081125";ctx.fillText("XYZ"[i],x,y+1);
      ctx.beginPath(); ctx.arc(192-x,192-y,4,0,Math.PI*2);ctx.fillStyle="#fff";ctx.fill();
    }
  };
}

export function mountWorld(canvas:HTMLCanvasElement, stage:HTMLElement, position:()=>number, select:(index:number)=>void, show:(index:number)=>void) {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.autoClear=false;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const background=new THREE.Scene(), scene=new THREE.Scene();
  const wall=createWall();
  const target=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false});
  const word=lettering();
  const flat=new THREE.OrthographicCamera(-1,1,1,-1,0,2);
  const plane=new THREE.PlaneGeometry(2,2);
  const sign=new THREE.Mesh(plane,new THREE.ShaderMaterial({
    uniforms:{letters:{value:word.texture},fade:{value:0},size:{value:.21},offset:{value:new THREE.Vector2()}},
    depthTest:false,depthWrite:false,transparent:true,
    vertexShader:`varying vec2 v;
    void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;uniform sampler2D letters; uniform float fade,size;uniform vec2 offset;
    void main(){
      vec2 p=(v-.5-offset)/vec2(.916,size)+.5;
      float alpha=texture2D(letters,p).a;
      gl_FragColor=vec4(1.,1.,1.,alpha*fade);
    }`
  }));
  background.add(wall.mesh,sign);
  const display=new THREE.Mesh(plane,new THREE.ShaderMaterial({
    uniforms:{frame:{value:target.texture}},depthWrite:false,depthTest:false,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'varying vec2 v;uniform sampler2D frame;void main(){gl_FragColor=texture2D(frame,v);}'
  }));
  display.frustumCulled=false;display.renderOrder=-5;
  const camera=new THREE.PerspectiveCamera(40,1,.08,60);
  camera.position.z=5.6;
  const object=makeSculpture(target.texture);
  scene.add(display,object);
  const uniform=object.material.uniforms;
  const drawAxes=orientation(stage.querySelector<HTMLCanvasElement>(".axis")!);
  const posters:THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>[]=[];
  const video=stage.querySelector("video")!;
  const playback=new THREE.VideoTexture(video);
  playback.colorSpace=THREE.SRGBColorSpace;
  const stills:THREE.CanvasTexture[]=[];
  const cardShape=new THREE.PlaneGeometry(1,1,48,1);
  const pos=cardShape.attributes.position;
  for(let k=0;k<pos.count;k++)pos.setZ(k,.18*pos.getX(k)**2);
  const pointer=new THREE.Vector2(),cursor=new THREE.Vector2(),drag=new THREE.Vector2(),angle=new THREE.Vector2();
  const hues=["#405dff","#39e9d2","#ff813e","#c27eff","#3bd4ff"].map(c=>new THREE.Color(c));
  let last=0,time=0,p=position(),raf=0,pressed=false,alive=true;
  let shown=-1;
  let previousX=0,previousY=0;
  const smooth=THREE.MathUtils.smoothstep;
  function postersReady(){
    if(posters.length)return;
    for(const map of [0,1,2,3].map(i=>new THREE.CanvasTexture(createFilm(i).canvas))){
      map.colorSpace=THREE.SRGBColorSpace;
      stills.push(map);
      const surface=new THREE.MeshBasicMaterial({map,transparent:true,side:THREE.DoubleSide});
      surface.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",`
          #include <map_fragment>
          vec2 rim=min(vMapUv,1.-vMapUv);
          diffuseColor.rgb+=vec3(.19,.22,.3)*(1.-smoothstep(.0,.002,min(rim.x,rim.y*.5625)));
        `);
      };
      const panel=new THREE.Mesh(cardShape,surface);
      posters.push(panel);
      scene.add(panel);
    }
  }
  function render(now:number){
    raf=0;
    if(!stage.isConnected)return;
    const dt=Math.min(.075,(now-last)/1000);
    last=now;
    const staticView=reduced.matches;
    time=staticView ? 2 : time+dt;
    const ease=staticView ? 1 : 1-Math.exp(-dt*9);
    const goal=position();
    if((goal>.65)!==(p>.65))canvas.style.cursor="";
    p+=((staticView ? Math.round(goal):goal)-p)*ease;
    if(shown!==Math.round(p)){shown=Math.round(p);show(shown);}
    cursor.lerp(pointer,staticView?0:ease*.62);
    angle.lerp(drag,ease);
    const x=cursor.x,y=cursor.y;
    const intro=smooth(time,0,1.45),travel=smooth(p,.06,.96);
    const index=Math.min(hues.length-2,Math.floor(p));
    wall.update(time,p,x,y,camera.aspect);
    sign.material.uniforms.fade.value=smooth(time,.12,1.06)*(1-.95*smooth(p,.05,.83));
    sign.material.uniforms.offset.value.set(-x*.009,-y*.009+.04*(intro-1));
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(background,flat);
    renderer.setRenderTarget(null);
    renderer.clear();
    uniform.time.value=time;
    uniform.reveal.value=smooth(time,.22,1.43);
    uniform.tint.value.copy(hues[index]).lerp(hues[index+1],p-index);
    uniform.clarity.value=Number(stage.dataset.clarity);
    object.rotation.set(.19+.15*Math.sin(time*.48)-y*.25+angle.y+Math.PI*travel,
      -.23+.46*Math.sin(.46*time)+.38*x+angle.x+2.55*(1-intro)+p*2.42,
      -.2+Math.sin(time*.34)*.24+(1-intro)*1.05+p*.49);
    object.position.set(x*.055,y*.05+.04*Math.sin(time*.8),.12+Math.sin(travel*Math.PI)*1.42-travel*1.8);
    object.scale.setScalar((1-.38*travel)*(.58+.42*intro)*Math.min(1,camera.aspect*1.03));
    drawAxes(object.quaternion);
    if(p>.15 || time>1.65)postersReady();
    const width=Math.min(3.03,3.96*camera.aspect*.53);
    for (const [i,panel] of posters.entries()){
      const d=i+1-p;
      const active=shown===i+1 && stage.dataset.step===String(shown);
      panel.material.map=active && video.readyState>=2 && !video.error ? playback : stills[i];
      panel.visible=travel>.03 && Math.abs(d)<1.8;
      panel.scale.set(width,width*9/16,1);
      panel.position.set(d*width*1.37,-(1-travel)*3.6+.274+y*.032,.84-Math.abs(d)*1.14);
      panel.rotation.set(-.035*y,-d*.48+.11*x,(1-travel)*-.3);
      panel.material.opacity=travel*(1-.25*Math.min(1,Math.abs(d)));
    }
    renderer.render(scene,camera);
    stage.classList.add("rendered");
    if(!staticView || !video.paused)wake();
  }
  function wake(){if(alive && !raf&&!document.hidden)raf=requestAnimationFrame(render);}
  function resize(){
    const w=stage.clientWidth,h=stage.clientHeight;
    camera.aspect=w/h;camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.6,devicePixelRatio,2200/w));
    renderer.setSize(w,h,false);
    target.setSize(canvas.width,canvas.height);
    uniform.screen.value.set(canvas.width,canvas.height);
    sign.material.uniforms.size.value=Math.min(.285,camera.aspect*.149);
    wake();
  }
  const raycaster=new THREE.Raycaster();
  function hit(e:PointerEvent) {
    if(p<.65)return -1;
    raycaster.setFromCamera(new THREE.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),camera);
    const id=posters.findIndex(panel=>panel.visible&&raycaster.intersectObject(panel).length>0);
    return id+1===shown ? -1 : id;
  }
  function down(e:PointerEvent){
    if(e.button!==0)return;
    if(p>.65){
      const i=hit(e);
      if(i>=0) select(i+1);
      return;
    }
    pressed=true;previousX=e.clientX;previousY=e.clientY;
    canvas.setPointerCapture(e.pointerId);
  }
  function move(e:PointerEvent){
    pointer.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight);
    canvas.style.cursor=p>.65 ? (hit(e)>=0?"pointer":"default") : pressed?"grabbing":"grab";
    if(!pressed)return;
    drag.x+=(e.clientX-previousX)*.009;
    drag.y+=(e.clientY-previousY)*.009;
    previousX=e.clientX;previousY=e.clientY;
    wake();
  }
  function release(){pressed=false;canvas.style.cursor="";}
  function reset(){drag.set(0,0);wake();}
  const events=new AbortController();
  const opt={signal:events.signal};
  canvas.addEventListener("pointerdown",down,opt);
  canvas.addEventListener("lostpointercapture",release,opt);
  stage.querySelector(".reset-view")!.addEventListener("click",reset,opt);
  stage.addEventListener("input",wake,opt);
  for(const event of ["play","loadeddata","seeked","ended","error"])video.addEventListener(event,wake,opt);
  window.addEventListener("pointermove",move,opt);
  window.addEventListener("scroll",wake,opt);
  document.addEventListener("visibilitychange",wake,opt);
  reduced.addEventListener("change",wake,opt);
  const observer=new ResizeObserver(resize);
  observer.observe(stage);resize();
  document.fonts.load('900 380px "DM Sans"').then(()=>{if(alive){word.print();wake();}});
  return ()=>{
    alive=false;events.abort();observer.disconnect();cancelAnimationFrame(raf);
    wall.dispose();target.dispose();word.texture.dispose();plane.dispose();cardShape.dispose();
    object.geometry.dispose();
    for(const item of [display,sign,object,...posters])item.material.dispose();
    playback.dispose();
    stills.forEach(map=>map.dispose());
    renderer.dispose();
  };
}

