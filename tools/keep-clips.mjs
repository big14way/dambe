// Keeps only the named clips in an animation-only .glb and drops the data no clip uses any more, so the game
// downloads only the moves it plays. Each kept accessor gets a tightly packed buffer view of its own.
// Run: node tools/keep-clips.mjs public/models/anim/hurt-1.glb knockedDown gettingUp
import fs from 'node:fs'

const [file, ...keep] = process.argv.slice(2)
if (!file || !keep.length) throw new Error('usage: node tools/keep-clips.mjs <file.glb> <clip> [clip...]')
const src = fs.readFileSync(file)
if (src.toString('ascii', 0, 4) !== 'glTF') throw new Error('not a .glb')
const jsonLen = src.readUInt32LE(12)
const json = JSON.parse(src.subarray(20, 20 + jsonLen).toString())
const binLen = src.readUInt32LE(20 + jsonLen)
const bin = src.subarray(28 + jsonLen, 28 + jsonLen + binLen)
if ((json.meshes ?? []).length || (json.images ?? []).length) throw new Error('only for files that hold moves and bones')

const before = (json.animations ?? []).map((a) => a.name)
const missing = keep.filter((k) => !before.includes(k))
if (missing.length) throw new Error(`no clip named ${missing.join(', ')} in ${file}`)
json.animations = json.animations.filter((a) => keep.includes(a.name))

// the accessors still in use, in the order first met
const used = []
const want = (i) => i !== undefined && !used.includes(i) && used.push(i)
for (const a of json.animations) for (const s of a.samplers) want(s.input), want(s.output)
for (const s of json.skins ?? []) want(s.inverseBindMatrices)

const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }
const PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }
const chunks = []
let at = 0
const views = []
const accessors = used.map((i, n) => {
  const a = json.accessors[i]
  if (a.sparse) throw new Error('sparse accessors are not handled')
  const view = json.bufferViews[a.bufferView]
  const element = SIZE[a.componentType] * PARTS[a.type]
  const stride = view.byteStride && view.byteStride > element ? view.byteStride : element
  const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0)
  const out = Buffer.alloc(element * a.count)
  for (let k = 0; k < a.count; k++) bin.copy(out, k * element, start + k * stride, start + k * stride + element)
  const pad = (4 - (at % 4)) % 4
  if (pad) chunks.push(Buffer.alloc(pad)), (at += pad)
  views.push({ buffer: 0, byteOffset: at, byteLength: out.length })
  chunks.push(out)
  at += out.length
  return { ...a, bufferView: n, byteOffset: undefined }
})
const remap = new Map(used.map((i, n) => [i, n]))
for (const a of json.animations) for (const s of a.samplers) (s.input = remap.get(s.input)), (s.output = remap.get(s.output))
for (const s of json.skins ?? []) if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = remap.get(s.inverseBindMatrices)
json.accessors = accessors
json.bufferViews = views
const body = Buffer.concat(chunks)
const binOut = Buffer.concat([body, Buffer.alloc((4 - (body.length % 4)) % 4)])
json.buffers = [{ byteLength: binOut.length }]

let text = Buffer.from(JSON.stringify(json))
text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)])
const head = Buffer.alloc(12)
head.write('glTF', 0, 'ascii')
head.writeUInt32LE(2, 4)
head.writeUInt32LE(12 + 8 + text.length + 8 + binOut.length, 8)
const chunk = (len, type) => {
  const c = Buffer.alloc(8)
  c.writeUInt32LE(len, 0)
  c.write(type, 4, 'ascii')
  return c
}
const out = Buffer.concat([head, chunk(text.length, 'JSON'), text, chunk(binOut.length, 'BIN\0'), binOut])
fs.writeFileSync(file, out)
console.log(`${file}: kept ${keep.join(', ')} of ${before.length} clips; ${Math.round(src.length / 1024)} KB -> ${Math.round(out.length / 1024)} KB`)
