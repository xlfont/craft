# 測試: 以不改外框的效果 ( identity ) 重寫幾套字型, 輸出到 test/out/, 再由 test/check.py ( fontTools / OTS ) 比對原字型
#
#   npm test                    字型清單見 FONTS ( 不在的跳過 )
#   PY=<python> npm test        另外跑 test/check.py ( 需要 fonttools 與 opentype-sanitizer )
require! <[fs path child_process]>
xfcraft = require '../dist/index.js'

root = path.resolve __dirname, '..'
out = path.join __dirname, 'out'
fs.mkdir-sync out, {recursive: true}
# [名稱, 檔案, 選項]. Jost: 可變字型 ( wght ), 有 GPOS 字距與 GSUB
FONTS = [
  [\jost-default, 'web/static/assets/fonts/jost/Jost[wght].ttf', {}]
  [\jost-700, 'web/static/assets/fonts/jost/Jost[wght].ttf', {loc: {wght: 700}}]
  [\jost-subset, 'web/static/assets/fonts/jost/Jost[wght].ttf', {loc: {wght: 300}, codes: Array.from('Hello World fi').map(-> it.codePointAt 0)}]
  [\jost-from-otf, 'web/static/assets/fonts/jost/Jost[wght].ttf', {from-otf: true, codes: Array.from('Hello World').map(-> it.codePointAt 0)}]
] ++ (process.env.FONTS or '').split(',').filter(-> it).map (f) -> [path.basename(f).replace(/\.\w+$/, ''), f, {}]

identity = (cmds) -> cmds
jobs = []
run = ([name, file, opt]) ->
  f = path.resolve root, file
  if !fs.exists-sync f => console.log "skip #name ( #file not found )"; return Promise.resolve!
  buf = fs.read-file-sync f
  # from-otf: 由 opentype.js 的 Font 產生 ( 沒有原本的檔案 ), cmap 拿掉 ( 同 @xlfont/load 合併的分割字型, 字碼只記在字形上 )
  font = if opt.from-otf
    otf = require(\@plotdb/opentype.js).parse buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    otf.tables.cmap = {glyphIndexMap: {}}
    xfcraft.open otf
  else xfcraft.open buf
  t0 = Date.now!
  xfcraft.make({font, effect: identity, name: {family: "Craft Test #name"}} <<< opt).then (r) ->
    if !r.glyphs or r.size < 1000 => throw new Error "#name: empty font"
    if r.errors.length => throw new Error "#name: #{r.errors.length} glyphs failed: #{JSON.stringify r.errors.slice(0, 3)}"
    o = path.join out, "#name.ttf"
    fs.write-file-sync o, Buffer.from(r.buffer)
    console.log "#name: #{r.glyphs} glyphs, #{Math.round(r.size / 1024)} KB, #{Date.now! - t0}ms -> #{path.relative root, o}"
    jobs.push {name, src: f, out: o, loc: opt.loc or null, codes: opt.codes or null, from-otf: !!opt.from-otf}
FONTS.reduce(((p, x) -> p.then -> run x), Promise.resolve!)
  .then ->
    fs.write-file-sync path.join(out, 'jobs.json'), JSON.stringify(jobs, null, 1)
    if process.env.PY
      r = child_process.spawn-sync process.env.PY, [path.join(__dirname, 'check.py'), path.join(out, 'jobs.json')], {stdio: \inherit}
      process.exit-code = r.status
  .catch (e) -> console.error e; process.exit-code = 1
