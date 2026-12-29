# 녹음 파일을 짧게 다듬어 src/sounddata.js를 만든다(ffmpeg 필요).
# 사용: python3 -I tools/bake-sounds.py rifle=<파일> pistol=<파일> wrap=<파일> rip=<파일>
import base64, json, os, subprocess, sys
CUT = {'rifle': (0, 1.4), 'pistol': (0, 0.75), 'wrap': (0, 0.4), 'rip': (0.56, 0.26)}
out = {}
for a in sys.argv[1:]:
    k, f = a.split('=', 1); at, n = CUT[k]
    d = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(at), '-t', str(n), '-i', f, '-map_metadata', '-1', '-ac', '1', '-ar', '44100', '-b:a', '128k', '-f', 'mp3', '-'], stdout=subprocess.PIPE, check=True).stdout
    out[k] = base64.b64encode(d).decode(); print(k, len(d))
open(os.path.join(os.path.dirname(__file__), '../src/sounddata.js'), 'w').write('// tools/bake-sounds.py가 만든 파일. 출처와 라이선스는 README의 "가져온 자료"에 있다.\nexport const CLIPS = ' + json.dumps(out, separators=(',', ':')) + ';\n')
