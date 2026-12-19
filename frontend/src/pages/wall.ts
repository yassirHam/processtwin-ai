import * as THREE from "three";

/** Infinite LED stage. Coordinates on the cylinder are in radians, then panel units. */
export function createWall() {
  const uniforms = {
    clock: { value: 0 },
    travel: { value: 0 },
    pointer: { value: new THREE.Vector2() },
    aspect: { value: 1 },
  };
  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 screen;
      void main() {
        screen = position.xy;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: `
      varying vec2 screen;
      uniform vec2 pointer;
      uniform float clock, travel, aspect;

      float hash(vec2 p) {
        vec3 v = fract(p.xyx * vec3(.1031, .1030, .0973));
        v += dot(v, v.yzx + 33.33);
        return fract((v.x + v.y) * v.z);
      }

      float trace(vec2 uv, vec2 pixels, float width) {
        vec2 d = abs(fract(uv + .5) - .5) / pixels;
        return 1. - smoothstep(width - .5, width + .5, min(d.x, d.y));
      }

      void main() {
        float t = clock * .176;
        vec2 ray = screen * vec2(aspect, 1.) * .783;
        ray += pointer * .047;
        vec2 uv = vec2(atan(ray.x), ray.y * inversesqrt(1. + ray.x * ray.x));
        uv += vec2(.46, -.051) * travel - pointer * .022;
        vec2 panel = uv * 5.85 + vec2(.5, .46);
        vec2 px = max(fwidth(panel), vec2(.0001));
        vec2 id = floor(panel);
        vec2 q = fract(panel) - .5;
        float cell = hash(id);
        float facet = .53 + .57 * cell;
        vec2 p = uv - travel * vec2(.338, -.052);
        p += q * .024 * (cell - .44);
        p.x += .04 * sin(t + p.y * 3.);
        p.y += .135 * sin(4.8 * p.x + t * .86 + .42 * sin(5. * p.y - t));

        // Broad sheets of folded light, interrupted at the bevel of every panel.
        vec2 f = p * vec2(3.2, 5.9);
        f += .68 * vec2(sin(f.y + .73 * t), cos(f.x - t));
        f += .3 * sin(f.yx * 2.2 + vec2(t, -t * .7));
        float seam = abs(sin(f.y + .56 * f.x - t * .5));
        float wave = .5 + .5 * cos(f.x - .46*f.y + t);
        float fold = .25 + .45 * wave + .31 * cos(f.y - .8 * t);
        float streak = (.64 * exp(-seam * 10.) + .26 * exp(-seam * 3.)) * wave;
        float windowLight = exp(-4.8 * abs(sin(3.9*p.x + .18 * p.y + .52*t)));
        float radial = exp(-dot(screen * screen, vec2(3.3, 1.72)));
        float light = (.08 + .92 * radial) * facet;

        vec3 base = vec3(.105,.185,.83);
        vec3 flare = vec3(.36,.72,1.);
        float map = smoothstep(0., 1., travel);
        float forecast = smoothstep(1., 2., travel);
        float twin = smoothstep(2., 3., travel);
        base = mix(base, vec3(.017,.51,.66), map);
        flare = mix(flare, vec3(.34,1.,.91), map);
        base = mix(base, vec3(.87,.26,.073), forecast);
        flare = mix(flare, vec3(1.,.78,.39), forecast);
        base = mix(base, vec3(.38,.1,.85), twin);
        flare = mix(flare, vec3(.79,.56,1.), twin);

        float review = smoothstep(3.,4.,travel);
        base = mix(base,vec3(.03,.37,.74),review);
        flare = mix(flare,vec3(.3,.93,1.),review);
        vec3 emission = base * (.145 + .68 * fold) + flare * (.32 * streak + .18*windowLight);
        emission *= light * (1. - .22 * map);
        vec3 glass = vec3(.011,.014,.029) + vec3(.014,.018,.027) * cell;
        glass += (.053 + .042 * cell) * vec3(.67,.82,1.) * windowLight * radial;
        vec3 color = glass + emission;

        // LED pitch fades below Nyquist at the back of the wall.
        vec2 pitch = 41. * px;
        vec2 mask = (1. - smoothstep(vec2(.31),vec2(.5),pitch)) * cos(panel * 257.6106);
        color *= 1. - .12 * (mask.x + mask.y);
        vec2 edge = .5 - abs(q);
        float bezel = smoothstep(.003,.017,min(edge.x,edge.y));
        color *= .31 + .69 * bezel;
        color += vec3(.04,.047,.065) * trace(panel * 4., px * 4., .48);
        color += max(0., .018 - min(edge.x,edge.y)) * facet;
        color *= 1. - .45 * smoothstep(.55,1.55,dot(screen,screen));

        vec2 d = edge / px;
        float crosshair = (1. - smoothstep(.42,1.35,min(d.x,d.y))) *
                          (1. - smoothstep(.041,.05,max(edge.x,edge.y)));
        color += vec3(.64,.78,.97) * crosshair * (.22 + .21 * radial);
        color += (hash(gl_FragCoord.xy) - .5) * .015;
        gl_FragColor = vec4(color, 1.);
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return {
    mesh,
    update(time: number, progress: number, x: number, y: number, aspect: number) {
      uniforms.clock.value = time;
      uniforms.travel.value = progress;
      uniforms.pointer.value.set(x, y);
      uniforms.aspect.value = aspect;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
