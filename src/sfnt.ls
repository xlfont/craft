# ---- sfnt: 字型檔的表格目錄 ( table directory ) 讀寫 ----
# 只處理單一字型的 TrueType / OpenType 檔 ( .ttf / .otf ). woff / woff2 / ttc 要先轉成 ttf / otf.

# 讀: 以 DataView 讀 big-endian 的整數 / 定點數
class Reader
  (u8, @pos = 0) ->
    @u8 = u8
    @dv = new DataView u8.buffer, u8.byteOffset, u8.byteLength
  seek: (p) -> @pos = p; @
  skip: (n) -> @pos += n; @
  u8_: -> @dv.getUint8 @pos++
  i8: -> @dv.getInt8 @pos++
  u16: -> v = @dv.getUint16 @pos; @pos += 2; v
  i16: -> v = @dv.getInt16 @pos; @pos += 2; v
  u32: -> v = @dv.getUint32 @pos; @pos += 4; v
  i32: -> v = @dv.getInt32 @pos; @pos += 4; v
  f2dot14: -> @i16! / 16384
  fixed: -> @i32! / 65536
  tag: -> String.fromCharCode @u8[@pos++], @u8[@pos++], @u8[@pos++], @u8[@pos++]

# 寫: 可增長的位元組緩衝
class Writer
  ->
    @u8 = new Uint8Array 1024
    @dv = new DataView @u8.buffer
    @pos = 0
  grow: (n) ->
    if @pos + n <= @u8.length => return
    size = @u8.length
    while size < @pos + n => size *= 2
    u8 = new Uint8Array size
    u8.set @u8
    @u8 = u8
    @dv = new DataView u8.buffer
  u8_: (v) -> @grow 1; @dv.setUint8 @pos++, v; @
  i8: (v) -> @grow 1; @dv.setInt8 @pos++, v; @
  u16: (v) -> @grow 2; @dv.setUint16 @pos, v; @pos += 2; @
  i16: (v) -> @grow 2; @dv.setInt16 @pos, v; @pos += 2; @
  u32: (v) -> @grow 4; @dv.setUint32 @pos, v .>>>. 0; @pos += 4; @
  i32: (v) -> @grow 4; @dv.setInt32 @pos, v; @pos += 4; @
  tag: (s) -> for i from 0 til 4 => @u8_ (s.charCodeAt(i) or 32)
  bytes: (b) -> @grow b.length; @u8.set b, @pos; @pos += b.length; @
  pad: (n = 4) -> while @pos % n => @u8_ 0
  done: -> @u8.slice 0, @pos

# 讀出所有的表: {version, tables: {tag: Uint8Array}}. version: 0x00010000 ( TrueType ) 或 'OTTO' ( CFF )
parse-sfnt = (buf) ->
  # node 的 Buffer 也是 Uint8Array, 但 slice 不複製 ( 與共用的記憶體同一塊 ), 轉成一般的 Uint8Array
  u8 = if buf instanceof Uint8Array => new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) else new Uint8Array buf
  r = new Reader u8
  version = r.u32!
  if version == 0x774F4646 or version == 0x774F4632 => throw new Error "woff / woff2 is not supported here, convert it to ttf / otf first"
  if version == 0x74746366 => throw new Error "font collections ( ttc ) are not supported"
  if version != 0x00010000 and version != 0x4F54544F and version != 0x74727565 => throw new Error "not a TrueType / OpenType font"
  n = r.u16!
  r.skip 6
  tables = {}
  for i from 0 til n
    tag = r.tag!
    r.skip 4
    ofs = r.u32!
    len = r.u32!
    tables[tag] = u8.subarray ofs, ofs + len
  {version, tables}

# 表的 checksum: 以 4 bytes 為單位加總 ( 不足補 0 )
checksum = (u8) ->
  s = 0
  n = u8.length
  i = 0
  while i + 4 <= n
    s = (s + ((u8[i] .<<. 24) .|. (u8[i + 1] .<<. 16) .|. (u8[i + 2] .<<. 8) .|. u8[i + 3])) .>>>. 0
    i += 4
  if i < n
    v = 0
    for k from 0 til 4 => v = (v .<<. 8) .|. (if i + k < n => u8[i + k] else 0)
    s = (s + (v .>>>. 0)) .>>>. 0
  s

# 寫成字型檔: 表依 tag 排序, 各自 4 bytes 對齊, 最後填 head 的 checkSumAdjustment
write-sfnt = ({version, tables}) ->
  tags = Object.keys(tables).sort!
  n = tags.length
  # searchRange 等: 小於等於 n 的最大 2 的次方
  p = 1
  e = 0
  while p * 2 <= n => p *= 2; e++
  w = new Writer!
  w.u32 version
  w.u16 n
  w.u16 p * 16
  w.u16 e
  w.u16 n * 16 - p * 16
  # head 的 checkSumAdjustment 先歸零再算
  if tables.head
    h = tables.head.slice!
    h.set [0 0 0 0], 8
    tables = {} <<< tables <<< head: h
  ofs = 12 + n * 16
  for tag in tags
    t = tables[tag]
    w.tag tag
    w.u32 checksum(t)
    w.u32 ofs
    w.u32 t.length
    ofs += (t.length + 3) .&. -4
  for tag in tags => w.bytes tables[tag]; w.pad 4
  out = w.done!
  if tables.head
    adj = (0xB1B0AFBA - checksum(out)) .>>>. 0
    # head 的位置: 目錄裡找
    hoff = 12 + tags.indexOf(\head) * 16
    hp = new DataView(out.buffer).getUint32 hoff + 8
    new DataView(out.buffer).setUint32 hp + 8, adj
  out.buffer
