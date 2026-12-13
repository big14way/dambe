// A fighter built from simple shapes. Each frame the joints are worked out from a few
// numbers (crouch, lean, twist, where each hand should be), and every limb is laid
// between two joints. Nothing is loaded: the cord, the cloth and the skin are drawn here.
//
// Local frame: the fighter stands on y = 0 and faces +z. Their right hand is on -x.

import * as THREE from 'three'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = V(0, 1, 0)

const ARM = [0.29, 0.27] // upper arm, forearm
const LEG = [0.45, 0.45] // thigh, shin

// Twisted cord: diagonal bands with a little shading in each.
function cordTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  g.fillStyle = '#c9b48a'
  g.fillRect(0, 0, 128, 128)
  for (let i = -128; i < 256; i += 10) {
    const grad = g.createLinearGradient(i, 0, i + 10, 0)
    grad.addColorStop(0, '#8a7350')
    grad.addColorStop(0.45, '#e3d2a8')
    grad.addColorStop(1, '#7a6444')
    g.fillStyle = grad
    g.beginPath()
    g.moveTo(i, 0)
    g.lineTo(i + 10, 0)
    g.lineTo(i + 10 + 40, 128)
    g.lineTo(i + 40, 128)
    g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1, 3)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// Woven wrapper cloth: bands of colour crossed with fine threads.
function clothTexture(a, b, c) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const g = cv.getContext('2d')
  const bands = [a, a, b, a, c, a, b]
  for (let i = 0; i < 128; i++) {
    g.fillStyle = bands[Math.floor(i / 9) % bands.length]
    g.fillRect(i, 0, 1, 128)
  }
  g.globalAlpha = 0.18
  for (let j = 0; j < 128; j += 2) {
    g.fillStyle = j % 4 ? '#000' : '#fff'
    g.fillRect(0, j, 128, 1)
  }
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// Two-bone reach: where the elbow (or knee) goes for a hand (or foot) at `end`.
export function bend(root, end, a, b, pole, out = V()) {
  const dir = end.clone().sub(root)
  let d = dir.length()
  d = Math.max(Math.abs(a - b) + 1e-3, Math.min(a + b - 1e-3, d))
  dir.normalize()
  const x = (a * a - b * b + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, a * a - x * x))
  const side = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize()
  out.copy(root).addScaledVector(dir, x).addScaledVector(side, h)
  const reach = end.clone().sub(root)
  if (reach.length() > a + b) end.copy(root).addScaledVector(reach.normalize(), a + b - 1e-3)
  return out
}

export function makeFighter(look = {}) {
  const skin = new THREE.MeshStandardMaterial({ color: look.skin ?? '#5a3a26', roughness: 0.55, metalness: 0.05 })
  const cordMat = new THREE.MeshStandardMaterial({ map: cordTexture(), roughness: 0.9 })
  const cloth = new THREE.MeshStandardMaterial({ map: clothTexture(...(look.cloth ?? ['#e9e1cf', '#203a78', '#b23a2a'])), roughness: 0.95, side: THREE.DoubleSide })
  const hair = new THREE.MeshStandardMaterial({ color: '#1b1410', roughness: 1 })
  const leather = new THREE.MeshStandardMaterial({ color: '#4a2c17', roughness: 0.8 })

  const group = new THREE.Group()
  // a limb is a tapered cylinder laid between two joints, with a ball at each joint
  const part = (r, mat, r2 = r) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, 1, 16, 1), mat)
    m.castShadow = true
    group.add(m)
    return m
  }
  const layPart = (m, from, to) => {
    const d = to.clone().sub(from)
    const len = Math.max(0.001, d.length())
    m.position.copy(from).addScaledVector(d, 0.5)
    m.quaternion.setFromUnitVectors(UP, d.normalize())
    m.scale.set(1, len, 1)
  }

  const ball = (r, mat, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat)
    m.scale.set(sx, sy, sz)
    m.castShadow = true
    group.add(m)
    return m
  }

  const chest = ball(0.2, skin, 1.05, 1.0, 0.68)
  const belly = ball(0.16, skin, 1.0, 1.15, 0.78)
  const head = ball(0.105, skin, 0.92, 1.12, 1.0)
  const scalp = ball(0.107, hair, 0.93, 0.8, 1.0)
  const neck = part(0.055, skin, 0.05)
  const upperL = part(0.058, skin, 0.046)
  const upperR = part(0.062, skin, 0.05)
  const foreL = part(0.046, skin, 0.034)
  const foreR = part(0.056, cordMat, 0.05) // the bound arm: cord from elbow to wrist
  const handL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.1, 0.03), skin)
  const fingersL = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.085, 0.022), skin)
  handL.castShadow = fingersL.castShadow = true
  group.add(handL, fingersL)
  const fistR = ball(0.058, cordMat, 1, 0.9, 1.05)
  const joints = {
    shL: ball(0.062, skin), shR: ball(0.066, skin), elL: ball(0.046, skin), elR: ball(0.052, cordMat),
    knL: ball(0.062, skin), knR: ball(0.062, skin), wrL: ball(0.036, skin),
  }
  const thighL = part(0.085, skin, 0.06)
  const thighR = part(0.085, skin, 0.06)
  const shinL = part(0.06, skin, 0.04)
  const shinR = part(0.06, skin, 0.04)
  const footL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.24), skin)
  const footR = footL.clone()
  footL.castShadow = footR.castShadow = true
  group.add(footL, footR)
  // the wrapper round the hips, and a charm on a cord round the bound arm
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.36, 28, 1, true), cloth)
  wrap.castShadow = true
  group.add(wrap)
  const knot = ball(0.045, cloth, 1.3, 0.8, 0.8)
  const charm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.03), leather)
  group.add(charm)
  const eyes = [ball(0.012, new THREE.MeshBasicMaterial({ color: '#efe6d8' })), ball(0.012, new THREE.MeshBasicMaterial({ color: '#efe6d8' }))]

  // pose: what the picture follows, eased toward `want` each frame
  const want = {
    crouch: 0.06,
    lean: 0.06,
    twist: 0.18,
    lead: V(0.1, 1.45, 0.32), // open hand, left
    spear: V(-0.17, 1.52, 0.02), // bound fist, right, held back by the ear
    snap: V(), // where a blow pushes the head and chest
    down: 0, // 0 standing, 1 knee and hand on the ground
    sway: 0,
  }
  const cur = { ...want, lead: want.lead.clone(), spear: want.spear.clone(), snap: V() }

  const J = {}
  let t0 = 0

  function update(dt, t) {
    t0 = t
    const k = (rate) => 1 - Math.exp(-rate * dt)
    for (const key of ['crouch', 'lean', 'twist', 'down', 'sway']) cur[key] += (want[key] - cur[key]) * k(key === 'down' ? 5 : 10)
    cur.lead.lerp(want.lead, k(18))
    cur.spear.lerp(want.spear, k(want.fast ? 40 : 14))
    cur.snap.lerp(want.snap, k(12))
    want.snap.multiplyScalar(Math.exp(-6 * dt))

    const bob = Math.sin(t * 5.2) * 0.012 * (1 - cur.down)
    const down = cur.down
    // feet: left foot forward
    const fL = V(0.16, 0, 0.18 - down * 0.05)
    const fR = V(-0.17, 0, -0.2)
    const hipY = 0.96 - cur.crouch * 0.4 + bob - down * 0.5
    const hips = V(cur.sway * 0.05 + down * 0.05, hipY, -0.02 + down * 0.05)
    const lean = cur.lean + down * 0.35
    const tw = cur.twist
    const ct = Math.cos(tw)
    const st = Math.sin(tw)
    const rot = (v) => V(v.x * ct + v.z * st, v.y, -v.x * st + v.z * ct)
    const chestC = hips.clone().add(V(0, 0.4, lean * 0.3)).add(cur.snap.clone().multiplyScalar(0.5))
    const neckB = chestC.clone().add(V(0, 0.2, lean * 0.08)).add(cur.snap.clone().multiplyScalar(0.3))
    const headC = neckB.clone().add(V(0, 0.15, 0.02)).add(cur.snap)
    const shL = chestC.clone().add(rot(V(0.21, 0.1, 0)))
    const shR = chestC.clone().add(rot(V(-0.21, 0.1, 0)))

    // hands: when down, the right hand goes to the ground
    const hL = cur.lead.clone()
    const hR = cur.spear.clone().lerp(V(-0.3, 0.04, 0.45), down)
    const eL = bend(shL, hL, ARM[0], ARM[1], V(0.6, -1, -0.3).normalize())
    const eR = bend(shR, hR, ARM[0], ARM[1], V(-0.6, -1, -0.4).normalize())
    // legs: in a fall the right knee goes down
    const kneeTarget = V(-0.15, 0.05, 0.25)
    const fR2 = fR.clone().lerp(V(-0.15, 0.05, -0.25), down)
    const kL = bend(V(0.1, hipY, hips.z).add(V(hips.x, 0, 0)), fL, LEG[0], LEG[1], V(0.1, 0, 1).normalize())
    const hipR = V(-0.1 + hips.x, hipY, hips.z)
    let kR = bend(hipR, fR2, LEG[0], LEG[1], V(-0.1, 0, 1).normalize())
    if (down > 0.01) kR = kR.lerp(kneeTarget, down)

    chest.position.copy(chestC)
    chest.rotation.set(-lean * 0.6, tw, 0)
    belly.position.copy(hips.clone().lerp(chestC, 0.45))
    belly.rotation.set(-lean * 0.4, tw * 0.5, 0)
    wrap.position.copy(hips).add(V(0, -0.04, 0))
    wrap.rotation.set(-lean * 0.2, tw * 0.3, 0)
    knot.position.copy(hips).add(rot(V(0.04, 0.12, 0.2)))
    layPart(neck, chestC.clone().add(V(0, 0.12, 0)), headC.clone().add(V(0, -0.06, 0)))
    head.position.copy(headC)
    head.rotation.set(-cur.snap.z * 2 - lean * 0.3, tw * 0.6, cur.snap.x * 2)
    scalp.position.copy(headC).add(V(0, 0.035, -0.01))
    scalp.rotation.copy(head.rotation)
    const face = V(0, 0.015, 0.09).applyEuler(head.rotation)
    eyes[0].position.copy(headC).add(face).add(V(0.035, 0, 0).applyEuler(head.rotation))
    eyes[1].position.copy(headC).add(face).add(V(-0.035, 0, 0).applyEuler(head.rotation))

    layPart(upperL, shL, eL)
    layPart(foreL, eL, hL)
    layPart(upperR, shR, eR)
    layPart(foreR, eR, hR)
    // open hand: palm faces where it is pushing (forward), fingers up
    handL.position.copy(hL)
    const pointing = hL.clone().sub(eL).normalize()
    handL.quaternion.setFromUnitVectors(UP, pointing.clone().lerp(UP, 0.6).normalize())
    fingersL.position.copy(hL).addScaledVector(pointing.clone().lerp(UP, 0.6).normalize(), 0.085)
    fingersL.quaternion.copy(handL.quaternion)
    fistR.position.copy(hR)
    joints.shL.position.copy(shL)
    joints.shR.position.copy(shR)
    joints.elL.position.copy(eL)
    joints.elR.position.copy(eR)
    joints.wrL.position.copy(hL.clone().lerp(eL, 0.12))
    charm.position.copy(eR.clone().lerp(shR, 0.35))
    charm.quaternion.copy(upperR.quaternion)

    layPart(thighL, V(0.1 + hips.x, hipY, hips.z), kL)
    layPart(shinL, kL, fL)
    layPart(thighR, hipR, kR)
    layPart(shinR, kR, fR2)
    joints.knL.position.copy(kL)
    joints.knR.position.copy(kR)
    footL.position.copy(fL).add(V(0, 0.025, 0.05))
    footR.position.copy(fR2).add(V(0, 0.025, 0.05))

    J.head = headC
    J.chest = chestC
    J.lead = hL
    J.spear = hR
    J.hips = hips
  }

  return { group, want, cur, joints: J, update, time: () => t0, materials: { skin, cord: cordMat, cloth } }
}
