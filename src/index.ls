# ---- xfcraft: 讀字型 / 取外框 / 套效果 / 寫回字型檔 ----
#
#   xfcraft.init {wasm}                     PathKit 初始化 ( 描邊等工具需要 )
#   font = xfcraft.open buf                  ArrayBuffer / Uint8Array ( ttf / otf ), 或 opentype.js 的 Font ( 例: 合併的分割字型 )
#   font.outline gid, loc                    外框 commands 與字寬, loc: 可變字型的軸位置 ( {wght: 700} )
#   xfcraft.make {font, effect, params, ...} 產生新的字型檔 ( ArrayBuffer )
#
# 寫回的方式 ( 修補 ): 原字型的二進位資料只換掉跟外框有關的表, 其它 ( 字距 GPOS / kern, 連字與替代字 GSUB, OS/2 ...)
# 原封不動保留, 字形編號不變. 外框一律寫成 TrueType ( glyf ), CFF 外框的字型也轉成 TrueType.
# 由 opentype.js 的 Font 產生時 ( 沒有原本的檔案 ) 則重建基本的表, 不含字距與連字.

# 換掉或丟掉的表:
#   hinting ( 外框改了, 原本的指令對不上 ): fpgm prep cvt  hdmx LTSH VDMX
#   點陣字與 SVG 字形 ( 會蓋過外框 ): EBDT EBLC EBSC CBDT CBLC sbix SVG
#   CFF 外框 ( 改寫成 glyf ): CFF  CFF2 VORG
#   可變字型 ( 輸出是靜態字型 ): fvar gvar avar cvar HVAR VVAR MVAR STAT
#   簽章 ( 改過就失效 ): DSIG
DROP = <[fpgm prep hdmx LTSH VDMX EBDT EBLC EBSC CBDT CBLC sbix CFF2 VORG fvar gvar avar cvar HVAR VVAR MVAR STAT DSIG]> ++ ['cvt ', 'SVG ', 'CFF ']

tick = -> new Promise (res) -> setTimeout res, 0

# 字串的雜湊: cyrb53 取 48 位元, 12 碼 16 進位. 同樣的設定得到同樣的名稱 ( 字型名稱可用 )
hash = (s) ->
  s = if typeof(s) == \string => s else JSON.stringify s
  h1 = 0xdeadbeef; h2 = 0x41c6ce57
  for i from 0 til s.length
    c = s.charCodeAt i
    h1 = Math.imul(h1 .^. c, 2654435761)
    h2 = Math.imul(h2 .^. c, 1597334677)
  h1 = Math.imul(h1 .^. (h1 .>>>. 16), 2246822507) .^. Math.imul(h2 .^. (h2 .>>>. 13), 3266489909)
  h2 = Math.imul(h2 .^. (h2 .>>>. 16), 2246822507) .^. Math.imul(h1 .^. (h1 .>>>. 13), 3266489909)
  h = 4294967296 * (2097151 .&. h2) + (h1 .>>>. 0)
  (h % 281474976710656).toString(16).padStart(12, '0')

opentype-lib = ->
  if typeof(opentype) != \undefined => return opentype
  if typeof(require) != \undefined => return require \@plotdb/opentype.js
  throw new Error "opentype.js is required"

class Font
  (src) ->
    if src and src.glyphs and src.unitsPerEm
      # opentype.js 的 Font: 沒有原本的表
      @otf = src
      @raw = null
    else
      u8 = if src instanceof Uint8Array => new Uint8Array(src.buffer, src.byteOffset, src.byteLength) else new Uint8Array(src)
      @raw = parse-sfnt u8
      @otf = opentype-lib!.parse u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)
    @upm = @otf.unitsPerEm
    @count = @otf.glyphs.length
    t = @raw and @raw.tables
    @format = if t and t.glyf => \glyf else if t and t.CFF2 => \cff2 else \cff
    if t and t.glyf
      long = new Reader(t.head).seek(50).i16! == 1
      @loca = parse-loca t.loca, @count, long
      @cache = {}
    # 字寬: hmtx ( 原本的表 ) 或 opentype.js
    if t and t.hmtx
      nh = new Reader(t.hhea).seek(34).u16!
      r = new Reader t.hmtx
      @adv = new Uint16Array @count
      @lsb = new Int16Array @count
      for i from 0 til @count
        if i < nh => @adv[i] = r.u16!; @lsb[i] = r.i16!
        else @adv[i] = @adv[nh - 1]; @lsb[i] = r.i16!
    # 可變字型的軸
    @axes = []
    if t and t.fvar
      {axes: @axes, instances: @instances} = parse-fvar t.fvar
      @avar = if t.avar => parse-avar(t.avar, @axes.length) else null
      @gvar = if t.gvar => parse-gvar(t.gvar) else null
      # 字寬的變化: HVAR 優先 ( 有的字型 gvar 不含 phantom 點的變化量 )
      @hvar = if t.HVAR => parse-hvar(t.HVAR) else null
    # 字碼 -> gid
    # 字碼 -> gid: cmap 表, 沒有 ( 或是空的, 例: @xlfont/load 合併的分割字型 ) 時由各字形的字碼收集
    @cmap = {}
    if (m = @otf.tables.cmap and @otf.tables.cmap.glyphIndexMap) => for k, v of m => @cmap[k] = v
    if !Object.keys(@cmap).length
      for i from 0 til @count
        g = try @otf.glyphs.get(i) catch => null
        if !g => continue
        for u in (g.unicodes or []) ++ (if g.unicode? => [g.unicode] else []) => @cmap[u] ?= i
    # 名稱 ( 英文 )
    @names = if @raw and t.name => (recs = parse-name t.name; {[k, name-text(recs, id)] for k, id of {copyright: 0, family: 1, style: 2, version: 5, designer: 9, license: 13, licenseURL: 14, description: 10}})
    else {[k, ((@otf.names[k2] or {}).en or '')] for k, k2 of {copyright: \copyright, family: \fontFamily, style: \fontSubfamily, version: \version, designer: \designer, license: \license, licenseURL: \licenseURL, description: \description}}

  variable: -> @axes.length > 0
  # 字寬 ( 不讀外框 ). 分割字型 ( opentype.js 合併的 ) 沒載入的字讀外框會丟出例外, 只要字寬時用這個
  advance: (gid, loc) ->
    if @adv
      if loc and @axes.length and (@hvar or @gvar) => return @outline(gid, loc).adv
      return @adv[gid]
    try @otf.glyphs.get(gid).advanceWidth or 0 catch => 0
  glyph-of: (code) -> @cmap[code] or 0

  # 外框 ( commands 的複本 ) 與字寬. loc: 可變字型的軸位置, 不給是預設位置
  outline: (gid, loc) ->
    if @format == \glyf => return @glyf-outline gid, (if loc and @gvar => normalize(@axes, @avar, loc) else null)
    if @format == \cff2 => throw new Error "CFF2 variable fonts are not supported"
    g = @otf.glyphs.get gid
    cmds = ((g.path and g.path.commands) or []).map -> {} <<< it
    {cmds, adv: g.advanceWidth or 0}

  # TrueType 外框: 簡單字形直接轉; 複合字形套用元件的位移與變形. coords: 正規化的軸座標 ( 套 gvar )
  glyf-outline: (gid, coords, depth = 0) ->
    raw = @raw.tables.glyf.subarray @loca[gid], @loca[gid + 1]
    g = @cache[gid] ?= parse-glyph raw
    adv = @adv[gid]
    if !g => return {cmds: [], adv: adv + (if coords and @gvar => @phantom-delta(gid, coords) else 0)}
    if g.contours
      contours = g.contours
      if coords and @gvar
        pts = [].concat ...contours.map -> it.map -> [it.0, it.1]
        n = pts.length
        xmin = if n => Math.min(...pts.map (.0)) else 0
        pp1 = xmin - @lsb[gid]
        pts = pts ++ [[pp1, 0], [pp1 + adv, 0], [0, 0], [0, 0]]
        ends = []
        e = -1
        for c in contours => e += c.length; ends.push e
        [dx, dy] = glyph-deltas @gvar, gid, coords, pts, ends
        k = 0
        contours = contours.map -> it.map -> p = [it.0 + dx[k], it.1 + dy[k], it.2]; k++; p
        adv = Math.round(adv + (if @hvar => @hvar(gid, coords) else dx[n + 1] - dx[n]))
      return {cmds: contours-to-cmds(contours), adv}
    # 複合字形: 元件的位移也有變化量 ( 每個元件一點 )
    comps = g.comps
    if coords and @gvar
      n = comps.length
      pts = comps.map(-> [it.dx, it.dy]) ++ [[0, 0], [adv, 0], [0, 0], [0, 0]]
      [dx, dy] = glyph-deltas @gvar, gid, coords, pts, null
      comps = comps.map (c, i) -> {} <<< c <<< dx: c.dx + dx[i], dy: c.dy + dy[i]
      adv = Math.round(adv + (if @hvar => @hvar(gid, coords) else dx[n + 1] - dx[n]))
    cmds = []
    if depth > 8 => return {cmds, adv}
    for c in comps
      sub = @glyf-outline(c.gid, coords, depth + 1).cmds
      [a, b, cc, d] = c.m
      for p in sub
        q = {type: p.type}
        for [kx, ky] in [<[x y]>, <[x1 y1]>, <[x2 y2]>] when p[kx]?
          q[kx] = p[kx] * a + p[ky] * cc + c.dx
          q[ky] = p[kx] * b + p[ky] * d + c.dy
        cmds.push q
    {cmds, adv}

  # 沒有外框的字 ( 空白 ) 的字寬變化
  phantom-delta: (gid, coords) ->
    if @hvar => return Math.round @hvar(gid, coords)
    adv = @adv[gid]
    [dx] = glyph-deltas @gvar, gid, coords, [[0, 0], [adv, 0], [0, 0], [0, 0]], null
    Math.round(dx[1] - dx[0])

# 效果的登記處 ( 範例效果見 src/effects/ ). 效果: {key, name, params: {名稱: {name, min, max, step, value, unit}}, run: (cmds, ctx) -> cmds}
effects = {}
register = (e) -> effects[e.key] = e
defaults = (e) -> {[n, v.value] for n, v of (e.params or {})}

# 產生字型. opt:
#   font: open 回傳的字型; effect: 效果 ( 物件或已登記的 key ), 或 (cmds, ctx) -> cmds; params: 參數 ( 預設用效果的 value )
#   codes: 只放這些字碼 ( 與 GSUB 換得到的字形 ), 不給是全部的字形
#   loc: 可變字型的軸位置 ( {wght: 700} ), 不給是預設位置
#   name: {family ( 必填, 改作的字型不要沿用原名 ), style, copyright ( 附加在原本的版權聲明之後 ), description, license, licenseURL ( 原字型沒有時用 )}
#   keep-notdef: .notdef ( gid 0 ) 維持原樣 ( 預設 true )
#   tol: 三次曲線轉二次的誤差 ( 字型單位, 預設 upm / 1000 )
#   batch: 每轉幾個字讓畫面更新一次 ( 預設 40 ), progress: (done, total) -> 每批呼叫
# 回傳 {buffer: ArrayBuffer, family, glyphs ( 轉換的字形數 ), size, errors ( 讀不到外框或效果出錯的字: [{gid, error}], 這些字是空的 )}
make = (opt) ->
  {font} = opt
  e = if typeof(opt.effect) == \function => {run: opt.effect} else if typeof(opt.effect) == \string => effects[opt.effect] else opt.effect
  if !e => return Promise.reject new Error("unknown effect: #{opt.effect}")
  params = {} <<< defaults(e) <<< (opt.params or {})
  upm = font.upm
  tol = opt.tol or upm / 1000
  batch = opt.batch or 40
  loc = if font.variable! => (opt.loc or {}) else null
  name = opt.name or {}
  if !name.family => return Promise.reject new Error("name.family is required")
  # 要轉換的字形
  n = font.count
  todo = if opt.codes
    gids = [0] ++ opt.codes.map(-> font.cmap[it]).filter(-> it?)
    s = gsub-closure (font.raw and font.raw.tables.GSUB), gids
    Array.from(s).filter((< n)).sort (a, b) -> a - b
  else [0 til n]
  want = new Uint8Array n
  for g in todo => want[g] = 1
  # gid -> 字碼 ( 給效果當亂數種子; 沒有字碼的字形用 0x110000 + gid )
  code-of = {}
  for k, g of font.cmap => code-of[g] ?= +k
  out = new Array n
  errors = []
  i = 0
  step = ->
    end = Math.min n, i + batch
    while i < end
      g = i++
      if !want[g] => out[g] = {contours: [], adv: font.advance(g, loc)}; continue
      # 讀不到外框 ( 分割字型沒載入的字 ) 或效果出錯的字: 空的, 記在 errors
      try
        {cmds, adv} = font.outline g, loc
        cmds = if cmds.length and !(g == 0 and opt.keep-notdef != false) => e.run(cmds, {upm, adv, gid: g, code: code-of[g] ? (0x110000 + g), p: params, font}) else cmds
        out[g] = {contours: cmds-to-contours(cmds, tol), adv}
      catch err
        errors.push {gid: g, error: err.message or "#err"}
        out[g] = {contours: [], adv: font.advance(g, loc)}
    if opt.progress => opt.progress i, n
    if i < n => tick!then step else Promise.resolve!
  step!then ->
    buffer = assemble font, out, {name, loc, codes: opt.codes, want}
    {buffer, family: name.family, glyphs: todo.length, size: buffer.byteLength, errors}

# 組成字型檔
assemble = (font, out, {name, loc, codes, want}) ->
  n = font.count
  # glyf / loca / hmtx
  glyf = new Writer!
  loca = new Writer!
  hmtx = new Writer!
  bb = [Infinity, Infinity, -Infinity, -Infinity]
  [max-pts, max-ct, max-adv, min-lsb, min-rsb, max-ext] = [0, 0, 0, Infinity, Infinity, -Infinity]
  for g from 0 til n
    o = out[g]
    enc = encode-glyph o.contours
    loca.u32 glyf.pos
    glyf.bytes enc.data
    adv = Math.max 0, Math.round(o.adv)
    lsb = if enc.bbox => enc.bbox.0 else 0
    hmtx.u16 adv
    hmtx.i16 lsb
    max-adv >?= adv
    if enc.bbox
      [x0, y0, x1, y1] = enc.bbox
      bb = [Math.min(bb.0, x0), Math.min(bb.1, y0), Math.max(bb.2, x1), Math.max(bb.3, y1)]
      max-pts >?= enc.points
      max-ct >?= enc.contours
      min-lsb <?= x0
      min-rsb <?= adv - x1
      max-ext >?= x1
  loca.u32 glyf.pos
  if !isFinite(bb.0) => bb = [0 0 0 0]; min-lsb = min-rsb = max-ext = 0
  t = if font.raw => {} <<< font.raw.tables else skeleton(font)
  for k in DROP => delete t[k]
  t.glyf = glyf.done!
  t.loca = loca.done!
  t.hmtx = hmtx.done!
  # head: 外框範圍, loca 用 32 位元, 修改時間
  head = t.head.slice!
  hv = new DataView head.buffer
  secs = Math.floor(Date.now! / 1000) + 2082844800
  hv.setUint32 28, Math.floor(secs / 4294967296); hv.setUint32 32, secs .>>>. 0
  # 建立時間: 重建的 head ( 沒有原本的檔案 ) 是 0, 用修改時間
  if !hv.getUint32(20) and !hv.getUint32(24) => hv.setUint32 20, Math.floor(secs / 4294967296); hv.setUint32 24, secs .>>>. 0
  hv.setInt16 36, bb.0; hv.setInt16 38, bb.1; hv.setInt16 40, bb.2; hv.setInt16 42, bb.3
  hv.setInt16 50, 1
  hv.setInt16 52, 0
  t.head = head
  # hhea: 字寬與左右邊距的極值, 每個字形都有自己的字寬
  hhea = t.hhea.slice!
  dv = new DataView hhea.buffer
  dv.setUint16 10, max-adv; dv.setInt16 12, min-lsb; dv.setInt16 14, min-rsb; dv.setInt16 16, max-ext
  dv.setUint16 34, n
  t.hhea = hhea
  # maxp 1.0: 只有簡單字形, 沒有 hinting
  m = new Writer!
  m.u32 0x00010000; m.u16 n; m.u16 max-pts; m.u16 max-ct; m.u16 0; m.u16 0
  m.u16 2; m.u16 0; m.u16 0; m.u16 0; m.u16 0; m.u16 0; m.u16 0; m.u16 0; m.u16 0
  t.maxp = m.done!
  # cmap: 只放部分字時重寫 ( 沒轉換的字形是空的, 不能對應到字碼 )
  if codes or !font.raw
    map = {}
    for k, g of font.cmap when want[g] => map[k] = g
    t.cmap = build-cmap map
  # 可變字型的位置: OS/2 的字重跟著軸; GDEF 的變化量資料與 GSUB / GPOS 的 FeatureVariations 拿掉 ( 沒有 fvar 了 )
  if font.raw and font.variable!
    if loc and loc.wght? and t['OS/2']
      os2 = t['OS/2'].slice!
      new DataView(os2.buffer).setUint16 4, Math.max(1, Math.min(1000, Math.round loc.wght))
      t['OS/2'] = os2
    if t.GDEF and new Reader(t.GDEF).seek(2).u16! >= 3 and t.GDEF.length >= 18
      gd = t.GDEF.slice!
      new DataView(gd.buffer).setUint32 14, 0
      t.GDEF = gd
    for k in <[GSUB GPOS]> when t[k] and new Reader(t[k]).seek(2).u16! >= 1 and t[k].length >= 14
      x = t[k].slice!
      new DataView(x.buffer).setUint32 10, 0
      t[k] = x
  # name
  recs = if font.raw and t.name => parse-name t.name else []
  old = font.names
  style = name.style or 'Regular'
  full = if style == 'Regular' => name.family else "#{name.family} #{style}"
  set = {1: name.family, 2: style, 3: "#{full};#{hash [name.family, style, Date.now!]}", 4: full, 6: ps-name(full.replace /\s+/g, '-')}
  if name.copyright => set[0] = [old.copyright, name.copyright].filter(-> it).join '\n'
  if name.description => set[10] = name.description
  if !old.license and name.license => set[13] = name.license
  if !old.licenseURL and name.licenseURL => set[14] = name.licenseURL
  if !font.raw
    for k, id of {copyright: 0, version: 5, designer: 9, license: 13, licenseURL: 14} when old[k] and !set[id]? => set[id] = old[k]
    set[5] ?= 'Version 1.000'
  t.name = build-name recs, set
  # post: TrueType 來的維持原樣 ( 字形數不變 ). 其它 ( CFF / opentype.js ) 的字形名稱在 CFF 表裡, 改寫成第 2 版的 post 保留名稱
  pv = t.post and new Reader(t.post).u32!
  if t.post and (pv != 0x00020000 or !font.raw or font.format != \glyf)
    # 名稱編號 ( 258 + gid ) 不能超過 32767, 字形太多 ( 例: 中文的 CID 字型 ) 時用第 3 版 ( 不含名稱 )
    names = if n + 258 <= 32767 => [font.otf.glyphs.get(g).name or '' for g from 0 til n] else []
    if names.length and names.every(-> it) => t.post = build-post t.post, names
    else if pv != 0x00030000
      p = t.post.slice 0, 32
      new DataView(p.buffer).setUint32 0, 0x00030000
      t.post = p
  write-sfnt {version: 0x00010000, tables: t}

# post 第 2 版: 所有名稱都寫成自訂的 ( 編號 258 起, 不用 Mac 的標準名稱表 ). header: 原本的前 32 bytes
build-post = (header, names) ->
  w = new Writer!
  w.bytes header.slice(0, 32)
  w.u16 names.length
  for nm, i in names => w.u16 258 + i
  for nm in names
    b = Array.from(nm.slice 0, 255).map -> it.charCodeAt(0) .&. 0x7F
    w.u8_ b.length
    w.bytes b
  ret = w.done!
  new DataView(ret.buffer).setUint32 0, 0x00020000
  ret

# 由 opentype.js 的 Font 重建基本的表 ( head / hhea / OS/2 / post; cmap / name / glyf 等在 assemble 裡產生 )
skeleton = (font) ->
  o = font.otf
  ts = o.tables
  head = new Writer!
  head.u32 0x00010000; head.u32 0x00010000; head.u32 0; head.u32 0x5F0F3CF5
  head.u16 ((ts.head and ts.head.flags) or 3); head.u16 font.upm
  for i from 0 til 4 => head.u32 0
  for i from 0 til 4 => head.i16 0
  head.u16 ((ts.head and ts.head.macStyle) or 0); head.u16 8; head.i16 2; head.i16 1; head.i16 0
  hh = ts.hhea or {}
  hhea = new Writer!
  hhea.u32 0x00010000; hhea.i16 (o.ascender or 0); hhea.i16 (o.descender or 0); hhea.i16 (hh.lineGap or 0)
  hhea.u16 0; hhea.i16 0; hhea.i16 0; hhea.i16 0
  hhea.i16 1; hhea.i16 0; hhea.i16 0
  for i from 0 til 5 => hhea.i16 0
  hhea.u16 0
  s = ts.os2 or {}
  v = (k, d = 0) -> if s[k]? => s[k] else d
  os2 = new Writer!
  os2.u16 4; os2.i16 v(\xAvgCharWidth, font.upm / 2); os2.u16 v(\usWeightClass, 400); os2.u16 v(\usWidthClass, 5); os2.u16 0
  for k in <[ySubscriptXSize ySubscriptYSize ySubscriptXOffset ySubscriptYOffset ySuperscriptXSize ySuperscriptYSize ySuperscriptXOffset ySuperscriptYOffset yStrikeoutSize yStrikeoutPosition]> => os2.i16 v(k)
  os2.i16 v(\sFamilyClass)
  for i from 0 til 10 => os2.u8_ 0
  for i from 1 to 4 => os2.u32 v("ulUnicodeRange#i")
  os2.tag 'XFCR'
  os2.u16 v(\fsSelection, 64); os2.u16 v(\usFirstCharIndex, 32); os2.u16 v(\usLastCharIndex, 0xFFFF)
  os2.i16 v(\sTypoAscender, o.ascender); os2.i16 v(\sTypoDescender, o.descender); os2.i16 v(\sTypoLineGap)
  os2.u16 v(\usWinAscent, Math.max(0, o.ascender)); os2.u16 v(\usWinDescent, Math.max(0, -o.descender))
  os2.u32 v(\ulCodePageRange1, 1); os2.u32 v(\ulCodePageRange2)
  os2.i16 v(\sxHeight, Math.round(font.upm / 2)); os2.i16 v(\sCapHeight, Math.round(font.upm * 0.7)); os2.u16 0; os2.u16 32; os2.u16 0
  pt = ts.post or {}
  post = new Writer!
  post.u32 0x00030000; post.i32 Math.round((pt.italicAngle or 0) * 65536); post.i16 (pt.underlinePosition or 0); post.i16 (pt.underlineThickness or 0)
  post.u32 (pt.isFixedPitch or 0); post.u32 0; post.u32 0; post.u32 0; post.u32 0
  {head: head.done!, hhea: hhea.done!, 'OS/2': os2.done!, post: post.done!}

# 字型的筆畫粗細 ( 相對於 em ): 每個字 2 × 面積 / 周長 ( 細長的筆畫約等於筆畫寬 ), 取幾個字的中位數. 可依粗細換算效果的參數
WEIGHT-CHARS = 'nolHEIu一口中永'
weight = (font, loc) ->
  ws = []
  for ch in Array.from(WEIGHT-CHARS)
    g = font.glyph-of ch.codePointAt(0)
    if !g => continue
    cmds = try font.outline(g, loc).cmds catch => null
    if !(cmds and cmds.length) => continue
    polys = to-polys cmds, font.upm / 50
    a = 0
    for p, i in polys
      depth = polys.filter((q, j) -> j != i and inside(p.0.0, p.0.1, q)).length
      a += (if depth % 2 => -1 else 1) * Math.abs(area p)
    per = 0
    for p in polys => for q, i in p => per += Math.hypot(p[(i + 1) % p.length].0 - q.0, p[(i + 1) % p.length].1 - q.1)
    if per > 0 and a > 0 => ws.push 2 * a / per / font.upm
  if !ws.length => return null
  ws.sort (a, b) -> a - b
  ws[Math.floor(ws.length / 2)]

xfcraft = {
  init: (opt = {}) -> pk-init opt.wasm
  open: (src) -> new Font src
  Font, make, register, effects, defaults, hash, weight, lib
  # 底層的讀寫 ( 測試與進階用途 )
  sfnt: {parse: parse-sfnt, write: write-sfnt, Reader, Writer}
  glyf: {parse: parse-glyph, to-cmds: contours-to-cmds, from-cmds: cmds-to-contours, encode: encode-glyph}
}

if module? => module.exports = xfcraft
else if window? => window.xfcraft = xfcraft
