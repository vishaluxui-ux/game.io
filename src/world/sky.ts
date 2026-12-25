import * as THREE from 'three';

/** A painted gradient sky with soft clouds. */
export class Sky {
  private u = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, night: { value: 0 } };
  mesh = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 top, low, sun; uniform float night;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec3 v = normalize(d); float y = max(v.y, 0.0);
        vec3 c = mix(low, top, pow(smoothstep(0.0, 0.7, y), 0.65));
        vec2 p = v.xz / (y + 0.22) * 1.7; float f = n(p) * 0.5 + n(p * 2.1 + 3.0) * 0.28 + n(p * 4.3) * 0.15 + n(p * 8.7) * 0.07;
        float cloud = smoothstep(0.5, 0.78, f) * smoothstep(0.02, 0.2, y);
        c = mix(c, mix(vec3(1.0, 0.98, 0.95), low * 0.8, night), cloud * (0.8 - night * 0.45));
        c += vec3(1.0, 0.85, 0.6) * pow(max(dot(v, sun), 0.0), 60.0) * 0.35 * (1.0 - night);
        c += step(0.9975, h(floor(v.xy * 190.0) + floor(v.z * 90.0))) * night * step(0.1, y) * (1.0 - cloud) * 0.8;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  constructor() { this.mesh.frustumCulled = false; this.mesh.renderOrder = -1; }
  set(top: THREE.Color, low: THREE.Color, sun: THREE.Vector3, t: number) { this.u.top.value.copy(top); this.u.low.value.copy(low); this.u.sun.value.copy(sun); this.u.night.value = THREE.MathUtils.smoothstep(t, 0.8, 1); }
}
