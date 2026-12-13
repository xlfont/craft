(function(){
  xfcraft.register({
    key: 'pearl',
    name: 'Pearl Dots',
    params: {
      grid: {
        name: 'Grid',
        min: 8,
        max: 40,
        step: 1,
        value: 20
      },
      size: {
        name: 'Dot size',
        min: 30,
        max: 100,
        step: 1,
        value: 94,
        unit: '%'
      },
      cut: {
        name: 'Threshold',
        min: 10,
        max: 90,
        step: 1,
        value: 45,
        unit: '%'
      }
    },
    run: function(cmds, arg$){
      var upm, p, ref$, coverage, cutOf, circle, cell, cells, th, out, i$, len$, c, r, v;
      upm = arg$.upm, p = arg$.p;
      ref$ = xfcraft.lib, coverage = ref$.coverage, cutOf = ref$.cutOf, circle = ref$.circle;
      cell = upm / p.grid;
      cells = coverage(cmds, cell);
      th = cutOf(cells, p.cut / 100);
      out = [];
      for (i$ = 0, len$ = cells.length; i$ < len$; ++i$) {
        ref$ = cells[i$], c = ref$[0], r = ref$[1], v = ref$[2];
        if (v >= th) {
          out.push.apply(out, circle((c + 0.5) * cell, (r + 0.5) * cell, cell * p.size / 200));
        }
      }
      return out;
    }
  });
}).call(this);
