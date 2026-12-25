import * as THREE from 'three';
import { Sky } from './sky';
import type { Materials } from './batch';

/** Renderer, camera, sun and time of day. */
export class Stage {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, 0.3, 320);
  target = new THREE.Vector3(-14.6, 1, -9);
  yaw = 0.42; pitch = 0.36; distance = 21;
  private goal = { yaw: 0.42, pitch: 0.36, distance: 21 };
  private sun = new THREE.DirectionalLight('#fff', 3);
  private fill = new THREE.HemisphereLight('#bcd7ee', '#6f7a45', 1);
  private sky = new Sky();
  private shiftX = 0; private shiftY = 0;
  constructor(canvas: HTMLCanvasElement, private mats: Materials) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.02;
    this.scene.fog = new THREE.Fog('#c5d8de', 60, 210);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05;
    const c = this.sun.shadow.camera; c.left = c.bottom = -30; c.right = c.top = 30; c.near = 10; c.far = 130;
    this.scene.add(this.sun, this.sun.target, this.fill, this.sky.mesh); this.time(0.35);
  }
  quality(fast: boolean) {
    this.renderer.setPixelRatio(fast ? 1 : Math.min(window.devicePixelRatio, 2));
    const size = fast ? 1024 : 2048;
    if (this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
  }
  /** Keep the scene centred in the part of the screen that a side panel leaves free (in pixels). */
  offset(x: number, y: number) { this.shiftX = x; this.shiftY = y; this.resize(); }
  resize() {
    const e = this.renderer.domElement, w = e.clientWidth || 1, h = e.clientHeight || 1;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w < h ? 52 : 38;
    if (this.shiftX || this.shiftY) this.camera.setViewOffset(w, h, this.shiftX, this.shiftY, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
  orbit(dx: number, dy: number) { this.goal.yaw -= dx * 0.005; this.goal.pitch = THREE.MathUtils.clamp(this.goal.pitch + dy * 0.004, 0.1, 1.35); }
  zoom(f: number) { this.goal.distance = THREE.MathUtils.clamp(this.goal.distance * f, 4, 42); }
  look(o: Partial<{ yaw: number; pitch: number; distance: number }>, now = false) { Object.assign(this.goal, o); if (now) Object.assign(this, this.goal); }
  /** Direction from the target towards the camera, flat on the ground. */
  get view() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }

  /** 0 is early morning, 1 is night. */
  time(t: number) {
    const mix = (stops: [number, string][]) => { let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++; const [a, ca] = stops[i], [b, cb] = stops[i + 1]; return new THREE.Color(ca).lerp(new THREE.Color(cb), THREE.MathUtils.clamp((t - a) / (b - a), 0, 1)); };
    const angle = THREE.MathUtils.lerp(-1.0, 1.15, Math.min(t, 0.85) / 0.85), high = 0.42 + 0.5 * Math.cos(angle);
    this.sunDir.set(Math.sin(angle) * 0.95, high, 0.62).normalize();
    this.sun.color.copy(mix([[0, '#ffd9a8'], [0.25, '#fff0d2'], [0.55, '#fff1d6'], [0.78, '#ffb56b'], [0.9, '#8fa6d8'], [1, '#7f97cf']]));
    this.sun.intensity = t < 0.75 ? 3.5 : THREE.MathUtils.lerp(3.5, 0.55, Math.min(1, (t - 0.75) / 0.17));
    this.fill.color.copy(mix([[0, '#cfe0ee'], [0.7, '#c6dbee'], [0.85, '#b9a3b8'], [1, '#54699c']])); this.fill.intensity = THREE.MathUtils.lerp(1.25, 0.8, Math.max(0, (t - 0.7) / 0.3));
    const top = mix([[0, '#5f9fd0'], [0.65, '#4f94cf'], [0.82, '#5a6ea8'], [1, '#16264a']]), low = mix([[0, '#f5dcc0'], [0.25, '#cfe3ea'], [0.62, '#cfe3ea'], [0.82, '#f4b183'], [1, '#3a4a74']]);
    this.sky.set(top, low, this.sunDir, t); (this.scene.fog as THREE.Fog).color.copy(low).lerp(top, 0.18);
    const glow = THREE.MathUtils.smoothstep(t, 0.72, 0.9);
    this.mats.lamp.emissiveIntensity = 0.35 + glow * 3; this.mats.glass.emissiveIntensity = glow * 0.9; this.mats.glass.opacity = 0.45 + glow * 0.3;
  }
  private sunDir = new THREE.Vector3(0.4, 0.8, 0.5);
  update(dt: number, follow: THREE.Vector3) {
    const k = 1 - Math.exp(-dt * 7), f = 1 - Math.exp(-dt * 4);
    this.yaw += (this.goal.yaw - this.yaw) * k; this.pitch += (this.goal.pitch - this.pitch) * k; this.distance += (this.goal.distance - this.distance) * k;
    this.target.lerp(follow, f);
    const c = Math.cos(this.pitch);
    this.camera.position.set(this.target.x + Math.sin(this.yaw) * c * this.distance, Math.max(0.6, this.target.y + Math.sin(this.pitch) * this.distance), this.target.z + Math.cos(this.yaw) * c * this.distance);
    this.camera.lookAt(this.target);
    // Snap the shadow camera to whole texels so that edges do not shimmer while walking.
    const step = 60 / this.sun.shadow.mapSize.x * 4, tx = Math.round(this.target.x / step) * step, tz = Math.round(this.target.z / step) * step;
    this.sun.target.position.set(tx, 0, tz); this.sun.position.set(tx, 0, tz).addScaledVector(this.sunDir, 70);
    this.sky.mesh.position.copy(this.camera.position);
  }
  render() { this.renderer.render(this.scene, this.camera); }
}
