# 範例效果: Hollow Outline ( 空心描邊 ). 沿外框描一條線, 只留線本身. 需要 PathKit ( 描邊 ) 與 paper.js ( 合併重疊的輪廓 )
xfcraft.register do
  key: \hollow
  name: 'Hollow Outline'
  params:
    width: {name: 'Line width', min: 5, max: 80, step: 1, value: 30, unit: '‰'}
    dash: {name: 'Dash', min: 0, max: 200, step: 1, value: 0, unit: '‰'}
  # 先合併重疊的輪廓 ( 連筆手寫體 / & 等 ), 不然重疊處會多描出線. 虛線: 外框先改成虛線再描
  run: (cmds, {upm, p}) ->
    L = xfcraft.lib
    a = L.to-pk-simple L.clean(cmds)
    if p.dash => a.dash upm * p.dash / 1000, upm * p.dash / 1000, 0
    a.stroke {width: upm * p.width / 1000, join: L.PK.StrokeJoin.ROUND, cap: L.PK.StrokeCap.ROUND}
    a.simplify!
    ret = L.from-pk a
    L.free a
    ret
