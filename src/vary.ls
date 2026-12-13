# ---- 可變字型: 取某個軸位置的靜態字形 ( TrueType 外框 + gvar ) ----
# 改造後的字形結構跟原本不同 ( 例: 一筆變成一堆圓點 ), 不可能保留變化, 所以先算出指定位置的字形再套效果, 輸出靜態字型.
# CFF2 外框的可變字型不支援.

# fvar: 軸 [{tag, min, def, max, name ( name 表的 id )}] 與具名的位置 ( instances )
parse-fvar = (u8) ->
  r = new Reader u8
  r.skip 4
  ofs = r.u16!
  r.skip 2
  n = r.u16!
  size = r.u16!
  ni = r.u16!
  isize = r.u16!
  axes = for i from 0 til n
    r.seek ofs + i * size
    {tag: r.tag!, min: r.fixed!, def: r.fixed!, max: r.fixed!, flags: r.u16!, name: r.u16!}
  instances = for i from 0 til ni
    r.seek ofs + n * size + i * isize
    name = r.u16!
    r.skip 2
    {name, coords: {[a.tag, r.fixed!] for a in axes}}
  {axes, instances}

# avar: 各軸的分段對照 ( 正規化後的值再對應一次 )
parse-avar = (u8, n) ->
  r = new Reader u8
  # 版本 ( 2 + 2 ), 保留 ( 2 ), 軸數 ( 2 )
  r.skip 8
  for i from 0 til n
    m = for k from 0 til r.u16! => [r.f2dot14!, r.f2dot14!]
    m

# 使用者的軸值 ( {wght: 700} ) -> 正規化的座標 ( -1 ~ 1, 預設 0 ), 沒給的軸用預設值
normalize = (axes, avar, loc = {}) ->
  axes.map (a, i) ->
    v = if loc[a.tag]? => Math.min(a.max, Math.max(a.min, +loc[a.tag])) else a.def
    n = if v < a.def => (if a.def == a.min => 0 else -(a.def - v) / (a.def - a.min))
    else if v > a.def => (if a.max == a.def => 0 else (v - a.def) / (a.max - a.def))
    else 0
    if avar and (m = avar[i]) and m.length
      for k from 1 til m.length when n <= m[k].0
        [a0, b0] = m[k - 1]
        [a1, b1] = m[k]
        n = if a1 == a0 => b1 else b0 + (n - a0) * (b1 - b0) / (a1 - a0)
        break
    n

# gvar 的表頭與共用的峰值
parse-gvar = (u8) ->
  r = new Reader u8
  r.skip 4
  na = r.u16!
  ns = r.u16!
  soff = r.u32!
  ng = r.u16!
  flags = r.u16!
  doff = r.u32!
  offs = [(if flags .&. 1 => r.u32! else r.u16! * 2) for i from 0 to ng]
  r.seek soff
  shared = [[r.f2dot14! for k from 0 til na] for i from 0 til ns]
  {u8, na, shared, doff, offs}

# 壓縮的點編號: 回傳點編號陣列, 或 null ( 全部的點 )
read-points = (r) ->
  n = r.u8_!
  if n == 0 => return null
  if n .&. 0x80 => n = ((n .&. 0x7F) .<<. 8) .|. r.u8_!
  pts = []
  v = 0
  while pts.length < n
    c = r.u8_!
    k = (c .&. 0x7F) + 1
    for i from 0 til k
      v += if c .&. 0x80 => r.u16! else r.u8_!
      pts.push v
  pts

# 壓縮的變化量 ( n 個 )
read-deltas = (r, n) ->
  ret = []
  while ret.length < n
    c = r.u8_!
    k = (c .&. 0x3F) + 1
    for i from 0 til k
      ret.push if c .&. 0x80 => 0 else if c .&. 0x40 => r.i16! else r.i8!
  ret

# 一組峰值 ( 與中間區間 ) 在座標 coords 的權重
scalar = (coords, peak, start, end) ->
  s = 1
  for p, i in peak
    c = coords[i]
    if p == 0 => continue
    if c == 0 => return 0
    if start
      [a, b] = [start[i], end[i]]
      if a > p or p > b or (a < 0 and b > 0 and p != 0) => continue
      if c < a or c > b => return 0
      s *= if c == p => 1 else if c < p => (c - a) / (p - a) else (b - c) / (b - p)
    else
      if c < Math.min(0, p) or c > Math.max(0, p) => return 0
      s *= c / p
  s

# 沒有列出的點的變化量 ( IUP ): 依同一輪廓前後兩個有變化量的點內插, 各座標軸分開算
iup = (pts, dx, dy, has, ends) ->
  s = 0
  for e in ends
    idx = [i for i from s to e when has[i]]
    if idx.length and idx.length < e - s + 1
      for [d, k] in [[dx, 0], [dy, 1]]
        for j, m in idx
          j2 = idx[(m + 1) % idx.length]
          # j 與 j2 之間 ( 繞一圈 ) 沒列出的點
          i = j
          loop
            i = if i == e => s else i + 1
            if i == j2 => break
            [p1, p2, v] = [pts[j][k], pts[j2][k], pts[i][k]]
            [d1, d2] = [d[j], d[j2]]
            d[i] = if p1 == p2 => (if d1 == d2 => d1 else 0)
            else if v <= Math.min(p1, p2) => (if p1 < p2 => d1 else d2)
            else if v >= Math.max(p1, p2) => (if p1 > p2 => d1 else d2)
            else d1 + (v - p1) * (d2 - d1) / (p2 - p1)
    s = e + 1

# 字形 gid 在 coords 的變化量: pts 是原本的點 ( 含最後 4 個 phantom 點 ), ends: 簡單字形各輪廓最後一點的編號 ( IUP 用; 複合字形給 null )
# 回傳 [dx, dy]
glyph-deltas = (gv, gid, coords, pts, ends) ->
  n = pts.length
  dx = new Float64Array n
  dy = new Float64Array n
  [a, b] = [gv.offs[gid], gv.offs[gid + 1]]
  if b <= a => return [dx, dy]
  r = new Reader gv.u8, gv.doff + a
  base = r.pos
  cnt = r.u16!
  dpos = base + r.u16!
  heads = for i from 0 til (cnt .&. 0x0FFF)
    size = r.u16!
    idx = r.u16!
    peak = if idx .&. 0x8000 => [r.f2dot14! for k from 0 til gv.na] else gv.shared[idx .&. 0x0FFF]
    [start, end] = if idx .&. 0x4000 => [[r.f2dot14! for k from 0 til gv.na], [r.f2dot14! for k from 0 til gv.na]] else [null, null]
    {size, priv: !!(idx .&. 0x2000), peak, start, end}
  d = new Reader gv.u8, dpos
  shared-pts = if cnt .&. 0x8000 => read-points(d) else null
  for h in heads
    next = d.pos + h.size
    s = scalar coords, h.peak, h.start, h.end
    if s != 0
      ps = if h.priv => read-points(d) else shared-pts
      m = if ps => ps.length else n
      xs = read-deltas d, m
      ys = read-deltas d, m
      if !ps
        for i from 0 til n => dx[i] += xs[i] * s; dy[i] += ys[i] * s
      else
        # 只列出部分的點: 先算這一組的變化量, 簡單字形以 IUP 補上其它點
        tx = new Float64Array n
        ty = new Float64Array n
        has = new Uint8Array n
        for p, i in ps when p < n => tx[p] = xs[i]; ty[p] = ys[i]; has[p] = 1
        if ends => iup pts, tx, ty, has, ends
        for i from 0 til n => dx[i] += tx[i] * s; dy[i] += ty[i] * s
    d.seek next
  [dx, dy]

# ItemVariationStore ( HVAR / MVAR / GDEF 共用的變化量資料 ): 回傳 (outer, inner, coords) -> 變化量
parse-var-store = (u8, ofs) ->
  r = new Reader u8, ofs
  r.skip 2
  roff = r.u32!
  n = r.u16!
  doffs = [r.u32! for i from 0 til n]
  r.seek ofs + roff
  na = r.u16!
  nr = r.u16!
  regions = [[[r.f2dot14!, r.f2dot14!, r.f2dot14!] for k from 0 til na] for i from 0 til nr]
  data = doffs.map (o) ->
    d = new Reader u8, ofs + o
    cnt = d.u16!
    wc = d.u16!
    long = !!(wc .&. 0x8000)
    wc = wc .&. 0x7FFF
    ri = [d.u16! for i from 0 til d.u16!]
    rows = for i from 0 til cnt
      for k from 0 til ri.length
        if k < wc => (if long => d.i32! else d.i16!) else (if long => d.i16! else d.i8!)
    {ri, rows}
  # 區域在座標的權重 ( 同 gvar 的中間區間 )
  weight = (reg, coords) ->
    s = 1
    for [a, p, b], i in reg
      c = coords[i] or 0
      if p == 0 or a > p or p > b or (a < 0 and b > 0) => continue
      if c < a or c > b => return 0
      s *= if c == p => 1 else if c < p => (c - a) / (p - a) else (b - c) / (b - p)
    s
  (outer, inner, coords) ->
    d = data[outer]
    if !d or !(row = d.rows[inner]) => return 0
    v = 0
    for ri, k in d.ri => if row[k] => v += row[k] * weight(regions[ri], coords)
    v

# DeltaSetIndexMap: gid -> [outer, inner]. 沒有對照表時 outer 0, inner gid
parse-index-map = (u8, ofs) ->
  r = new Reader u8, ofs
  fmt = r.u8_!
  ef = r.u8_!
  n = if fmt == 0 => r.u16! else r.u32!
  size = ((ef .&. 0x30) .>>. 4) + 1
  bits = (ef .&. 0x0F) + 1
  map = for i from 0 til n
    v = 0
    for k from 0 til size => v = v * 256 + r.u8_!
    [Math.floor(v / Math.pow(2, bits)), v % Math.pow(2, bits)]
  (gid) -> if !map.length => [0, gid] else map[Math.min(gid, map.length - 1)]

# HVAR: 字寬的變化量 ( gid, coords ) -> 變化量
parse-hvar = (u8) ->
  r = new Reader u8
  r.skip 4
  so = r.u32!
  mo = r.u32!
  store = parse-var-store u8, so
  idx = if mo => parse-index-map(u8, mo) else (gid) -> [0, gid]
  (gid, coords) -> [o, i] = idx gid; store o, i, coords
