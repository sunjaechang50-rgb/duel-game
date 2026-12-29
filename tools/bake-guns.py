# Quaternius "Ultimate Gun Pack" (CC0)의 OBJ를 게임용으로 줄여 src/gunmesh.js를 만든다.
# 사용: python3 -I tools/bake-guns.py <OBJ 폴더>
# 총 하나는 여러 조각(이어진 면끼리 묶음)이고, 움직이는 조각(탄창, 노리쇠, 탄창통)만 따로 뺀다.
import base64, collections, json, os, struct, sys
root = sys.argv[1]
GUNS = {
    'ar': ('AssaultRifle2_1', {'mag': [10]}, []),
    'dmr': ('AssaultRifle2_2', {'mag': [9]}, [4, 35]),
    'smg': ('SubmachineGun_2', {'mag': [13]}, []),
    'lmg': ('AssaultRifle_5', {}, [6]),
    'sniper': ('SniperRifle_2', {'mag': [9], 'bolt': [4]}, []),
    'shotgun': ('Shotgun_3', {'bolt': [8]}, []),
    'pistol': ('Pistol_1', {'bolt': [0, 2, *range(5, 15), 17, 18]}, []),
    'revolver': ('Revolver_2', {'drum': [7]}, []),
    'scope': ('Accessories/Scope_1', {}, []),
    'bipod': ('Accessories/Bipod', {}, []),
}
Q, KD = 4000, {}
def load(f):
    V, F, m = [], [], None
    for l in open(os.path.join(root, f + '.mtl')):
        p = l.split()
        if p[:1] == ['newmtl']: m = p[1]
        elif p[:1] == ['Kd']: KD[m] = [round(float(q), 4) for q in p[1:4]]
    for l in open(os.path.join(root, f + '.obj')):
        p = l.split()
        if not p: continue
        if p[0] == 'v': V.append(tuple(map(float, p[1:4])))
        elif p[0] == 'usemtl': m = p[1]
        elif p[0] == 'f':
            i = [int(q.split('/')[0]) - 1 for q in p[1:]]
            F += [(i[0], i[k], i[k + 1], m) for k in range(1, len(i) - 1)]
    key = {}; mp = [key.setdefault(tuple(round(q, 4) for q in v), len(key)) for v in V]
    P = list(key); F = [(mp[a], mp[b], mp[c], m) for a, b, c, m in F]; par = list(range(len(P)))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for a, b, c, _ in F: par[find(a)] = find(b); par[find(c)] = find(b)
    C = collections.defaultdict(list)
    for q in F: C[find(q[0])].append(q)
    return P, sorted(C.values(), key=lambda x: (min(P[i][0] for q in x for i in q[:3]), len(x)))
def pack(P, faces):
    ids, pal, vb, ib = {}, [], b'', b''
    faces = sorted(faces, key=lambda q: q[3]); runs = []
    for a, b, c, m in faces:
        for i in (a, b, c):
            if i not in ids: ids[i] = len(ids); vb += struct.pack('<3h', *(round(v * Q) for v in P[i]))
            ib += struct.pack('<H', ids[i])
        if not runs or runs[-1][0] != m: runs.append([m, 0])
        runs[-1][1] += 1
    return {'n': len(ids), 'm': runs, 'd': base64.b64encode(vb + ib).decode()}
out = {}
for gid, (f, parts, drop) in GUNS.items():
    P, C = load(f); used = set(drop) | {i for v in parts.values() for i in v}
    out[gid] = {k: pack(P, [q for i in v for q in C[i]]) for k, v in parts.items()}
    out[gid]['body'] = pack(P, [q for i, c in enumerate(C) if i not in used for q in c])
    xs = [[min(p[k] for p in P), max(p[k] for p in P)] for k in range(3)]; print(gid, sum(len(c) for c in C), [[round(a, 2) for a in x] for x in xs])
js = '// tools/bake-guns.py가 만든 파일. 총 모양: Quaternius, Ultimate Gun Pack (2019), CC0 1.0\n'
js += f'export const Q = {Q};\nexport const COLORS = {json.dumps(KD)};\nexport const MESH = {json.dumps(out, separators=(",", ":"))};\n'
open(os.path.join(os.path.dirname(__file__), '../src/gunmesh.js'), 'w').write(js); print(len(js))
