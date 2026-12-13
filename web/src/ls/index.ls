# demo: 選字型與效果, 即時預覽 ( 直接畫 svg, 不經過字型檔 ), 產生字型後以 FontFace 載入試打並提供下載
$ = -> document.querySelector it
st = font: null, loc: {}, params: {}, effect: null, url: null

say = -> $(\#status).textContent = it or ''

# 外框 commands -> svg path ( y 向下 )
path-d = (cmds, x0, base) ->
  cmds.map((c) ->
    p = (x, y) -> "#{(x0 + x).toFixed 1} #{(base - y).toFixed 1}"
    switch c.type
    | \M => "M#{p c.x, c.y}"
    | \L => "L#{p c.x, c.y}"
    | \Q => "Q#{p c.x1, c.y1} #{p c.x, c.y}"
    | \C => "C#{p c.x1, c.y1} #{p c.x2, c.y2} #{p c.x, c.y}"
    | \Z => "Z"
  ).join ''

preview = ->
  f = st.font
  if !f => return
  e = xfcraft.effects[st.effect]
  upm = f.upm
  asc = f.otf.ascender
  h = asc - f.otf.descender
  x = 0
  d = []
  for ch in Array.from($(\#text).value or ' ')
    code = ch.codePointAt 0
    g = f.glyph-of code
    {cmds, adv} = f.outline g, st.loc
    if cmds.length => d.push path-d(e.run(cmds, {upm, adv, gid: g, code, p: st.params, font: f}), x, asc)
    x += adv
  $(\#preview).innerHTML = """<svg viewBox="0 0 #{Math.max x, 1} #h"><path d="#{d.join ' '}"/></svg>"""

# 滑桿列: list = [{key, name, min, max, step, value, unit}], set: (key, value) ->
sliders = (root, list, set) ->
  root.innerHTML = ''
  for let s in list
    l = document.createElement \label
    l.className = \field
    l.innerHTML = "<span>#{s.name} <b></b></span><input type='range' min='#{s.min}' max='#{s.max}' step='#{s.step or 1}' value='#{s.value}'>"
    i = l.querySelector \input
    v = l.querySelector \b
    show = -> v.textContent = "#{i.value}#{s.unit or ''}"
    i.addEventListener \input, -> show!; set s.key, +i.value; preview!
    show!
    root.appendChild l

set-effect = (key) ->
  st.effect = key
  e = xfcraft.effects[key]
  st.params = xfcraft.defaults e
  sliders $(\#params), ([{key: k} <<< v for k, v of e.params]), (k, v) -> st.params[k] = v
  preview!

set-font = (buf, label) ->
  try
    st.font = xfcraft.open buf
  catch e => return say "Can't read this font: #{e.message}"
  st.label = label
  st.loc = {[a.tag, a.def] for a in st.font.axes}
  sliders $(\#axes), st.font.axes.map((a) -> {key: a.tag, name: a.tag, min: a.min, max: a.max, step: 1, value: a.def}), (k, v) -> st.loc[k] = v
  say "#{label}: #{st.font.count} glyphs#{if st.font.variable! => ', variable' else ''}"
  preview!

load-sample = ->
  fetch('assets/fonts/jost/Jost%5Bwght%5D.ttf').then(-> it.array-buffer!).then -> set-font it, 'Jost'

$(\#font-src).addEventListener \change, ->
  if @value == \upload => $(\#font-file).click! else load-sample!
$(\#font-file).addEventListener \change, ->
  if !(file = @files.0) => return
  file.array-buffer!then -> set-font it, file.name.replace(/\.\w+$/, '')
$(\#text).addEventListener \input, -> preview!

$(\#make).addEventListener \click, ->
  if !st.font or st.busy => return
  st.busy = true
  t0 = performance.now!
  text = $(\#text).value
  codes = if $(\#subset).checked => Array.from(new Set(Array.from(text).map((-> it.codePointAt 0)) ++ [32 til 127])) else null
  e = xfcraft.effects[st.effect]
  family = "Craft #{e.name} #{xfcraft.hash [st.label, st.effect, st.params, st.loc, codes].slice(0, 6)}"
  xfcraft.make do
    font: st.font, effect: st.effect, params: st.params, loc: st.loc, codes: codes
    name: {family, copyright: "Modified with @xlfont/craft ( #{e.name} )."}
    progress: (i, n) -> say "Making ... #{i} / #{n}"
  .then (r) ->
    ff = new FontFace family, r.buffer
    ff.load!then ->
      document.fonts.add ff
      $(\#try).style.fontFamily = "\"#family\""
      $(\#try).value = text
      $(\#result).hidden = false
      if st.url => URL.revokeObjectURL st.url
      st.url = URL.createObjectURL new Blob([r.buffer], {type: \font/ttf})
      $(\#download) <<< {href: st.url, download: family.replace(/\s+/g, '') + '.ttf'}
      say "Done: #{r.glyphs} glyphs, #{Math.round(r.size / 1024)} KB, #{((performance.now! - t0) / 1000).toFixed 1}s"
  .catch (e) -> console.warn e; say "Failed: #{e.message or e}"
  .finally -> st.busy = false

xfcraft.init {wasm: 'assets/lib/pathkit-wasm/main/bin/'} .then ->
  sel = $(\#effect)
  for k, e of xfcraft.effects
    opt = document.createElement \option
    opt <<< {value: k, textContent: e.name}
    sel.appendChild opt
  sel.addEventListener \change, -> set-effect @value
  st.effect = sel.value
  set-effect sel.value
  load-sample!
