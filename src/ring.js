// The ground the bout is fought on: a ring drawn in the sand, a crowd standing round it,
// drummers, a mud wall, trees and a low sun. Everything here is made in code.

import * as THREE from 'three'

const RING = 3.2

function sandTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const g = c.getContext('2d')
  g.fillStyle = '#c9a272'
  g.fillRect(0, 0, 1024, 1024)
  const img = g.getImageData(0, 0, 1024, 1024)
  const d = img.data
  let s = 12345
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * 34
    d[i] += n
    d[i + 1] += n * 0.9
    d[i + 2] += n * 0.7
  }
  g.putImageData(img, 0, 0)
  // scuffs and footprints
  for (let i = 0; i < 900; i++) {
    const x = r() * 1024
    const y = r() * 1024
    g.fillStyle = r() < 0.5 ? 'rgba(120,84,50,0.10)' : 'rgba(235,205,160,0.12)'
    g.beginPath()
    g.ellipse(x, y, 4 + r() * 14, 2 + r() * 6, r() * Math.PI, 0, Math.PI * 2)
    g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(6, 6)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { sun: { value: new THREE.Vector3(-0.55, 0.12, -0.83).normalize() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir; uniform vec3 sun;
      void main(){
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 low = vec3(0.98, 0.62, 0.34);
        vec3 mid = vec3(0.86, 0.55, 0.42);
        vec3 high = vec3(0.30, 0.38, 0.62);
        vec3 col = mix(low, mid, smoothstep(0.0, 0.18, h));
        col = mix(col, high, smoothstep(0.15, 0.7, h));
        float s = max(dot(normalize(vDir), sun), 0.0);
        col += vec3(1.0, 0.7, 0.4) * pow(s, 40.0) * 0.8 + vec3(1.0, 0.85, 0.6) * pow(s, 900.0) * 3.0;
        col = mix(col, vec3(0.95, 0.68, 0.45), smoothstep(0.02, -0.2, h));
        gl_FragColor = vec4(col, 1.0);
      }`,
  })
}

// A standing person in the crowd: a robe narrowing to the shoulders. The head is drawn apart, in skin colour.
function personGeometry() {
  const body = new THREE.CylinderGeometry(0.15, 0.25, 1.1, 12)
  body.translate(0, 0.6, 0)
  return body
}

export function buildRing(scene) {
  scene.background = new THREE.Color('#e6a070')
  scene.fog = new THREE.Fog('#e2a477', 14, 42)

  const sky = new THREE.Mesh(new THREE.SphereGeometry(80, 32, 16), skyMaterial())
  scene.add(sky)

  scene.add(new THREE.HemisphereLight('#ffd9b0', '#8a5c38', 1.1))
  const sun = new THREE.DirectionalLight('#ffc78e', 2.6)
  sun.position.set(-9, 5.5, -11)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  const sc = sun.shadow.camera
  sc.left = sc.bottom = -9
  sc.right = sc.top = 9
  sc.near = 1
  sc.far = 40
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.02
  scene.add(sun)
  const fill = new THREE.DirectionalLight('#f3d6bc', 0.75) // the glow off the sand and the sky behind the player
  fill.position.set(6, 4, 8)
  scene.add(fill)

  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 1 }))
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  // the ring: a ridge of darker sand where it has been scraped
  const ringLine = new THREE.Mesh(new THREE.RingGeometry(RING, RING + 0.12, 96), new THREE.MeshStandardMaterial({ color: '#8f6a44', roughness: 1 }))
  ringLine.rotation.x = -Math.PI / 2
  ringLine.position.y = 0.004
  ringLine.receiveShadow = true
  scene.add(ringLine)

  // crowd: three rows standing round the ring, leaving a gap behind the player for the camera
  const geo = personGeometry()
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 })
  const spots = []
  let s = 99
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const cloth = ['#f1ece0', '#2b4c8f', '#c98a2b', '#3f6e4a', '#7a2f2a', '#ded3b8', '#1e2a4f', '#b8b0a0', '#8c5a2b']
  for (let row = 0; row < 3; row++) {
    const rad = RING + 1.3 + row * 0.75
    const n = Math.floor(rad * 6.5)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + row * 0.2 + r() * 0.05
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.42) continue // behind the player
      spots.push({ a, rad: rad + (r() - 0.5) * 0.25, h: 0.88 + r() * 0.22 + row * 0.06, ph: r() * 10, sp: 3 + r() * 3, color: cloth[Math.floor(r() * cloth.length)] })
    }
  }
  const crowd = new THREE.InstancedMesh(geo, mat, spots.length)
  crowd.castShadow = true
  crowd.receiveShadow = true
  const c = new THREE.Color()
  spots.forEach((p, i) => crowd.setColorAt(i, c.set(p.color)))
  scene.add(crowd)
  // their faces and arms are skin; heads drawn again on top so the clothes do not colour them
  const headGeo = new THREE.SphereGeometry(0.118, 12, 10)
  const heads = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ color: '#4b3020', roughness: 0.7 }), spots.length)
  heads.castShadow = true
  scene.add(heads)

  // drummers on the far side, behind the opponent
  const drummers = []
  const drumMat = new THREE.MeshStandardMaterial({ color: '#7b4a26', roughness: 0.7 })
  const skinTop = new THREE.MeshStandardMaterial({ color: '#d9c39a', roughness: 0.8 })
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group()
    const a = -Math.PI / 2 + (i - 1) * 0.32
    g.position.set(Math.cos(a) * (RING + 0.75), 0, Math.sin(a) * (RING + 0.75))
    g.lookAt(0, 0, 0)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.95, 12), new THREE.MeshStandardMaterial({ color: ['#efe9dc', '#24407a', '#b07a2a'][i], roughness: 0.9 }))
    body.position.y = 0.55
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshStandardMaterial({ color: '#4b3020', roughness: 0.7 }))
    head.position.y = 1.18
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.09, 14), new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.9 }))
    cap.position.y = 1.27
    const drum = new THREE.Mesh(i === 1 ? new THREE.CylinderGeometry(0.16, 0.16, 0.5, 18) : new THREE.CylinderGeometry(0.13, 0.09, 0.45, 18), drumMat)
    drum.position.set(0, 0.85, 0.24)
    drum.rotation.x = i === 1 ? Math.PI / 2 : 0.3
    const top = new THREE.Mesh(new THREE.CircleGeometry(i === 1 ? 0.16 : 0.13, 18), skinTop)
    top.position.set(0, i === 1 ? 0.85 : 1.08, i === 1 ? 0.5 : 0.31)
    top.rotation.x = i === 1 ? 0 : -Math.PI / 2 + 0.3
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 6), drumMat)
    stick.position.set(0.12, 1.0, 0.3)
    for (const m of [body, head, cap, drum, stick]) m.castShadow = true
    g.add(body, head, cap, drum, top, stick)
    scene.add(g)
    drummers.push({ g, stick, i })
  }

  // a mud wall and trees beyond the crowd
  const wallMat = new THREE.MeshStandardMaterial({ color: '#a86b43', roughness: 1 })
  for (let i = 0; i < 14; i++) {
    const a = -Math.PI * 0.95 + i * 0.13
    const w = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.9 + (i % 3) * 0.15, 0.4), wallMat)
    w.position.set(Math.cos(a) * 13, 0.95, Math.sin(a) * 13)
    w.lookAt(0, 0.95, 0)
    w.castShadow = w.receiveShadow = true
    scene.add(w)
  }
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 1 })
  const leafMat = new THREE.MeshStandardMaterial({ color: '#56683a', roughness: 1 })
  const trees = [[-9, -16], [7, -18], [15, -9], [-17, -6], [-4, -22], [18, 3], [-19, 6]]
  for (const [x, z] of trees) {
    const t = new THREE.Group()
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 3.2, 8), trunkMat)
    trunk.position.y = 1.6
    t.add(trunk)
    for (let k = 0; k < 3; k++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), leafMat)
      leaf.scale.set(1.4, 0.32, 1.2)
      leaf.position.set((k - 1) * 1.1, 3.2 + (k % 2) * 0.35, (k % 2) * 0.6)
      t.add(leaf)
    }
    t.position.set(x, 0, z)
    t.traverse((m) => m.isMesh && (m.castShadow = true))
    scene.add(t)
  }

  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const pos = new THREE.Vector3()
  const scl = new THREE.Vector3()
  let roar = 0

  function update(t, dt, beat) {
    roar = Math.max(0, roar - dt * 0.6)
    if (crowd.visible) spots.forEach((p, i) => {
      const jump = Math.max(0, Math.sin(t * p.sp + p.ph)) * (0.025 + roar * 0.12)
      pos.set(Math.cos(p.a) * p.rad, jump, Math.sin(p.a) * p.rad)
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -p.a - Math.PI / 2 + Math.sin(t * 0.7 + p.ph) * 0.15)
      scl.set(1, p.h, 1)
      m4.compose(pos, q, scl)
      crowd.setMatrixAt(i, m4)
      pos.y += 1.3 * p.h
      scl.set(1, 1, 1)
      m4.compose(pos, q, scl)
      heads.setMatrixAt(i, m4)
    })
    crowd.instanceMatrix.needsUpdate = true
    heads.instanceMatrix.needsUpdate = true
    for (const d of drummers) d.stick.rotation.x = -0.4 + Math.max(0, Math.sin(beat * Math.PI * 2 + d.i)) * 0.9
  }

  return { update, cheer: (n = 1) => (roar = Math.min(1, roar + n)), RING, cones: [crowd, heads, ...drummers.map((d) => d.g)] }
}
