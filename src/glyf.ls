# ---- glyf: TrueType 字形的讀取與編碼 ----
# 外框以 commands 表示 ( opentype.js 的 path commands: {type: M / L / Q / C / Z, x, y, x1, y1, x2, y2} ), 字型單位, y 向上.

# 讀 loca: 每個字形在 glyf 裡的起訖 ( 回傳 Uint32Array, 長度 numGlyphs + 1 )
parse-loca = (loca, n, long) ->
  r = new Reader loca
  ret = new Uint32Array n + 1
  for i from 0 to n => ret[i] = if long => r.u32! else r.u16! * 2
  ret

# 讀一個字形. 簡單字形: {contours: [[[x, y, on], ...], ...]}; 複合字形: {comps: [{gid, dx, dy, m, xy, flags}]}; 空的: null
parse-glyph = (u8) ->
  if !u8 or u8.length < 10 => return null
  r = new Reader u8
  nc = r.i16!
  r.skip 8
  if nc >= 0
    ends = [r.u16! for i from 0 til nc]
    np = if nc => ends[nc - 1] + 1 else 0
    r.skip r.u16!
    flags = []
    while flags.length < np
      f = r.u8_!
      flags.push f
      if f .&. 8 => for k from 0 til r.u8_! => flags.push f
    xs = []
    v = 0
    for f in flags
      if f .&. 2
        d = r.u8_!
        v += if f .&. 16 => d else -d
      else if !(f .&. 16) => v += r.i16!
      xs.push v
    ys = []
    v = 0
    for f in flags
      if f .&. 4
        d = r.u8_!
        v += if f .&. 32 => d else -d
      else if !(f .&. 32) => v += r.i16!
      ys.push v
    contours = []
    s = 0
    for e in ends
      contours.push [[xs[i], ys[i], flags[i] .&. 1] for i from s to e]
      s = e + 1
    return {contours}
  comps = []
  loop
    flags = r.u16!
    gid = r.u16!
    # 位移 ( 或對齊點 ) 是 16 位元還是 8 位元, 有號 ( 位移 ) 還是無號 ( 點編號 )
    [a1, a2] = switch
    | flags .&. 1 and flags .&. 2 => [r.i16!, r.i16!]
    | flags .&. 1 => [r.u16!, r.u16!]
    | flags .&. 2 => [r.i8!, r.i8!]
    | otherwise => [r.u8_!, r.u8_!]
    m = [1 0 0 1]
    if flags .&. 8 => s = r.f2dot14!; m = [s, 0, 0, s]
    else if flags .&. 0x40 => m = [r.f2dot14!, 0, 0, r.f2dot14!]
    else if flags .&. 0x80 => m = [r.f2dot14!, r.f2dot14!, r.f2dot14!, r.f2dot14!]
    # ARGS_ARE_XY_VALUES: 位移; 否則是對齊點的編號 ( 少見, 當作不位移 )
    xy = !!(flags .&. 2)
    comps.push {gid, dx: (if xy => a1 else 0), dy: (if xy => a2 else 0), m, xy, flags}
    if !(flags .&. 0x20) => break
  {comps}

# 點的數目 ( 可變字型的變化量以點為單位: 簡單字形是所有點, 複合字形是每個元件一點 )
glyph-points = (g) ->
  if !g => 0
  else if g.contours => g.contours.reduce ((a, c) -> a + c.length), 0
  else g.comps.length

# TrueType 輪廓 ( 二次曲線, 連續兩個控制點之間隱含一個在線上的點 ) -> commands
contours-to-cmds = (contours) ->
  out = []
  for c in contours when c.length
    n = c.length
    # 起點: 第一個在線上的點; 都不在線上時用前兩點的中點
    s = [0 til n].find -> c[it].2
    # 依序要走的點 ( 最後回到起點 ). 都不在線上時起點是合成的, 所有點都要走一次
    if s? => start = c[s]; seq = [c[(s + k) % n] for k from 1 to n]
    else start = [(c[n - 1].0 + c.0.0) / 2, (c[n - 1].1 + c.0.1) / 2, 1]; seq = c ++ [start]
    out.push {type: \M, x: start.0, y: start.1}
    ctrl = null
    for p in seq
      if p.2
        if ctrl => out.push {type: \Q, x1: ctrl.0, y1: ctrl.1, x: p.0, y: p.1}; ctrl = null
        else out.push {type: \L, x: p.0, y: p.1}
      else
        if ctrl => out.push {type: \Q, x1: ctrl.0, y1: ctrl.1, x: (ctrl.0 + p.0) / 2, y: (ctrl.1 + p.1) / 2}
        ctrl = p
    if ctrl => out.push {type: \Q, x1: ctrl.0, y1: ctrl.1, x: start.0, y: start.1}
    out.push {type: \Z}
  out

# 三次曲線 -> 二次曲線 ( TrueType 只有二次 ). 等分成 n 段, 每段以一條二次曲線近似 ( 控制點取兩個三次控制點的外插 ),
# 單段的誤差上限是 |p3 - 3 p2 + 3 p1 - p0| * √3 / 36, 分 n 段時是 1 / n³ 倍; 取最小的 n 讓誤差不超過 tol
cubic-to-quads = (x0, y0, c, tol) ->
  ex = c.x - 3 * c.x2 + 3 * c.x1 - x0
  ey = c.y - 3 * c.y2 + 3 * c.y1 - y0
  err = Math.hypot(ex, ey) * Math.sqrt(3) / 36
  n = Math.min 16, Math.max(1, Math.ceil(Math.cbrt(err / tol)))
  pt = (t) ->
    u = 1 - t
    [u*u*u*x0 + 3*u*u*t*c.x1 + 3*u*t*t*c.x2 + t*t*t*c.x, u*u*u*y0 + 3*u*u*t*c.y1 + 3*u*t*t*c.y2 + t*t*t*c.y]
  # 導數 ( 段內的切線, 求子段的三次控制點 )
  dv = (t) ->
    u = 1 - t
    [3*u*u*(c.x1 - x0) + 6*u*t*(c.x2 - c.x1) + 3*t*t*(c.x - c.x2), 3*u*u*(c.y1 - y0) + 6*u*t*(c.y2 - c.y1) + 3*t*t*(c.y - c.y2)]
  ret = []
  for i from 0 til n
    [t0, t1] = [i / n, (i + 1) / n]
    dt = (t1 - t0) / 3
    [a, b] = [pt(t0), pt(t1)]
    [da, db] = [dv(t0), dv(t1)]
    c1 = [a.0 + da.0 * dt, a.1 + da.1 * dt]
    c2 = [b.0 - db.0 * dt, b.1 - db.1 * dt]
    q = [(3 * (c1.0 + c2.0) - a.0 - b.0) / 4, (3 * (c1.1 + c2.1) - a.1 - b.1) / 4]
    ret.push [q, b]
  ret

# commands -> TrueType 輪廓 ( 整數座標 ). 三次曲線轉成二次; 重複的點與回到起點的最後一點拿掉, 少於 3 點的輪廓丟掉
cmds-to-contours = (cmds, tol = 1) ->
  contours = []
  cur = null
  [x, y] = [0, 0]
  add = (px, py, onc) ->
    p = [Math.round(px), Math.round(py), onc]
    q = cur[cur.length - 1]
    if q and q.0 == p.0 and q.1 == p.1 and q.2 == p.2 => return
    cur.push p
  close = ->
    if !cur => return
    # 最後一點與起點重合
    while cur.length > 1 and (l = cur[cur.length - 1]) and l.0 == cur.0.0 and l.1 == cur.0.1 and l.2 == cur.0.2 => cur.pop!
    if cur.length >= 3 => contours.push cur
    cur := null
  for c in cmds
    switch c.type
    | \M => close!; cur = []; add c.x, c.y, 1
    | \L => (cur ?= [[Math.round(x), Math.round(y), 1]]); add c.x, c.y, 1
    | \Q => (cur ?= [[Math.round(x), Math.round(y), 1]]); add c.x1, c.y1, 0; add c.x, c.y, 1
    | \C =>
      cur ?= [[Math.round(x), Math.round(y), 1]]
      for [q, b] in cubic-to-quads(x, y, c, tol) => add q.0, q.1, 0; add b.0, b.1, 1
    | \Z => close!
    if c.x? => [x, y] = [c.x, c.y]
  close!
  contours

# 簡單字形編碼: 回傳 {data: Uint8Array ( 4 bytes 對齊 ), bbox: [xMin, yMin, xMax, yMax], points, contours}. 沒有輪廓時 data 長度 0
encode-glyph = (contours) ->
  if !contours.length => return {data: new Uint8Array(0), bbox: null, points: 0, contours: 0}
  pts = [].concat ...contours
  xs = pts.map (.0)
  ys = pts.map (.1)
  bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  w = new Writer!
  w.i16 contours.length
  for v in bbox => w.i16 v
  e = -1
  for c in contours => e += c.length; w.u16 e
  w.u16 0  # 沒有 hinting 指令
  # 每點的 flag 與差值: 差值在 ±255 內用 1 byte ( 正負號在 flag ), 0 不寫
  flags = []
  dx = []
  dy = []
  [px, py] = [0, 0]
  for p in pts
    f = if p.2 => 1 else 0
    [x, y] = [p.0 - px, p.1 - py]
    [px, py] = [p.0, p.1]
    if x == 0 => f = f .|. 16
    else if -255 <= x <= 255
      f = f .|. 2
      if x > 0 => f = f .|. 16
      dx.push [1, Math.abs x]
    else dx.push [2, x]
    if y == 0 => f = f .|. 32
    else if -255 <= y <= 255
      f = f .|. 4
      if y > 0 => f = f .|. 32
      dy.push [1, Math.abs y]
    else dy.push [2, y]
    flags.push f
  # flag 連續相同時用 repeat
  i = 0
  while i < flags.length
    f = flags[i]
    k = 1
    while i + k < flags.length and flags[i + k] == f and k < 256 => k++
    if k > 1 => w.u8_ (f .|. 8); w.u8_ (k - 1)
    else w.u8_ f
    i += k
  for [n, v] in dx => if n == 1 => w.u8_ v else w.i16 v
  for [n, v] in dy => if n == 1 => w.u8_ v else w.i16 v
  w.pad 4
  {data: w.done!, bbox, points: pts.length, contours: contours.length}
