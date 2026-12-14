// Beyond the crowd: the mud walls and houses of a Hausa town, with the horn-like pinnacles (zankwaye) on
// their parapets, wooden rain spouts and raised plaster patterns on the fronts; acacias, a baobab (kuka)
// bare in the dry season, and scrub on the horizon. Made in code and merged into a few meshes.

import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)

function rand(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// the same offset for the same point, so a shape can be roughened without splitting at its seams
const lump = (x, y, z) => Math.sin(x * 3.1 + y * 1.7) * Math.cos(z * 2.9 - x * 1.3) + 0.5 * Math.sin(y * 5.3 + z * 4.1)

// Hand-laid mud plaster: patches laid on at different times, smears from the palm, grit.
function plasterTexture() {
  const S = 512
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  const r = rand(9)
  g.fillStyle = '#b4774b'
  g.fillRect(0, 0, S, S)
  const wrap = (draw) => {
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) draw(dx, dy)
  }
  for (let i = 0; i < 46; i++) {
    const x = r() * S
    const y = r() * S
    const rad = 30 + r() * 100
    const col = r() < 0.5 ? '222,170,120' : '118,70,40'
    const a = 0.08 + r() * 0.1
    wrap((dx, dy) => {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad)
      gr.addColorStop(0, `rgba(${col},${a})`)
      gr.addColorStop(1, `rgba(${col},0)`)
      g.fillStyle = gr
      g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2)
    })
  }
  g.lineCap = 'round'
  for (let i = 0; i < 320; i++) {
    const x = r() * S
    const y = r() * S
    const len = 18 + r() * 60
    const bend = (r() - 0.5) * 20
    const tilt = (r() - 0.5) * 0.6
    const w = 2 + r() * 6
    const col = r() < 0.55 ? `rgba(230,182,134,${0.07 + r() * 0.08})` : `rgba(96,56,30,${0.06 + r() * 0.08})`
    wrap((dx, dy) => {
      g.strokeStyle = col
      g.lineWidth = w
      g.beginPath()
      g.moveTo(x + dx, y + dy)
      g.quadraticCurveTo(x + dx + len / 2, y + dy + bend + tilt * len * 0.5, x + dx + len, y + dy + tilt * len)
      g.stroke()
    })
  }
  const img = g.getImageData(0, 0, S, S)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * 22 - (r() < 0.012 ? 50 : 0) // grit and small holes
    d[i] += n
    d[i + 1] += n * 0.85
    d[i + 2] += n * 0.7
  }
  g.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// Zayyana: the raised patterns plastered across the top of a house front. Three designs stacked in one
// texture: a knot with rings either side, nested diamonds, and a row of rings and bars, each under a
// zigzag band. Drawn a little lighter than the wall with a shadow under, as relief looks in low sun.
const RELIEF_ROWS = 3
function reliefTexture() {
  const W = 512
  const H = 160
  const c = document.createElement('canvas')
  c.width = W
  c.height = H * RELIEF_ROWS
  const g = c.getContext('2d')
  g.lineJoin = g.lineCap = 'round'
  for (let row = 0; row < RELIEF_ROWS; row++) {
    const top = row * H
    const shapes = []
    const ring = (x, y, rad) => shapes.push((o) => g.arc(x + o, top + y + o, rad, 0, Math.PI * 2))
    const poly = (x, y, s, rot, sides = 4) =>
      shapes.push((o) => {
        for (let k = 0; k <= sides; k++) {
          const a = rot + (k * Math.PI * 2) / sides + Math.PI / 4
          const px = x + o + Math.cos(a) * s
          const py = top + y + o + Math.sin(a) * s
          k ? g.lineTo(px, py) : g.moveTo(px, py)
        }
      })
    const mid = H * 0.6
    if (row === 0) {
      poly(W / 2, mid, 46, 0)
      poly(W / 2, mid, 46, Math.PI / 4)
      ring(W / 2, mid, 20)
      for (const sx of [-1, 1]) for (let k = 1; k <= 2; k++) (ring(W / 2 + sx * (70 + k * 62), mid, 18), ring(W / 2 + sx * (70 + k * 62), mid, 8))
    } else if (row === 1) {
      for (const sx of [-1, 0, 1]) for (const s of [44, 28, 12]) poly(W / 2 + sx * 150, mid, s, Math.PI / 4)
    } else {
      for (let k = -3; k <= 3; k++) {
        if (k % 2) shapes.push((o) => (g.moveTo(W / 2 + k * 62 + o, top + mid - 34 + o), g.lineTo(W / 2 + k * 62 + o, top + mid + 34 + o)))
        else (ring(W / 2 + k * 62, mid, 22), ring(W / 2 + k * 62, mid, 6))
      }
    }
    shapes.push((o) => {
      const n = 22
      for (let k = 0; k <= n; k++) {
        const px = 10 + o + ((W - 20) * k) / n
        const py = top + o + (k % 2 ? 12 : 30)
        k ? g.lineTo(px, py) : g.moveTo(px, py)
      }
    })
    const pass = (style, o, w) => {
      g.strokeStyle = style
      g.lineWidth = w
      for (const sh of shapes) {
        g.beginPath()
        sh(o)
        g.stroke()
      }
    }
    pass('rgba(70,38,20,0.55)', 3, 9) // shadow
    pass('#c48a5c', 0, 8) // raised plaster
    pass('rgba(240,200,150,0.35)', -1, 2.5) // lit edge
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// paint a geometry with a colour that darkens near the ground, where rain splashes and dust settle
function paint(geo, col, splash = 0.25) {
  const p = geo.attributes.position
  const out = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const k = 1 - splash * (1 - THREE.MathUtils.smoothstep(y, 0, 0.7))
    out[i * 3] = col.r * k
    out[i * 3 + 1] = col.g * k * (1 - 0.04 * (1 - k))
    out[i * 3 + 2] = col.b * k * (1 - 0.08 * (1 - k))
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3))
  return geo
}

// A compound wall along an arc: rounded on top, leaning and wavering as a hand-built wall does.
function wallGeometry(R, a0, a1, H, r) {
  const T = 0.36
  const n = Math.ceil(((a1 - a0) * R) / 0.3)
  const prof = [
    [T / 2, 0],
    [T / 2 + 0.01, H - 0.12],
    [0, H + 0.04],
    [-T / 2 - 0.01, H - 0.12],
    [-T / 2, 0],
  ]
  const pos = []
  const uv = []
  const idx = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    const wob = (r() - 0.5) * 0.03 + 0.05 * Math.sin(i * 0.7)
    const dh = 0.1 * Math.sin(i * 0.23 + 1.3) + 0.05 * Math.sin(i * 1.9) + (r() - 0.5) * 0.03
    const s = R * (a - a0)
    for (const [dr, y] of prof) {
      const yy = y === 0 ? 0 : y + dh
      const rr = R + dr + wob + (y === 0 ? 0 : -0.03) // leans in a little
      pos.push(Math.cos(a) * rr, yy, Math.sin(a) * rr)
      uv.push(s / 3, (yy + Math.abs(dr)) / 3)
    }
  }
  const P = prof.length
  for (let i = 0; i < n; i++)
    for (let k = 0; k < P - 1; k++) {
      const a = i * P + k
      const b = a + 1
      const c = a + P
      const d = c + 1
      idx.push(a, b, c, b, d, c)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

function placed(geo, x, y, z, rx = 0, rz = 0, M = null) {
  geo.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), V(1, 1, 1)))
  if (M) geo.applyMatrix4(M)
  return geo
}

// box UVs in metres, so the plaster is the same size on every wall
function boxUV(geo) {
  const p = geo.attributes.position
  const n = geo.attributes.normal
  const uv = geo.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const side = Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i)
    uv.setXY(i, side / 3, (Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i)) / 3)
  }
  return geo
}

function house(mud, wood, relief, R, deg, w, h, d, tint, r) {
  const a = (deg * Math.PI) / 180
  const o = new THREE.Object3D()
  o.position.set(Math.cos(a) * R, 0, Math.sin(a) * R)
  o.lookAt(0, 0, 0)
  o.updateMatrixWorld()
  const M = o.matrixWorld
  const col = new THREE.Color('#ffffff').multiplyScalar(tint)
  const add = (geo, x, y, z, rx, rz) => mud.push(paint(placed(boxUV(geo), x, y, z, rx, rz, M), col))
  add(new THREE.BoxGeometry(w, h, d), 0, h / 2, 0)
  const p = 0.42
  const t = 0.18
  add(new THREE.BoxGeometry(w, p, t), 0, h + p / 2, d / 2 - t / 2)
  add(new THREE.BoxGeometry(w, p, t), 0, h + p / 2, -d / 2 + t / 2)
  add(new THREE.BoxGeometry(t, p, d - 2 * t), w / 2 - t / 2, h + p / 2, 0)
  add(new THREE.BoxGeometry(t, p, d - 2 * t), -w / 2 + t / 2, h + p / 2, 0)
  // zankwaye at the corners, leaning out; more along the front of the bigger houses
  const horn = (x, z, lean) => {
    const tall = 0.55 + r() * 0.25
    const geo = new THREE.ConeGeometry(0.12, tall, 8)
    mud.push(paint(placed(geo, x, h + p + tall / 2 - 0.04, z, z > 0 ? lean : -lean, -Math.sign(x) * lean, M), col))
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) horn(sx * (w / 2 - t / 2), sz * (d / 2 - t / 2), 0.16)
  if (w > 3.8) for (const sx of [-1, 1]) horn(sx * w * 0.2, d / 2 - t / 2, 0.06)
  // wooden rain spouts through the parapet, pointing a little down
  const spouts = w > 4 ? [-0.32, 0, 0.32] : [-0.25, 0.25]
  for (const f of spouts) {
    const geo = new THREE.CylinderGeometry(0.045, 0.06, 0.8, 6)
    wood.push(paint(placed(geo, f * w, h + 0.08, d / 2 + 0.3, Math.PI / 2 + 0.14, 0, M), new THREE.Color('#5b3a22'), 0))
  }
  // the raised pattern across the top of the front
  const bh = (w * 0.9 * 160) / 512
  const band = new THREE.PlaneGeometry(w * 0.9, bh)
  const row = (r() * RELIEF_ROWS) | 0
  const uv = band.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, (RELIEF_ROWS - 1 - row + uv.getY(i)) / RELIEF_ROWS)
  relief.push(paint(placed(band, 0, h - bh / 2 - 0.1, d / 2 + 0.03, 0, 0, M), col, 0))
}

// a cylinder from p to q, its radius going from r0 to r1
function limb(p, q, r0, r1, seg = 7) {
  const len = p.distanceTo(q)
  const geo = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true)
  geo.translate(0, len / 2, 0)
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), q.clone().sub(p).normalize()))
  geo.translate(p.x, p.y, p.z)
  return geo
}

// a lumpy ball of leaves: smooth enough to shade softly, rough enough not to look like a ball
function clump(scale = 1) {
  let geo = new THREE.IcosahedronGeometry(1, 1)
  geo.deleteAttribute('normal')
  geo.deleteAttribute('uv')
  geo = mergeVertices(geo)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const k = 1 + 0.22 * lump(x * scale, y * scale, z * scale)
    p.setXYZ(i, x * k, y * k, z * k)
  }
  geo.computeVertexNormals()
  return geo
}

function leafColour(geo, r, dark, light) {
  const n = geo.attributes.normal
  const out = new Float32Array(n.count * 3)
  const c = new THREE.Color()
  const shift = (r() - 0.5) * 0.12
  for (let i = 0; i < n.count; i++) {
    c.copy(dark).lerp(light, THREE.MathUtils.clamp(0.5 + n.getY(i) * 0.5 + shift + (r() - 0.5) * 0.25, 0, 1))
    out.set([c.r, c.g, c.b], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3))
  return geo
}

const BARK = new THREE.Color('#4a3727')
const LEAF_DARK = new THREE.Color('#2c3618')
const LEAF_LIGHT = new THREE.Color('#7d8644')

// Umbrella thorn: a short trunk that forks into limbs reaching up to a wide flat crown.
function acacia(bark, leaves, x, z, H, spread, r) {
  const fork = V(x + (r() - 0.5) * 0.5, H * 0.36, z + (r() - 0.5) * 0.5)
  bark.push(paint(limb(V(x, -0.05, z), fork, 0.24, 0.17, 8), BARK, 0))
  const limbs = 3 + ((r() * 2) | 0)
  for (let i = 0; i < limbs; i++) {
    const ang = (i / limbs) * Math.PI * 2 + r() * 0.9
    const out = spread * (0.4 + r() * 0.35)
    const tip = V(x + Math.cos(ang) * out, H - 0.3 - r() * 0.3, z + Math.sin(ang) * out)
    const mid = fork.clone().lerp(tip, 0.45).add(V(0, 0.3, 0))
    bark.push(paint(limb(fork, mid, 0.14, 0.1), BARK, 0), paint(limb(mid, tip, 0.1, 0.045), BARK, 0))
  }
  const n = 16 + ((r() * 7) | 0)
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * spread
    const s = 0.5 + r() * 0.55
    const geo = clump(1 + r())
    geo.scale(s * 1.3, s * 0.4, s * 1.3)
    geo.translate(x + Math.cos(a) * d, H + (1 - d / spread) * 0.25 + (r() - 0.5) * 0.25, z + Math.sin(a) * d)
    leaves.push(leafColour(geo, r, LEAF_DARK, LEAF_LIGHT))
  }
}

// Kuka, the baobab: a swollen trunk and a few thick bare branches, as it stands in the dry season.
function baobab(bark, x, z, r) {
  const H = 4.6
  const geo = new THREE.CylinderGeometry(1, 1, H, 18, 8, true)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + H / 2) / H
    const ang = Math.atan2(p.getZ(i), p.getX(i))
    const rad = (1.35 - 0.75 * t * t + 0.18 * Math.max(0, 0.25 - t) * 4) * (1 + 0.06 * Math.sin(ang * 5 + t * 3))
    p.setXYZ(i, Math.cos(ang) * rad + x, p.getY(i) + H / 2 - 0.05, Math.sin(ang) * rad + z)
  }
  geo.computeVertexNormals()
  const grey = new THREE.Color('#4b4038')
  bark.push(paint(geo, grey, 0.2))
  const top = H - 0.2
  const n = 7
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + r() * 0.5
    const base = V(x + Math.cos(ang) * 0.45, top, z + Math.sin(ang) * 0.45)
    const out = 1.4 + r() * 1.4
    const tip = V(x + Math.cos(ang) * (0.45 + out), top + 1.0 + r() * 1.2, z + Math.sin(ang) * (0.45 + out))
    bark.push(paint(limb(base, tip, 0.3, 0.12), grey, 0))
    for (let k = 0; k < 2; k++) {
      const b2 = ang + (k ? 0.6 : -0.6) * (0.5 + r())
      const tw = tip.clone().add(V(Math.cos(b2) * (0.5 + r() * 0.6), 0.4 + r() * 0.6, Math.sin(b2) * (0.5 + r() * 0.6)))
      bark.push(paint(limb(tip, tw, 0.11, 0.04, 5), grey, 0))
    }
  }
}

export function buildVillage(scene) {
  const r = rand(4242)
  const mud = []
  const wood = []
  const relief = []
  const bark = []
  const leaves = []

  // the compound wall round the ground, and a lower wall further off on the right
  const wallCol = new THREE.Color('#ffffff')
  mud.push(paint(wallGeometry(13, -3.3, -1.08, 2.05, r), wallCol))
  mud.push(paint(wallGeometry(20, -0.98, -0.42, 1.7, r), wallCol.clone().multiplyScalar(0.95)))
  // gate posts where the walls end
  for (const [R, a, h] of [
    [13, -1.08, 2.5],
    [20, -0.98, 2.1],
    [20, -0.42, 2.1],
  ]) {
    const o = new THREE.Object3D()
    o.position.set(Math.cos(a) * R, 0, Math.sin(a) * R)
    o.lookAt(0, 0, 0)
    o.updateMatrixWorld()
    mud.push(paint(placed(boxUV(new THREE.BoxGeometry(0.62, h, 0.62)), 0, h / 2, 0, 0, 0, o.matrixWorld), wallCol))
    mud.push(paint(placed(new THREE.ConeGeometry(0.2, 0.7, 8), 0, h + 0.33, 0, 0, 0, o.matrixWorld), wallCol))
  }

  const houses = [
    [15.6, -164, 4.2, 3.2, 3.4],
    [16.4, -142, 3.6, 3.9, 3.2],
    [15.4, -121, 5.0, 3.1, 3.6],
    [17.4, -103, 3.4, 3.6, 3.0],
    [15.9, -86, 4.6, 3.2, 3.4],
    [16.8, -71, 3.6, 3.8, 3.2],
    [22.4, -47, 4.2, 3.1, 3.4],
    [23.2, -32, 3.6, 3.5, 3.0],
  ]
  for (const [R, deg, w, h, d] of houses) house(mud, wood, relief, R, deg, w, h, d, 0.9 + r() * 0.18, r)

  acacia(bark, leaves, -9.5, -17.5, 5.4, 3.0, r)
  acacia(bark, leaves, 5.5, -20.5, 6.0, 3.4, r)
  acacia(bark, leaves, -17.5, -9, 5.0, 2.8, r)
  acacia(bark, leaves, -2.5, -24, 5.8, 3.2, r)
  acacia(bark, leaves, 18, -4, 5.2, 3.0, r)
  acacia(bark, leaves, -19.5, 4, 5.0, 2.8, r)
  acacia(bark, leaves, 27, -22, 5.6, 3.2, r)
  baobab(bark, 13.4, -22, r)

  const plaster = plasterTexture()
  const mudMat = new THREE.MeshStandardMaterial({ map: plaster, bumpMap: plaster, bumpScale: 2, vertexColors: true, roughness: 1 })
  const reliefMat = new THREE.MeshStandardMaterial({ map: reliefTexture(), alphaTest: 0.5, vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 })
  const woodMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
  const barkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
  // the crowns move a little in the wind
  const time = { value: 0 }
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })
  leafMat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float sway = smoothstep(2.0, 6.0, position.y);
       transformed.x += sin(uTime * 1.1 + position.x * 0.35 + position.z * 0.27) * 0.05 * sway;
       transformed.z += cos(uTime * 0.9 + position.x * 0.3) * 0.035 * sway;`,
    )
  }
  leafMat.customProgramCacheKey = () => 'leaf-sway'

  const group = new THREE.Group()
  for (const [list, mat] of [
    [mud, mudMat],
    [relief, reliefMat],
    [wood, woodMat],
    [bark, barkMat],
    [leaves, leafMat],
  ]) {
    const mesh = new THREE.Mesh(mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g))), mat)
    mesh.matrixAutoUpdate = false
    group.add(mesh)
  }

  // scrub and far trees along the horizon, lost in the haze
  const scrub = new THREE.InstancedMesh(clump(1.3), new THREE.MeshStandardMaterial({ roughness: 1 }), 90)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const c = new THREE.Color()
  for (let i = 0; i < scrub.count; i++) {
    const a = -3.5 + r() * 3.9
    const R = 27 + r() * 10
    const s = 1 + r() * 2.2
    const tree = r() < 0.25
    q.setFromAxisAngle(V(0, 1, 0), r() * 6)
    m4.compose(V(Math.cos(a) * R, tree ? 3 + r() : s * 0.3, Math.sin(a) * R), q, tree ? V(2.6, 0.8, 2.6) : V(s, s * (0.45 + r() * 0.3), s * (0.8 + r() * 0.4)))
    scrub.setMatrixAt(i, m4)
    scrub.setColorAt(i, c.set(r() < 0.6 ? '#5d6434' : '#8d7a4a').multiplyScalar(0.85 + r() * 0.3))
  }
  scrub.matrixAutoUpdate = false
  group.add(scrub)
  scene.add(group)

  return {
    update(t) {
      time.value = t
    },
  }
}
