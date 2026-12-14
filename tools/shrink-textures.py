"""Halves the size of the textures packed inside .glb files (WebP or PNG), keeping their transparency, and
repacks each file. The crowd stands five to seven metres off, where a 512-pixel texture shows all there is.
Run: python3 tools/shrink-textures.py 512 public/models/crowd/*.glb"""
import io
import json
import struct
import sys

from PIL import Image


def pad(data, fill=b'\0'):
    return data + fill * ((4 - len(data) % 4) % 4)


def shrink(path, size):
    raw = open(path, 'rb').read()
    if raw[:4] != b'glTF':
        raise SystemExit(f'{path}: not a .glb')
    json_len = struct.unpack('<I', raw[12:16])[0]
    doc = json.loads(raw[20:20 + json_len])
    bin_start = 28 + json_len
    views = doc['bufferViews']
    blobs = [raw[bin_start + v.get('byteOffset', 0):bin_start + v.get('byteOffset', 0) + v['byteLength']] for v in views]
    for image in doc.get('images', []):
        i = image['bufferView']
        picture = Image.open(io.BytesIO(blobs[i]))
        if max(picture.size) <= size:
            continue
        picture = picture.convert('RGBA' if 'A' in picture.getbands() else 'RGB').resize((size, size), Image.LANCZOS)
        out = io.BytesIO()
        if image.get('mimeType') == 'image/webp':
            picture.save(out, 'WEBP', quality=82, method=6)
        else:
            picture.save(out, 'PNG', optimize=True)
        blobs[i] = out.getvalue()
    # lay the views out again, each on a four-byte boundary
    body = b''
    for v, blob in zip(views, blobs):
        body = pad(body)
        v['byteOffset'] = len(body)
        v['byteLength'] = len(blob)
        body += blob
    body = pad(body)
    doc['buffers'] = [{'byteLength': len(body)}]
    text = pad(json.dumps(doc, separators=(',', ':')).encode(), b' ')
    total = 12 + 8 + len(text) + 8 + len(body)
    glb = b'glTF' + struct.pack('<II', 2, total) + struct.pack('<I', len(text)) + b'JSON' + text + struct.pack('<I', len(body)) + b'BIN\0' + body
    open(path, 'wb').write(glb)
    print(f'{path}: {len(raw) // 1024} KB -> {len(glb) // 1024} KB')


if __name__ == '__main__':
    size = int(sys.argv[1])
    for p in sys.argv[2:]:
        shrink(p, size)
