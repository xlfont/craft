(function(){
  var $, st, say, pathD, preview, sliders, setEffect, setFont, loadSample;
  $ = function(it){
    return document.querySelector(it);
  };
  st = {
    font: null,
    loc: {},
    params: {},
    effect: null,
    url: null
  };
  say = function(it){
    return $('#status').textContent = it || '';
  };
  pathD = function(cmds, x0, base){
    return cmds.map(function(c){
      var p;
      p = function(x, y){
        return (x0 + x).toFixed(1) + " " + (base - y).toFixed(1);
      };
      switch (c.type) {
      case 'M':
        return "M" + p(c.x, c.y);
      case 'L':
        return "L" + p(c.x, c.y);
      case 'Q':
        return "Q" + p(c.x1, c.y1) + " " + p(c.x, c.y);
      case 'C':
        return "C" + p(c.x1, c.y1) + " " + p(c.x2, c.y2) + " " + p(c.x, c.y);
      case 'Z':
        return "Z";
      }
    }).join('');
  };
  preview = function(){
    var f, e, upm, asc, h, x, d, i$, ref$, len$, ch, code, g, ref1$, cmds, adv;
    f = st.font;
    if (!f) {
      return;
    }
    e = xfcraft.effects[st.effect];
    upm = f.upm;
    asc = f.otf.ascender;
    h = asc - f.otf.descender;
    x = 0;
    d = [];
    for (i$ = 0, len$ = (ref$ = Array.from($('#text').value || ' ')).length; i$ < len$; ++i$) {
      ch = ref$[i$];
      code = ch.codePointAt(0);
      g = f.glyphOf(code);
      ref1$ = f.outline(g, st.loc), cmds = ref1$.cmds, adv = ref1$.adv;
      if (cmds.length) {
        d.push(pathD(e.run(cmds, {
          upm: upm,
          adv: adv,
          gid: g,
          code: code,
          p: st.params,
          font: f
        }), x, asc));
      }
      x += adv;
    }
    return $('#preview').innerHTML = "<svg viewBox=\"0 0 " + Math.max(x, 1) + " " + h + "\"><path d=\"" + d.join(' ') + "\"/></svg>";
  };
  sliders = function(root, list, set){
    var i$, len$, results$ = [];
    root.innerHTML = '';
    for (i$ = 0, len$ = list.length; i$ < len$; ++i$) {
      results$.push((fn$.call(this, list[i$])));
    }
    return results$;
    function fn$(s){
      var l, i, v, show;
      l = document.createElement('label');
      l.className = 'field';
      l.innerHTML = "<span>" + s.name + " <b></b></span><input type='range' min='" + s.min + "' max='" + s.max + "' step='" + (s.step || 1) + "' value='" + s.value + "'>";
      i = l.querySelector('input');
      v = l.querySelector('b');
      show = function(){
        return v.textContent = i.value + "" + (s.unit || '');
      };
      i.addEventListener('input', function(){
        show();
        set(s.key, +i.value);
        return preview();
      });
      show();
      return root.appendChild(l);
    }
  };
  setEffect = function(key){
    var e, k, v;
    st.effect = key;
    e = xfcraft.effects[key];
    st.params = xfcraft.defaults(e);
    sliders($('#params'), (function(){
      var ref$, results$ = [];
      for (k in ref$ = e.params) {
        v = ref$[k];
        results$.push(import$({
          key: k
        }, v));
      }
      return results$;
    }()), function(k, v){
      return st.params[k] = v;
    });
    return preview();
  };
  setFont = function(buf, label){
    var e, res$, i$, ref$, len$, a;
    try {
      st.font = xfcraft.open(buf);
    } catch (e$) {
      e = e$;
      return say("Can't read this font: " + e.message);
    }
    st.label = label;
    res$ = {};
    for (i$ = 0, len$ = (ref$ = st.font.axes).length; i$ < len$; ++i$) {
      a = ref$[i$];
      res$[a.tag] = a.def;
    }
    st.loc = res$;
    sliders($('#axes'), st.font.axes.map(function(a){
      return {
        key: a.tag,
        name: a.tag,
        min: a.min,
        max: a.max,
        step: 1,
        value: a.def
      };
    }), function(k, v){
      return st.loc[k] = v;
    });
    say(label + ": " + st.font.count + " glyphs" + (st.font.variable() ? ', variable' : ''));
    return preview();
  };
  loadSample = function(){
    return fetch('assets/fonts/jost/Jost%5Bwght%5D.ttf').then(function(it){
      return it.arrayBuffer();
    }).then(function(it){
      return setFont(it, 'Jost');
    });
  };
  $('#font-src').addEventListener('change', function(){
    if (this.value === 'upload') {
      return $('#font-file').click();
    } else {
      return loadSample();
    }
  });
  $('#font-file').addEventListener('change', function(){
    var file;
    if (!(file = this.files[0])) {
      return;
    }
    return file.arrayBuffer().then(function(it){
      return setFont(it, file.name.replace(/\.\w+$/, ''));
    });
  });
  $('#text').addEventListener('input', function(){
    return preview();
  });
  $('#make').addEventListener('click', function(){
    var t0, text, codes, e, family;
    if (!st.font || st.busy) {
      return;
    }
    st.busy = true;
    t0 = performance.now();
    text = $('#text').value;
    codes = $('#subset').checked ? Array.from(new Set(Array.from(text).map(function(it){
      return it.codePointAt(0);
    }).concat([32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126]))) : null;
    e = xfcraft.effects[st.effect];
    family = "Craft " + e.name + " " + xfcraft.hash([st.label, st.effect, st.params, st.loc, codes].slice(0, 6));
    return xfcraft.make({
      font: st.font,
      effect: st.effect,
      params: st.params,
      loc: st.loc,
      codes: codes,
      name: {
        family: family,
        copyright: "Modified with @xlfont/craft ( " + e.name + " )."
      },
      progress: function(i, n){
        return say("Making ... " + i + " / " + n);
      }
    }).then(function(r){
      var ff;
      ff = new FontFace(family, r.buffer);
      return ff.load().then(function(){
        var ref$;
        document.fonts.add(ff);
        $('#try').style.fontFamily = "\"" + family + "\"";
        $('#try').value = text;
        $('#result').hidden = false;
        if (st.url) {
          URL.revokeObjectURL(st.url);
        }
        st.url = URL.createObjectURL(new Blob([r.buffer], {
          type: 'font/ttf'
        }));
        ref$ = $('#download');
        ref$.href = st.url;
        ref$.download = family.replace(/\s+/g, '') + '.ttf';
        return say("Done: " + r.glyphs + " glyphs, " + Math.round(r.size / 1024) + " KB, " + ((performance.now() - t0) / 1000).toFixed(1) + "s");
      });
    })['catch'](function(e){
      console.warn(e);
      return say("Failed: " + (e.message || e));
    })['finally'](function(){
      return st.busy = false;
    });
  });
  xfcraft.init({
    wasm: 'assets/lib/pathkit-wasm/main/bin/'
  }).then(function(){
    var sel, k, ref$, e, opt;
    sel = $('#effect');
    for (k in ref$ = xfcraft.effects) {
      e = ref$[k];
      opt = document.createElement('option');
      opt.value = k;
      opt.textContent = e.name;
      sel.appendChild(opt);
    }
    sel.addEventListener('change', function(){
      return setEffect(this.value);
    });
    st.effect = sel.value;
    setEffect(sel.value);
    return loadSample();
  });
  function import$(obj, src){
    var own = {}.hasOwnProperty;
    for (var key in src) if (own.call(src, key)) obj[key] = src[key];
    return obj;
  }
}).call(this);
