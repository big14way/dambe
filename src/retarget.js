// Play a Mixamo clip on another Mixamo-named rig whose bones have different axes and rest pose
// (MakeHuman's rig is an A-pose with Blender bone rolls; the clips come from Mixamo's own T-pose rig).
// For each bone a virtual rest points the target bone along the source bone's rest direction; each frame
// the source bone's world-space change from its rest is applied onto that virtual rest. Hip motion is
// scaled by hip height. The result is a new clip: a quaternion track for every bone and a hip position
// track, sampled at 30 frames a second.
//
// A general utility, carried over from the author's earlier three.js character loader.

import * as THREE from 'three'
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js'

const PREF = ['Spine', 'Neck', 'Head', 'ForeArm', 'Hand', 'Leg', 'Foot', 'ToeBase', 'HandMiddle1', 'Arm']

function bonesOf(o) {
  const m = new Map()
  o.traverse((n) => {
    if (n.isBone) m.set(n.name, n)
  })
  return m
}

function mainChild(b) {
  const kids = b.children.filter((c) => c.isBone)
  if (!kids.length) return null
  for (const p of PREF) {
    const k = kids.find((c) => c.name.endsWith(p) || c.name.replace(/\d+$/, '').endsWith(p))
    if (k) return k
  }
  return kids[0]
}

export function retargetClip(clip, sourceRig, targetRig, fps = 30) {
  const src = skeletonClone(sourceRig)
  const tgt = skeletonClone(targetRig)
  const sb = bonesOf(src)
  const tb = bonesOf(tgt)
  src.updateMatrixWorld(true)
  tgt.updateMatrixWorld(true)
  const wq = (b) => b.getWorldQuaternion(new THREE.Quaternion())
  const wp = (b) => b.getWorldPosition(new THREE.Vector3())

  const srcRest = new Map()
  const tgtVirtual = new Map()
  const align = new Map()
  const order = [] // parents before children
  const hipsName = [...tb.keys()].find((n) => /Hips$/.test(n))
  const walk = (b) => {
    order.push(b)
    for (const c of b.children) if (c.isBone) walk(c)
  }
  if (hipsName) walk(tb.get(hipsName))
  for (const b of order) {
    const s = sb.get(b.name)
    if (!s) continue
    srcRest.set(b.name, wq(s))
    const tc = mainChild(b)
    const sc = mainChild(s)
    let a = new THREE.Quaternion()
    if (tc && sc && sb.get(tc.name)) {
      const td = wp(tc).sub(wp(b)).normalize()
      const sd = wp(sb.get(tc.name)).sub(wp(s)).normalize()
      if (td.lengthSq() > 0 && sd.lengthSq() > 0) a = new THREE.Quaternion().setFromUnitVectors(td, sd)
    } else if (b.parent && align.has(b.parent.name)) a = align.get(b.parent.name).clone()
    align.set(b.name, a)
    tgtVirtual.set(b.name, a.clone().multiply(wq(b)))
  }

  const mixer = new THREE.AnimationMixer(src)
  mixer.clipAction(clip).play()
  const frames = Math.max(2, Math.ceil(clip.duration * fps) + 1)
  const times = new Float32Array(frames)
  const qv = new Map()
  for (const b of order) if (srcRest.has(b.name)) qv.set(b.name, new Float32Array(frames * 4))
  const hp = new Float32Array(frames * 3)
  const sHips = hipsName ? sb.get(hipsName) : undefined
  const tHips = hipsName ? tb.get(hipsName) : undefined
  const sHipRest = sHips ? wp(sHips) : new THREE.Vector3()
  const tHipRest = tHips ? wp(tHips) : new THREE.Vector3()
  const k = sHipRest.y ? tHipRest.y / sHipRest.y : 1
  const tgtWorld = new Map()
  const rootParentQ = tHips && tHips.parent ? wq(tHips.parent) : new THREE.Quaternion()
  for (let f = 0; f < frames; f++) {
    const t = Math.min(clip.duration, f / fps)
    times[f] = t
    mixer.setTime(Math.min(t, clip.duration - 1e-3)) // the mixer loops: at the very end it is back at the first frame
    src.updateMatrixWorld(true)
    tgtWorld.clear()
    for (const b of order) {
      const s = sb.get(b.name)
      const parentW = b.parent && tgtWorld.has(b.parent.name) ? tgtWorld.get(b.parent.name) : b === tHips ? rootParentQ : wq(b.parent)
      let world
      if (s && srcRest.has(b.name)) world = wq(s).multiply(srcRest.get(b.name).clone().invert()).multiply(tgtVirtual.get(b.name))
      else world = parentW.clone().multiply(b.quaternion)
      tgtWorld.set(b.name, world)
      const local = parentW.clone().invert().multiply(world)
      const arr = qv.get(b.name)
      if (arr) local.toArray(arr, f * 4)
    }
    if (sHips && tHips && tHips.parent) {
      const d = wp(sHips).sub(sHipRest).multiplyScalar(k)
      tHips.parent.worldToLocal(tHipRest.clone().add(d)).toArray(hp, f * 3)
    }
  }
  const tracks = []
  for (const [name, arr] of qv) tracks.push(new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, arr))
  if (tHips) tracks.push(new THREE.VectorKeyframeTrack(`${tHips.name}.position`, times, hp))
  mixer.stopAllAction()
  return new THREE.AnimationClip(clip.name, clip.duration, tracks)
}
