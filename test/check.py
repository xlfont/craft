# 檢查 test/index.ls 的輸出 ( 由它呼叫, 參數是 jobs.json ):
#  - OTS ( 瀏覽器檢查網頁字型用的 ots-sanitize ) 要能通過
#  - 跟原字型 ( 可變字型則是 fontTools instancer 算出的同一位置 ) 逐字比對外框範圍、面積與字寬
#  - GSUB / GPOS 要保留, 可變字型的表要拿掉
# 需要 fonttools 與 opentype-sanitizer ( pip install fonttools opentype-sanitizer )
import sys, json, ots
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.areaPen import AreaPen
from fontTools.varLib.varStore import VarStoreInstancer
from fontTools.varLib.models import normalizeLocation, piecewiseLinearMap

# 可變字型的字寬以 HVAR 為準 ( 瀏覽器 / HarfBuzz 也是 ). fontTools 的 instancer 對複合字形改用 gvar 的 phantom 點,
# 有的字型 ( 例: Jost 的 tbar ) 兩者不同
def hvar_advances(path, loc):
    f = TTFont(path)
    if 'HVAR' not in f: return None
    axes = f['fvar'].axes
    n = normalizeLocation(loc or {}, {a.axisTag: (a.minValue, a.defaultValue, a.maxValue) for a in axes})
    if 'avar' in f: n = {k: piecewiseLinearMap(v, f['avar'].segments.get(k, {})) for k, v in n.items()}
    h = f['HVAR'].table
    vi = VarStoreInstancer(h.VarStore, axes, n)
    m = h.AdvWidthMap.mapping if h.AdvWidthMap else None
    return {g: otRound(f['hmtx'][g][0] + vi[m[g] if m else f.getGlyphID(g)]) for g in f.getGlyphOrder()}
from fontTools.misc.roundTools import otRound

def measure(font, name):
    gs = font.getGlyphSet()
    b = BoundsPen(gs); gs[name].draw(b)
    a = AreaPen(gs); gs[name].draw(a)
    return b.bounds, a.value, font['hmtx'][name][0]

fails = 0
for job in json.load(open(sys.argv[1])):
    out = TTFont(job['out'])
    ref = TTFont(job['src'])
    if job['loc'] and 'fvar' in ref: ref = instancer.instantiateVariableFont(ref, job['loc'])
    elif 'fvar' in ref: ref = instancer.instantiateVariableFont(ref, {})
    errs = []
    hv = hvar_advances(job['src'], job['loc']) if 'fvar' in TTFont(job['src']) else None
    r = ots.sanitize(job['out'], '/dev/null', capture_output=True)
    if r.returncode != 0: errs.append('OTS: ' + (r.stderr or r.stdout).decode().strip()[:300])
    # 由 opentype.js 的 Font 產生的不含版面的表
    for t in ([] if job.get('fromOtf') else ['GSUB', 'GPOS', 'GDEF', 'kern']):
        if t in ref and t not in out: errs.append('missing ' + t)
    for t in ['fvar', 'gvar', 'HVAR', 'STAT', 'fpgm', 'prep']:
        if t in out: errs.append('still has ' + t)
    # 依字形編號比對 ( 名稱可能不同: CFF 轉成 TrueType 且字形太多時沒有名稱 )
    names = ref.getGlyphOrder()
    onames = out.getGlyphOrder()
    if len(onames) != len(names): errs.append('glyph count differs')
    oname = dict(zip(names, onames))
    want = None
    if job['codes']:
        cm = ref.getBestCmap(); want = set(cm[c] for c in job['codes'] if c in cm)
        ocm = out.getBestCmap()
        if set(ocm.keys()) - set(job['codes']): errs.append('cmap has extra codes')
    bad = []
    for n in names:
        if n == '.notdef' or (want is not None and n not in want): continue
        (b1, a1, w1), (b2, a2, w2) = measure(ref, n), measure(out, oname[n])
        if hv: w1 = hv[n]
        if w1 != w2: bad.append('%s advance %s != %s' % (n, w2, w1)); continue
        if (b1 is None) != (b2 is None): bad.append('%s empty mismatch' % n); continue
        if b1 and max(abs(x - y) for x, y in zip(b1, b2)) > 2: bad.append('%s bounds %s != %s' % (n, b2, b1)); continue
        # 座標取整: 容許周長等級的面積差
        tol = max(abs(a1) * 0.01, ((b1[2] - b1[0]) + (b1[3] - b1[1])) * 1.5) if b1 else 0
        if abs(a1) > 100 and abs(a1 - a2) > tol: bad.append('%s area %d != %d' % (n, a2, a1))
    if bad: errs.append('%d glyphs differ: %s' % (len(bad), '; '.join(bad[:5])))
    print('%s: %s' % (job['name'], 'ok (%d glyphs compared)' % (len(want) if want is not None else len(names) - 1) if not errs else 'FAIL\n  ' + '\n  '.join(errs)))
    fails += bool(errs)
sys.exit(1 if fails else 0)
