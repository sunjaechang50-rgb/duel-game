#!/usr/bin/env python3
"""Poly Haven 재질 묶음(<이름>_4k.blend.zip)에서 색과 요철 그림만 꺼내 작게 줄여 src/texdata.js를 만든다.
쓰는 법: python3 -I tools/bake-textures.py <zip이 있는 폴더> <texdata.js 경로>   (ffmpeg, Pillow, numpy 필요)
색 그림에는 맵의 분위기에 맞춘 밝기와 색조(gain)를 미리 입힌다."""
import base64, io, os, subprocess, sys, tempfile, zipfile
import numpy as np
from PIL import Image
#        재질      묶음 이름             색 크기 요철 크기  gain
KINDS = {
    'earth': ('brown_mud_leaves_01', 512, 512, (1.45, 1.4, 1.3)),
    'grass': ('forrest_ground_01', 512, 384, (1.0, 1.05, 0.9)),
    'tile': ('granite_tile_02', 512, 384, (1.85, 1.9, 1.95)),
    'dust': ('red_sand', 512, 512, (1.62, 1.5, 1.28)),
    'rock': ('rock_face_03', 512, 512, (1.42, 1.12, 0.94)),
    'cliff': ('aerial_rocks_02', 512, 512, (1.35, 1.4, 1.6)),
}
src, out = sys.argv[1:3]
def webp(im, q):
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
rows = []
with tempfile.TemporaryDirectory() as tmp:
    for kind, (name, dc, nc, gain) in KINDS.items():
        with zipfile.ZipFile(os.path.join(src, f'{name}_4k.blend.zip')) as z:
            color = Image.open(io.BytesIO(z.read(f'textures/{name}_diff_4k.jpg'))).convert('RGB').resize((dc, dc), Image.BOX)
            exr = os.path.join(tmp, 'n.exr'); open(exr, 'wb').write(z.read(f'textures/{name}_nor_gl_4k.exr'))
        png = os.path.join(tmp, 'n.png'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', exr, '-vf', f'scale={nc}:{nc}:flags=area,format=rgb24', png], check=True)
        a = np.asarray(color, float) * gain
        color = Image.fromarray(np.where(a > 200, 200 + 55 * (1 - np.exp(-(a - 200) / 55)), a).clip(0, 255).astype('uint8'))     # 밝은 곳이 하얗게 날아가지 않게
        c, n = webp(color, 88 if kind == 'dust' else 62), webp(Image.open(png), 58); rows.append(f"  {kind}: ['{c}', '{n}'],"); print(kind, len(c) // 1024, len(n) // 1024, 'KB')
open(out, 'w').write('// tools/bake-textures.py가 만든 파일. Poly Haven의 재질(CC0)을 줄인 것이다: [색, 요철]\nexport const PHOTOS = {\n' + '\n'.join(rows) + '\n};\n')
