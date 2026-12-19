import * as THREE from "three";

// Sweep a bevelled optical bar along one continuous over-under path.
function interlock() {
  const steps = 420;
  const positions: number[] = [], normals: number[] = [], coords: number[] = [], faces: number[] = [];
  const tau = Math.PI * 2;
  function path(t: number) {
    return new THREE.Vector3(
      .402 * (Math.sin(t) + 2 * Math.sin(2*t)),
      .402 * (2 * Math.cos(2*t) - Math.cos(t)),
      .372 * Math.sin(3*t)
    );
  }
  const section = 24;
  for (let i = 0; i <= steps; i++) {
    const t = i * tau / steps;
    const center = path(t);
    const tangent = path(t+.001).sub(path(t-.001)).normalize();
    const axis = new THREE.Vector3(tangent.y, -tangent.x, 0).normalize()
      .applyAxisAngle(tangent,.26 + .43*Math.cos(t*3+.6));
    const up = tangent.clone().cross(axis);
    for (let j = 0; j <= section; j++) {
      const k = j % section;
      const corner = Math.floor(k / 6);
      const a = (corner + (k % 6)/5) * Math.PI/2;
      const x = Math.cos(a), y = Math.sin(a);
      const sx = corner === 0 || corner === 3 ? 1 : -1;
      const sy = corner < 2 ? 1 : -1;
      const v = center.clone().addScaledVector(axis,.198*sx + .028*x).addScaledVector(up,.158*sy + .028*y);
      positions.push(...v.toArray());
      const n = axis.clone().multiplyScalar(x+.065*sx).addScaledVector(up,y+.06*sy).normalize();
      normals.push(...n.toArray());
      coords.push(i/steps, j/section);
      if (j && i) {
        const q = i*(section+1)+j, prev=q-section-1;
        faces.push(prev-1,prev,q,prev-1,q,q-1);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(coords,2));
  g.setIndex(faces);
  g.center();
  return g;
}

export function makeSculpture(backdrop: THREE.Texture) {
  const material = new THREE.ShaderMaterial({
    uniforms:{
      wall:{value:backdrop}, screen:{value:new THREE.Vector2()}, time:{value:0},
      tint:{value:new THREE.Color()}, clarity:{value:1}, reveal:{value:1},
    },
    vertexShader:`
      varying vec3 n, eye;
      varying vec2 st;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        eye=-v.xyz; n=normalMatrix*normal; st=uv;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      uniform sampler2D wall;
      uniform vec2 screen;
      uniform float time,clarity,reveal;
      uniform vec3 tint;
      varying vec3 n,eye;
      varying vec2 st;
      float strip(float x,float w,float softness){
        return 1.-smoothstep(w,w+softness,abs(x));
      }
      vec3 studio(vec3 d) {
        float l = d.y+.25*d.x+.08*sin(time*.5);
        float f = d.x+.37*d.z-.1*sin(3.*d.y+time*.4);
        vec3 c = tint*(.12+.53*pow(max(0.,d.y),2.));
        c+=vec3(.63,.81,1.)*strip(l-.49,.048,.082);
        c+=vec3(.73,.85,1.)*strip(l-.61,.008,.016);
        c+=tint*1.75*strip(l+.32,.078,.22);
        c+=vec3(1.,.84,.72)*strip(l+.57,.012,.038);
        c+=vec3(.96,.98,1.)*(strip(f+.62,.07,.06)+.75*strip(f-.89,.028,.038));
        c+=vec3(.29,.52,.96)*strip(f+.38,.012,.07);
        return c;
      }
      vec3 sampleLight(vec2 p, vec2 offset, float dispersion) {
        vec2 d = offset*dispersion;
        vec2 q = p+offset;
        return vec3(texture2D(wall,q-d).r,texture2D(wall,q).g,texture2D(wall,q+d).b);
      }
      void main(){
        vec2 uv=gl_FragCoord.xy/screen;
        vec3 V=normalize(eye), N=normalize(n);
        float incidence = max(0.,dot(N,V));
        float fresnel=pow(1.-incidence,3.);
        vec3 R=reflect(-V,N);
        vec3 T=refract(-V,N,.63);
        vec2 aspect=vec2(screen.y/screen.x,1.);
        vec2 bend=(T.xy*.34+.03*sin(52.*st.x))*aspect;
        vec3 refracted=sampleLight(uv,bend,.065);
        vec3 secondary=sampleLight(uv,aspect*R.xy*.21,.09);
        float edge=1.-smoothstep(.008,.038,abs(fract(st.y*4.)-.915));
        vec3 base=mix(vec3(.062,.081,.15),tint,.38);
        vec3 light=studio(R);
        vec3 glass=(.07+refracted*.88+secondary*.28)*mix(vec3(1.),.5+tint,.43);
        vec3 c=mix(base,glass,clarity);
        c+=light*(.23+.28*(1.-clarity)+fresnel*.6);
        c+=studio(refract(-V,N,.79))*.16;
        c+=vec3(.62,.81,1.)*(.43*edge+.7*fresnel);
        c+=tint*.23*pow(.5+.5*cos(st.x*56.-time),4.);
        // Light falls off on the lower turns where the bar crosses itself.
        float occlusion=smoothstep(4.8,6.1,eye.z);
        c*=1.-.48*occlusion;
        c+=.028*(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5);
        float grid=strip(fract(st.x*84.)-.5,.018,.03)+strip(fract(st.y*8.)-.5,.007,.012);
        float wipe=smoothstep(uv.x*.45,uv.x*.45+.55,reveal);
        gl_FragColor=vec4(mix(vec3(.024,.038,.09)+grid*.53,c,wipe),1.);
      }`
  });
  return new THREE.Mesh(interlock(),material);
}
