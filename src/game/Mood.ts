import { Color, DirectionalLight, HemisphereLight, PCFShadowMap, Vector3 } from 'three'
import type { Scene, WebGLRenderer } from 'three'
import type { ShiftId } from './Shift'

interface Mood { sun: number; power: number; from: [number, number, number]; sky: number; earth: number; fill: number; back: number; leaves: number; glow: number; haze: number; falling: number }
/** The light for each shift, before dawn and once everybody is up. `from` is where the sun (or the moon) is; `haze` tints the edges of the picture (style.css); `falling` is how much snow is in the air. */
const NIGHT = { power: 1, sky: 0x6f8ad0, earth: 0x3a4474, fill: 1.25, glow: 1, falling: 0 }, MORNING = { power: 2.7, sky: 0xb4ccf4, earth: 0x8a8078, fill: 1.45, glow: 0, falling: 0 }
const MOODS: Record<ShiftId, [Mood, Mood]> = {
  early: [{ ...NIGHT, sun: 0x9ab4f4, from: [-0.6, 1, -0.5], back: 0x1a2648, leaves: 0x4f8068, haze: 0x0f1a3e }, { ...MORNING, sun: 0xffd9a0, from: [0.95, 0.7, -0.35], back: 0xe0b48a, leaves: 0x6a9a4a, haze: 0xf0a860 }],
  bottles: [{ ...NIGHT, sun: 0x8ed0d8, sky: 0x5fa0b0, earth: 0x2f5058, from: [0.5, 1.1, -0.5], back: 0x153038, leaves: 0x4a8a78, haze: 0x0c2a34 }, { ...MORNING, sun: 0xfff0d0, sky: 0xb4e0e4, from: [0.8, 0.9, -0.4], back: 0xb8d8d0, leaves: 0x5a9a60, haze: 0x8accc0 }],
  bear: [{ ...NIGHT, sun: 0xb8a4f0, sky: 0x8a78c8, earth: 0x4a3a70, from: [-0.5, 1, -0.6], back: 0x241c44, leaves: 0x5a7a74, haze: 0x1e1440 }, { ...MORNING, sun: 0xffb8a0, sky: 0xd0b4e4, from: [0.95, 0.6, -0.3], back: 0xe0a8a8, leaves: 0x6a9058, haze: 0xf08a90 }],
  bank: [{ ...NIGHT, sun: 0x8aa8f8, sky: 0x5a78c8, from: [-0.7, 0.9, -0.4], back: 0x101c40, leaves: 0x4a7a6a, haze: 0x081234 }, { ...MORNING, sun: 0xffc08a, power: 2.9, sky: 0xcccaf0, from: [0.98, 0.5, -0.25], back: 0xe89a64, leaves: 0x7a9448, haze: 0xf0803c }],
  boxing: [{ ...NIGHT, power: 0.8, fill: 1.05, sun: 0xa8c0ff, sky: 0x7c94dc, from: [0.5, 1.1, -0.5], back: 0x22305e, leaves: 0x6a8a88, haze: 0x182450, falling: 0.6 }, { ...MORNING, power: 2, fill: 1.15, sun: 0xffe0c0, sky: 0xb8ccf4, from: [0.8, 0.8, -0.4], back: 0xc4cce4, leaves: 0x8aa890, haze: 0xb0bce8, falling: 0.25 }],
}
const one = new Color(), two = new Color()

export class Light {
  private sun = new DirectionalLight()
  private sky = new HemisphereLight()
  private from = new Vector3()
  private scene: Scene
  private id: ShiftId = 'early'
  constructor(scene: Scene, renderer: WebGLRenderer) {
    this.scene = scene
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(2048)
    this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0004; this.sun.shadow.radius = 1
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 170
    scene.background = new Color()
    scene.add(this.sun, this.sun.target, this.sky)
  }
  /** dawn: from 0, the middle of the night, to 1, when everybody is up. Returns the rest of the mood, for the scenery. */
  set(id: ShiftId, dawn: number) {
    const [a, b] = MOODS[id], t = dawn * dawn * (3 - 2 * dawn), mix = (k: 'power' | 'fill' | 'glow' | 'falling') => a[k] + (b[k] - a[k]) * t
    const tint = (k: 'sun' | 'sky' | 'earth' | 'back' | 'leaves' | 'haze') => one.set(a[k]).lerp(two.set(b[k]), t)
    this.sun.color.copy(tint('sun')); this.sun.intensity = mix('power')
    // The moon goes down before the sun comes up, so the shadows never swing past.
    this.from.set(...(t < 0.4 ? a : b).from).normalize(); this.sun.intensity *= 0.45 + 0.55 * Math.min(1, Math.abs(t - 0.4) * 5)
    this.sky.color.copy(tint('sky')); this.sky.groundColor.copy(tint('earth')); this.sky.intensity = mix('fill') + 0.55 * Math.sin(Math.PI * t) // and the sky makes up for it
    ;(this.scene.background as Color).copy(tint('back'))
    document.documentElement.style.setProperty('--haze', '#' + tint('haze').getHexString()); if (this.id !== id || !document.body.dataset.mood) document.body.dataset.mood = this.id = id
    return { leaves: tint('leaves').getHex(), glow: mix('glow'), falling: mix('falling') }
  }
  /** Keeps the shadows sharp by covering only what can be seen. Moves in whole texels so edges don't crawl. */
  follow(focus: Vector3, reach: number) {
    const c = this.sun.shadow.camera, size = Math.ceil(reach / 4) * 4, texel = size * 2 / 2048
    if (c.right !== size) { c.right = c.top = size; c.left = c.bottom = -size; c.updateProjectionMatrix() }
    this.sun.target.position.set(Math.round(focus.x / texel) * texel, focus.y, Math.round(focus.z / texel) * texel)
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.from, 85)
  }
}
