# ---- 其它的表: name / cmap / GSUB 的字形集合 / OS/2 等的產生 ----

# name 表的紀錄: [{platform, encoding, language, id, bytes ( Uint8Array )}]
parse-name = (u8) ->
  r = new Reader u8
  r.skip 2
  n = r.u16!
  soff = r.u16!
  for i from 0 til n
    [platform, encoding, language, id, len, ofs] = [r.u16!, r.u16!, r.u16!, r.u16!, r.u16!, r.u16!]
    {platform, encoding, language, id, bytes: u8.slice(soff + ofs, soff + ofs + len)}

# 字串 -> UTF-16BE ( Windows / Unicode 平台用 )
utf16 = (s) ->
  w = new Writer!
  for i from 0 til s.length => w.u16 s.charCodeAt(i)
  w.done!
# 讀出紀錄的文字 ( Mac 平台只當 ASCII 讀 )
record-text = (rec) ->
  b = rec.bytes
  if rec.platform == 1 => return String.fromCharCode ...b
  [String.fromCharCode((b[i] .<<. 8) .|. b[i + 1]) for i from 0 til b.length - 1 by 2].join ''
# 依 id 找英文的文字 ( Windows 英文優先 )
name-text = (recs, id) ->
  list = recs.filter -> it.id == id
  r = list.find(-> it.platform == 3 and it.language == 0x409) or list.find(-> it.platform == 3) or list.find(-> it.platform == 0) or list.find(-> it.platform == 1)
  if r => record-text r else ''

# 改名後要換掉的 id: 1 字族 / 2 樣式 / 3 唯一名稱 / 4 全名 / 6 PostScript 名稱 / 16 17 21 22 字族與樣式的另一套 / 25 可變字型的前綴
NAME-REPLACED = [1 2 3 4 6 16 17 18 21 22 25]
# 產生 name 表. recs: 原本的紀錄 ( 留下沒換掉的 ); set: {id: 文字}, 寫成 Windows 英文 ( 3, 1, 0x409 )
build-name = (recs, set) ->
  keep = recs.filter (r) -> !(r.id in NAME-REPLACED) and !set[r.id]?
  add = [{platform: 3, encoding: 1, language: 0x409, id: +k, bytes: utf16(v)} for k, v of set when v]
  list = (keep ++ add).sort (a, b) -> a.platform - b.platform or a.encoding - b.encoding or a.language - b.language or a.id - b.id
  w = new Writer!
  w.u16 0
  w.u16 list.length
  w.u16 6 + list.length * 12
  ofs = 0
  for r in list
    w.u16 r.platform; w.u16 r.encoding; w.u16 r.language; w.u16 r.id; w.u16 r.bytes.length; w.u16 ofs
    ofs += r.bytes.length
  for r in list => w.bytes r.bytes
  w.done!

# PostScript 名稱: 只能有可見的 ASCII, 不能有空白與 [](){}<>/%, 最長 63 字
ps-name = (s) -> (s.replace(/[^\x21-\x7e]|[\[\](){}<>\/%]/g, '') or 'Untitled').slice(0, 63)

# cmap: 依 {字碼: gid} 產生, 平台 ( 0, 3 ) 與 ( 3, 1 ) 用 format 4 ( BMP ), 有 BMP 以外的字時另加 ( 0, 4 ) 與 ( 3, 10 ) 的 format 12
build-cmap = (map) ->
  codes = Object.keys(map).map(-> +it).filter(-> it >= 0 and it <= 0x10FFFF and map[it]).sort (a, b) -> a - b
  bmp = codes.filter (< 0x10000)
  # format 4: 連續且 gid 差值相同的字碼合成一段
  segs = []
  for c in bmp
    g = map[c]
    s = segs[segs.length - 1]
    if s and c == s.end + 1 and g - c == s.delta => s.end = c
    else segs.push {start: c, end: c, delta: g - c}
  segs.push {start: 0xFFFF, end: 0xFFFF, delta: 1}
  n = segs.length
  p = 1
  e = 0
  while p * 2 <= n => p *= 2; e++
  f4 = new Writer!
  f4.u16 4; f4.u16 0; f4.u16 0
  f4.u16 n * 2; f4.u16 p * 2; f4.u16 e; f4.u16 n * 2 - p * 2
  for s in segs => f4.u16 s.end
  f4.u16 0
  for s in segs => f4.u16 s.start
  for s in segs => f4.u16 (s.delta .&. 0xFFFF)
  for s in segs => f4.u16 0
  f4 = f4.done!
  new DataView(f4.buffer).setUint16 2, f4.length
  # format 12: 連續的字碼合成一組
  f12 = null
  if codes.some (>= 0x10000)
    groups = []
    for c in codes
      g = map[c]
      s = groups[groups.length - 1]
      if s and c == s.end + 1 and g == s.gid + (c - s.start) => s.end = c
      else groups.push {start: c, end: c, gid: g}
    w = new Writer!
    w.u16 12; w.u16 0; w.u32 16 + groups.length * 12; w.u32 0; w.u32 groups.length
    for s in groups => w.u32 s.start; w.u32 s.end; w.u32 s.gid
    f12 = w.done!
  subs = if f12 => [[0 3 0], [0 4 1], [3 1 0], [3 10 1]] else [[0 3 0], [3 1 0]]
  w = new Writer!
  w.u16 0
  w.u16 subs.length
  off4 = 4 + subs.length * 8
  for [pl, en, k] in subs => w.u16 pl; w.u16 en; w.u32 (if k => off4 + f4.length else off4)
  w.bytes f4
  if f12 => w.bytes f12
  w.done!

# GSUB 可能換出的字形 ( 連字 / 替代字 / 拆字 ): 從 gids 出發, 反覆加入換出來的, 直到不再增加.
# 不看上下文 ( 情境替換最後也是呼叫這幾種 ), 所以會多收一些, 不會漏
gsub-closure = (u8, gids) ->
  set = new Set gids
  if !u8 => return set
  r = new Reader u8
  r.skip 8
  lroot = r.u16!
  # 覆蓋表: 回傳 gid 陣列 ( 依覆蓋表的順序 )
  coverage = (ofs) ->
    c = new Reader u8, ofs
    f = c.u16!
    n = c.u16!
    if f == 1 => return [c.u16! for i from 0 til n]
    ret = []
    for i from 0 til n
      [s, e] = [c.u16!, c.u16!]
      c.skip 2
      for g from s to e => ret.push g
    ret
  subtables = []
  r.seek lroot
  nl = r.u16!
  for o in [r.u16! for i from 0 til nl]
    l = new Reader u8, lroot + o
    type = l.u16!
    l.skip 2
    ns = l.u16!
    for so in [l.u16! for i from 0 til ns]
      ofs = lroot + o + so
      t = type
      # 擴充 ( 7 ): 指向真正的子表
      if t == 7
        x = new Reader u8, ofs
        x.skip 2
        t = x.u16!
        ofs = ofs + x.u32!
      subtables.push [t, ofs]
  loop
    before = set.size
    for [t, ofs] in subtables when t in [1 2 3 4]
      s = new Reader u8, ofs
      f = s.u16!
      cov = coverage ofs + s.u16!
      if t == 1
        if f == 1
          d = s.i16!
          for g in cov when set.has g => set.add ((g + d) .&. 0xFFFF)
        else
          n = s.u16!
          subs = [s.u16! for i from 0 til n]
          for g, i in cov when set.has g => set.add subs[i]
      else
        n = s.u16!
        offs = [s.u16! for i from 0 til n]
        for g, i in cov when set.has(g) and offs[i]?
          q = new Reader u8, ofs + offs[i]
          if t == 4
            # 連字: 每個連字的組成字都在集合裡才會用到
            for lo in [q.u16! for k from 0 til q.u16!]
              lr = new Reader u8, ofs + offs[i] + lo
              lig = lr.u16!
              comp = [lr.u16! for k from 1 til lr.u16!]
              if comp.every((-> set.has it)) => set.add lig
          else
            # 拆字 ( 2 ) / 替代字 ( 3 ): 換出的全部加入
            for k from 0 til q.u16! => set.add q.u16!
    if set.size == before => break
  set
