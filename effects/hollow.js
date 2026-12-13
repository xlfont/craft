(function(){
  xfcraft.register({
    key: 'hollow',
    name: 'Hollow Outline',
    params: {
      width: {
        name: 'Line width',
        min: 5,
        max: 80,
        step: 1,
        value: 30,
        unit: '‰'
      },
      dash: {
        name: 'Dash',
        min: 0,
        max: 200,
        step: 1,
        value: 0,
        unit: '‰'
      }
    },
    run: function(cmds, arg$){
      var upm, p, L, a, ret;
      upm = arg$.upm, p = arg$.p;
      L = xfcraft.lib;
      a = L.toPkSimple(L.clean(cmds));
      if (p.dash) {
        a.dash(upm * p.dash / 1000, upm * p.dash / 1000, 0);
      }
      a.stroke({
        width: upm * p.width / 1000,
        join: L.PK.StrokeJoin.ROUND,
        cap: L.PK.StrokeCap.ROUND
      });
      a.simplify();
      ret = L.fromPk(a);
      L.free(a);
      return ret;
    }
  });
}).call(this);
