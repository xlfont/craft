# 範例效果: Pearl Dots ( 珍珠點陣 ). 字形點陣化, 覆蓋率夠的格子換成圓點. 需要 canvas ( 瀏覽器 )
xfcraft.register do
  key: \pearl
  name: 'Pearl Dots'
  params:
    grid: {name: 'Grid', min: 8, max: 40, step: 1, value: 20}
    size: {name: 'Dot size', min: 30, max: 100, step: 1, value: 94, unit: '%'}
    cut: {name: 'Threshold', min: 10, max: 90, step: 1, value: 45, unit: '%'}
  # 格子大小以 em 的 1 / grid 計 ( 不同 upm 的字型看起來一樣 )
  run: (cmds, {upm, p}) ->
    {coverage, cut-of, circle} = xfcraft.lib
    cell = upm / p.grid
    cells = coverage cmds, cell
    th = cut-of cells, p.cut / 100
    out = []
    for [c, r, v] in cells when v >= th => out.push ...(circle (c + 0.5) * cell, (r + 0.5) * cell, cell * p.size / 200)
    out
