(function(){
  var Reader, Writer, parseSfnt, checksum, writeSfnt, parseLoca, parseGlyph, glyphPoints, contoursToCmds, cubicToQuads, cmdsToContours, encodeGlyph, parseFvar, parseAvar, normalize, parseGvar, readPoints, readDeltas, scalar, iup, glyphDeltas, parseVarStore, parseIndexMap, parseHvar, parseName, utf16, recordText, nameText, NAMEREPLACED, buildName, psName, buildCmap, gsubClosure, PK, pkReady, pkInit, toPk, fromPk, fixWinding, flatten, area, inside, reverse, free, toPkSimple, rect, circle, poly, star, bbox, pp, paperScope, cmdD, toPaper, fromPaper, MN, NB, mcanvas, mctx, drawMask, maskDiff, bbOf, stats, pickBest, OPS, bool, clean, uniteAll, stroke, translate, dilate, erode, ring, toPolys, clipHalf, lerp, clipBand, SS, canvas, ctx, covCache, coverage, cutOf, coverageRaw, rand, warp, reset, lib, DROP, tick, hash, opentypeLib, Font, effects, register, defaults, make, assemble, buildPost, skeleton, WEIGHTCHARS, weight, xfcraft;
  Reader = (function(){
    Reader.displayName = 'Reader';
    var prototype = Reader.prototype, constructor = Reader;
    function Reader(u8, pos){
      this.pos = pos != null ? pos : 0;
      this.u8 = u8;
      this.dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    }
    Reader.prototype.seek = function(p){
      this.pos = p;
      return this;
    };
    Reader.prototype.skip = function(n){
      this.pos += n;
      return this;
    };
    Reader.prototype.u8_ = function(){
      return this.dv.getUint8(this.pos++);
    };
    Reader.prototype.i8 = function(){
      return this.dv.getInt8(this.pos++);
    };
    Reader.prototype.u16 = function(){
      var v;
      v = this.dv.getUint16(this.pos);
      this.pos += 2;
      return v;
    };
    Reader.prototype.i16 = function(){
      var v;
      v = this.dv.getInt16(this.pos);
      this.pos += 2;
      return v;
    };
    Reader.prototype.u32 = function(){
      var v;
      v = this.dv.getUint32(this.pos);
      this.pos += 4;
      return v;
    };
    Reader.prototype.i32 = function(){
      var v;
      v = this.dv.getInt32(this.pos);
      this.pos += 4;
      return v;
    };
    Reader.prototype.f2dot14 = function(){
      return this.i16() / 16384;
    };
    Reader.prototype.fixed = function(){
      return this.i32() / 65536;
    };
    Reader.prototype.tag = function(){
      return String.fromCharCode(this.u8[this.pos++], this.u8[this.pos++], this.u8[this.pos++], this.u8[this.pos++]);
    };
    return Reader;
  }());
  Writer = (function(){
    Writer.displayName = 'Writer';
    var prototype = Writer.prototype, constructor = Writer;
    function Writer(){
      this.u8 = new Uint8Array(1024);
      this.dv = new DataView(this.u8.buffer);
      this.pos = 0;
    }
    Writer.prototype.grow = function(n){
      var size, u8;
      if (this.pos + n <= this.u8.length) {
        return;
      }
      size = this.u8.length;
      while (size < this.pos + n) {
        size *= 2;
      }
      u8 = new Uint8Array(size);
      u8.set(this.u8);
      this.u8 = u8;
      return this.dv = new DataView(u8.buffer);
    };
    Writer.prototype.u8_ = function(v){
      this.grow(1);
      this.dv.setUint8(this.pos++, v);
      return this;
    };
    Writer.prototype.i8 = function(v){
      this.grow(1);
      this.dv.setInt8(this.pos++, v);
      return this;
    };
    Writer.prototype.u16 = function(v){
      this.grow(2);
      this.dv.setUint16(this.pos, v);
      this.pos += 2;
      return this;
    };
    Writer.prototype.i16 = function(v){
      this.grow(2);
      this.dv.setInt16(this.pos, v);
      this.pos += 2;
      return this;
    };
    Writer.prototype.u32 = function(v){
      this.grow(4);
      this.dv.setUint32(this.pos, v >>> 0);
      this.pos += 4;
      return this;
    };
    Writer.prototype.i32 = function(v){
      this.grow(4);
      this.dv.setInt32(this.pos, v);
      this.pos += 4;
      return this;
    };
    Writer.prototype.tag = function(s){
      var i$, i, results$ = [];
      for (i$ = 0; i$ < 4; ++i$) {
        i = i$;
        results$.push(this.u8_(s.charCodeAt(i) || 32));
      }
      return results$;
    };
    Writer.prototype.bytes = function(b){
      this.grow(b.length);
      this.u8.set(b, this.pos);
      this.pos += b.length;
      return this;
    };
    Writer.prototype.pad = function(n){
      var results$ = [];
      n == null && (n = 4);
      while (this.pos % n) {
        results$.push(this.u8_(0));
      }
      return results$;
    };
    Writer.prototype.done = function(){
      return this.u8.slice(0, this.pos);
    };
    return Writer;
  }());
  parseSfnt = function(buf){
    var u8, r, version, n, tables, i$, i, tag, ofs, len;
    u8 = buf instanceof Uint8Array
      ? new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
      : new Uint8Array(buf);
    r = new Reader(u8);
    version = r.u32();
    if (version === 0x774F4646 || version === 0x774F4632) {
      throw new Error("woff / woff2 is not supported here, convert it to ttf / otf first");
    }
    if (version === 0x74746366) {
      throw new Error("font collections ( ttc ) are not supported");
    }
    if (version !== 0x00010000 && version !== 0x4F54544F && version !== 0x74727565) {
      throw new Error("not a TrueType / OpenType font");
    }
    n = r.u16();
    r.skip(6);
    tables = {};
    for (i$ = 0; i$ < n; ++i$) {
      i = i$;
      tag = r.tag();
      r.skip(4);
      ofs = r.u32();
      len = r.u32();
      tables[tag] = u8.subarray(ofs, ofs + len);
    }
    return {
      version: version,
      tables: tables
    };
  };
  checksum = function(u8){
    var s, n, i, v, i$, k;
    s = 0;
    n = u8.length;
    i = 0;
    while (i + 4 <= n) {
      s = s + (u8[i] << 24 | u8[i + 1] << 16 | u8[i + 2] << 8 | u8[i + 3]) >>> 0;
      i += 4;
    }
    if (i < n) {
      v = 0;
      for (i$ = 0; i$ < 4; ++i$) {
        k = i$;
        v = v << 8 | (i + k < n ? u8[i + k] : 0);
      }
      s = s + (v >>> 0) >>> 0;
    }
    return s;
  };
  writeSfnt = function(arg$){
    var version, tables, tags, n, p, e, w, h, ref$, ofs, i$, len$, tag, t, out, adj, hoff, hp;
    version = arg$.version, tables = arg$.tables;
    tags = Object.keys(tables).sort();
    n = tags.length;
    p = 1;
    e = 0;
    while (p * 2 <= n) {
      p *= 2;
      e++;
    }
    w = new Writer();
    w.u32(version);
    w.u16(n);
    w.u16(p * 16);
    w.u16(e);
    w.u16(n * 16 - p * 16);
    if (tables.head) {
      h = tables.head.slice();
      h.set([0, 0, 0, 0], 8);
      tables = (ref$ = import$({}, tables), ref$.head = h, ref$);
    }
    ofs = 12 + n * 16;
    for (i$ = 0, len$ = tags.length; i$ < len$; ++i$) {
      tag = tags[i$];
      t = tables[tag];
      w.tag(tag);
      w.u32(checksum(t));
      w.u32(ofs);
      w.u32(t.length);
      ofs += t.length + 3 & -4;
    }
    for (i$ = 0, len$ = tags.length; i$ < len$; ++i$) {
      tag = tags[i$];
      w.bytes(tables[tag]);
      w.pad(4);
    }
    out = w.done();
    if (tables.head) {
      adj = 0xB1B0AFBA - checksum(out) >>> 0;
      hoff = 12 + tags.indexOf('head') * 16;
      hp = new DataView(out.buffer).getUint32(hoff + 8);
      new DataView(out.buffer).setUint32(hp + 8, adj);
    }
    return out.buffer;
  };
  parseLoca = function(loca, n, long){
    var r, ret, i$, i;
    r = new Reader(loca);
    ret = new Uint32Array(n + 1);
    for (i$ = 0; i$ <= n; ++i$) {
      i = i$;
      ret[i] = long
        ? r.u32()
        : r.u16() * 2;
    }
    return ret;
  };
  parseGlyph = function(u8){
    var r, nc, ends, res$, i$, i, np, flags, f, to$, k, xs, v, len$, d, ys, contours, s, e, comps, gid, ref$, a1, a2, m, xy;
    if (!u8 || u8.length < 10) {
      return null;
    }
    r = new Reader(u8);
    nc = r.i16();
    r.skip(8);
    if (nc >= 0) {
      res$ = [];
      for (i$ = 0; i$ < nc; ++i$) {
        i = i$;
        res$.push(r.u16());
      }
      ends = res$;
      np = nc ? ends[nc - 1] + 1 : 0;
      r.skip(r.u16());
      flags = [];
      while (flags.length < np) {
        f = r.u8_();
        flags.push(f);
        if (f & 8) {
          for (i$ = 0, to$ = r.u8_(); i$ < to$; ++i$) {
            k = i$;
            flags.push(f);
          }
        }
      }
      xs = [];
      v = 0;
      for (i$ = 0, len$ = flags.length; i$ < len$; ++i$) {
        f = flags[i$];
        if (f & 2) {
          d = r.u8_();
          v += f & 16
            ? d
            : -d;
        } else if (!(f & 16)) {
          v += r.i16();
        }
        xs.push(v);
      }
      ys = [];
      v = 0;
      for (i$ = 0, len$ = flags.length; i$ < len$; ++i$) {
        f = flags[i$];
        if (f & 4) {
          d = r.u8_();
          v += f & 32
            ? d
            : -d;
        } else if (!(f & 32)) {
          v += r.i16();
        }
        ys.push(v);
      }
      contours = [];
      s = 0;
      for (i$ = 0, len$ = ends.length; i$ < len$; ++i$) {
        e = ends[i$];
        contours.push((fn$()));
        s = e + 1;
      }
      return {
        contours: contours
      };
    }
    comps = [];
    for (;;) {
      flags = r.u16();
      gid = r.u16();
      ref$ = (fn1$()), a1 = ref$[0], a2 = ref$[1];
      m = [1, 0, 0, 1];
      if (flags & 8) {
        s = r.f2dot14();
        m = [s, 0, 0, s];
      } else if (flags & 0x40) {
        m = [r.f2dot14(), 0, 0, r.f2dot14()];
      } else if (flags & 0x80) {
        m = [r.f2dot14(), r.f2dot14(), r.f2dot14(), r.f2dot14()];
      }
      xy = !!(flags & 2);
      comps.push({
        gid: gid,
        dx: xy ? a1 : 0,
        dy: xy ? a2 : 0,
        m: m,
        xy: xy,
        flags: flags
      });
      if (!(flags & 0x20)) {
        break;
      }
    }
    return {
      comps: comps
    };
    function fn$(){
      var i$, to$, results$ = [];
      for (i$ = s, to$ = e; i$ <= to$; ++i$) {
        i = i$;
        results$.push([xs[i], ys[i], flags[i] & 1]);
      }
      return results$;
    }
    function fn1$(){
      switch (false) {
      case !(flags & 1 && flags & 2):
        return [r.i16(), r.i16()];
      case !(flags & 1):
        return [r.u16(), r.u16()];
      case !(flags & 2):
        return [r.i8(), r.i8()];
      default:
        return [r.u8_(), r.u8_()];
      }
    }
  };
  glyphPoints = function(g){
    if (!g) {
      return 0;
    } else if (g.contours) {
      return g.contours.reduce(function(a, c){
        return a + c.length;
      }, 0);
    } else {
      return g.comps.length;
    }
  };
  contoursToCmds = function(contours){
    var out, i$, len$, c, n, s, start, seq, res$, j$, k, ctrl, len1$, p;
    out = [];
    for (i$ = 0, len$ = contours.length; i$ < len$; ++i$) {
      c = contours[i$];
      if (c.length) {
        n = c.length;
        s = (fn$()).find(fn1$);
        if (s != null) {
          start = c[s];
          res$ = [];
          for (j$ = 1; j$ <= n; ++j$) {
            k = j$;
            res$.push(c[(s + k) % n]);
          }
          seq = res$;
        } else {
          start = [(c[n - 1][0] + c[0][0]) / 2, (c[n - 1][1] + c[0][1]) / 2, 1];
          seq = c.concat([start]);
        }
        out.push({
          type: 'M',
          x: start[0],
          y: start[1]
        });
        ctrl = null;
        for (j$ = 0, len1$ = seq.length; j$ < len1$; ++j$) {
          p = seq[j$];
          if (p[2]) {
            if (ctrl) {
              out.push({
                type: 'Q',
                x1: ctrl[0],
                y1: ctrl[1],
                x: p[0],
                y: p[1]
              });
              ctrl = null;
            } else {
              out.push({
                type: 'L',
                x: p[0],
                y: p[1]
              });
            }
          } else {
            if (ctrl) {
              out.push({
                type: 'Q',
                x1: ctrl[0],
                y1: ctrl[1],
                x: (ctrl[0] + p[0]) / 2,
                y: (ctrl[1] + p[1]) / 2
              });
            }
            ctrl = p;
          }
        }
        if (ctrl) {
          out.push({
            type: 'Q',
            x1: ctrl[0],
            y1: ctrl[1],
            x: start[0],
            y: start[1]
          });
        }
        out.push({
          type: 'Z'
        });
      }
    }
    return out;
    function fn$(){
      var i$, to$, results$ = [];
      for (i$ = 0, to$ = n; i$ < to$; ++i$) {
        results$.push(i$);
      }
      return results$;
    }
    function fn1$(it){
      return c[it][2];
    }
  };
  cubicToQuads = function(x0, y0, c, tol){
    var ex, ey, err, n, pt, dv, ret, i$, i, ref$, t0, t1, dt, a, b, da, db, c1, c2, q;
    ex = c.x - 3 * c.x2 + 3 * c.x1 - x0;
    ey = c.y - 3 * c.y2 + 3 * c.y1 - y0;
    err = Math.hypot(ex, ey) * Math.sqrt(3) / 36;
    n = Math.min(16, Math.max(1, Math.ceil(Math.cbrt(err / tol))));
    pt = function(t){
      var u;
      u = 1 - t;
      return [u * u * u * x0 + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x, u * u * u * y0 + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y];
    };
    dv = function(t){
      var u;
      u = 1 - t;
      return [3 * u * u * (c.x1 - x0) + 6 * u * t * (c.x2 - c.x1) + 3 * t * t * (c.x - c.x2), 3 * u * u * (c.y1 - y0) + 6 * u * t * (c.y2 - c.y1) + 3 * t * t * (c.y - c.y2)];
    };
    ret = [];
    for (i$ = 0; i$ < n; ++i$) {
      i = i$;
      ref$ = [i / n, (i + 1) / n], t0 = ref$[0], t1 = ref$[1];
      dt = (t1 - t0) / 3;
      ref$ = [pt(t0), pt(t1)], a = ref$[0], b = ref$[1];
      ref$ = [dv(t0), dv(t1)], da = ref$[0], db = ref$[1];
      c1 = [a[0] + da[0] * dt, a[1] + da[1] * dt];
      c2 = [b[0] - db[0] * dt, b[1] - db[1] * dt];
      q = [(3 * (c1[0] + c2[0]) - a[0] - b[0]) / 4, (3 * (c1[1] + c2[1]) - a[1] - b[1]) / 4];
      ret.push([q, b]);
    }
    return ret;
  };
  cmdsToContours = function(cmds, tol){
    var contours, cur, ref$, x, y, add, close, i$, len$, c, j$, len1$, ref1$, q, b;
    tol == null && (tol = 1);
    contours = [];
    cur = null;
    ref$ = [0, 0], x = ref$[0], y = ref$[1];
    add = function(px, py, onc){
      var p, q;
      p = [Math.round(px), Math.round(py), onc];
      q = cur[cur.length - 1];
      if (q && q[0] === p[0] && q[1] === p[1] && q[2] === p[2]) {
        return;
      }
      return cur.push(p);
    };
    close = function(){
      var l;
      if (!cur) {
        return;
      }
      while (cur.length > 1 && (l = cur[cur.length - 1]) && l[0] === cur[0][0] && l[1] === cur[0][1] && l[2] === cur[0][2]) {
        cur.pop();
      }
      if (cur.length >= 3) {
        contours.push(cur);
      }
      return cur = null;
    };
    for (i$ = 0, len$ = cmds.length; i$ < len$; ++i$) {
      c = cmds[i$];
      switch (c.type) {
      case 'M':
        close();
        cur = [];
        add(c.x, c.y, 1);
        break;
      case 'L':
        cur == null && (cur = [[Math.round(x), Math.round(y), 1]]);
        add(c.x, c.y, 1);
        break;
      case 'Q':
        cur == null && (cur = [[Math.round(x), Math.round(y), 1]]);
        add(c.x1, c.y1, 0);
        add(c.x, c.y, 1);
        break;
      case 'C':
        cur == null && (cur = [[Math.round(x), Math.round(y), 1]]);
        for (j$ = 0, len1$ = (ref$ = cubicToQuads(x, y, c, tol)).length; j$ < len1$; ++j$) {
          ref1$ = ref$[j$], q = ref1$[0], b = ref1$[1];
          add(q[0], q[1], 0);
          add(b[0], b[1], 1);
        }
        break;
      case 'Z':
        close();
      }
      if (c.x != null) {
        ref$ = [c.x, c.y], x = ref$[0], y = ref$[1];
      }
    }
    close();
    return contours;
  };
  encodeGlyph = function(contours){
    var pts, ref$, xs, ys, bbox, w, i$, len$, v, e, c, flags, dx, dy, px, py, p, f, x, y, i, k, n;
    if (!contours.length) {
      return {
        data: new Uint8Array(0),
        bbox: null,
        points: 0,
        contours: 0
      };
    }
    pts = (ref$ = []).concat.apply(ref$, contours);
    xs = pts.map(function(it){
      return it[0];
    });
    ys = pts.map(function(it){
      return it[1];
    });
    bbox = [Math.min.apply(Math, xs), Math.min.apply(Math, ys), Math.max.apply(Math, xs), Math.max.apply(Math, ys)];
    w = new Writer();
    w.i16(contours.length);
    for (i$ = 0, len$ = bbox.length; i$ < len$; ++i$) {
      v = bbox[i$];
      w.i16(v);
    }
    e = -1;
    for (i$ = 0, len$ = contours.length; i$ < len$; ++i$) {
      c = contours[i$];
      e += c.length;
      w.u16(e);
    }
    w.u16(0);
    flags = [];
    dx = [];
    dy = [];
    ref$ = [0, 0], px = ref$[0], py = ref$[1];
    for (i$ = 0, len$ = pts.length; i$ < len$; ++i$) {
      p = pts[i$];
      f = p[2] ? 1 : 0;
      ref$ = [p[0] - px, p[1] - py], x = ref$[0], y = ref$[1];
      ref$ = [p[0], p[1]], px = ref$[0], py = ref$[1];
      if (x === 0) {
        f = f | 16;
      } else if (-255 <= x && x <= 255) {
        f = f | 2;
        if (x > 0) {
          f = f | 16;
        }
        dx.push([1, Math.abs(x)]);
      } else {
        dx.push([2, x]);
      }
      if (y === 0) {
        f = f | 32;
      } else if (-255 <= y && y <= 255) {
        f = f | 4;
        if (y > 0) {
          f = f | 32;
        }
        dy.push([1, Math.abs(y)]);
      } else {
        dy.push([2, y]);
      }
      flags.push(f);
    }
    i = 0;
    while (i < flags.length) {
      f = flags[i];
      k = 1;
      while (i + k < flags.length && flags[i + k] === f && k < 256) {
        k++;
      }
      if (k > 1) {
        w.u8_(f | 8);
        w.u8_(k - 1);
      } else {
        w.u8_(f);
      }
      i += k;
    }
    for (i$ = 0, len$ = dx.length; i$ < len$; ++i$) {
      ref$ = dx[i$], n = ref$[0], v = ref$[1];
      if (n === 1) {
        w.u8_(v);
      } else {
        w.i16(v);
      }
    }
    for (i$ = 0, len$ = dy.length; i$ < len$; ++i$) {
      ref$ = dy[i$], n = ref$[0], v = ref$[1];
      if (n === 1) {
        w.u8_(v);
      } else {
        w.i16(v);
      }
    }
    w.pad(4);
    return {
      data: w.done(),
      bbox: bbox,
      points: pts.length,
      contours: contours.length
    };
  };
  parseFvar = function(u8){
    var r, ofs, n, size, ni, isize, axes, res$, i$, i, instances, name, a;
    r = new Reader(u8);
    r.skip(4);
    ofs = r.u16();
    r.skip(2);
    n = r.u16();
    size = r.u16();
    ni = r.u16();
    isize = r.u16();
    res$ = [];
    for (i$ = 0; i$ < n; ++i$) {
      i = i$;
      r.seek(ofs + i * size);
      res$.push({
        tag: r.tag(),
        min: r.fixed(),
        def: r.fixed(),
        max: r.fixed(),
        flags: r.u16(),
        name: r.u16()
      });
    }
    axes = res$;
    res$ = [];
    for (i$ = 0; i$ < ni; ++i$) {
      i = i$;
      r.seek(ofs + n * size + i * isize);
      name = r.u16();
      r.skip(2);
      res$.push({
        name: name,
        coords: (fn$())
      });
    }
    instances = res$;
    return {
      axes: axes,
      instances: instances
    };
    function fn$(){
      var i$, ref$, len$, resultObj$ = {};
      for (i$ = 0, len$ = (ref$ = axes).length; i$ < len$; ++i$) {
        a = ref$[i$];
        resultObj$[a.tag] = r.fixed();
      }
      return resultObj$;
    }
  };
  parseAvar = function(u8, n){
    var r, i$, i, m, res$, j$, to$, k, results$ = [];
    r = new Reader(u8);
    r.skip(8);
    for (i$ = 0; i$ < n; ++i$) {
      i = i$;
      res$ = [];
      for (j$ = 0, to$ = r.u16(); j$ < to$; ++j$) {
        k = j$;
        res$.push([r.f2dot14(), r.f2dot14()]);
      }
      m = res$;
      results$.push(m);
    }
    return results$;
  };
  normalize = function(axes, avar, loc){
    loc == null && (loc = {});
    return axes.map(function(a, i){
      var v, n, m, i$, to$, k, ref$, a0, b0, a1, b1;
      v = loc[a.tag] != null
        ? Math.min(a.max, Math.max(a.min, +loc[a.tag]))
        : a.def;
      n = v < a.def
        ? a.def === a.min
          ? 0
          : -(a.def - v) / (a.def - a.min)
        : v > a.def ? a.max === a.def
          ? 0
          : (v - a.def) / (a.max - a.def) : 0;
      if (avar && (m = avar[i]) && m.length) {
        for (i$ = 1, to$ = m.length; i$ < to$; ++i$) {
          k = i$;
          if (n <= m[k][0]) {
            ref$ = m[k - 1], a0 = ref$[0], b0 = ref$[1];
            ref$ = m[k], a1 = ref$[0], b1 = ref$[1];
            n = a1 === a0
              ? b1
              : b0 + (n - a0) * (b1 - b0) / (a1 - a0);
            break;
          }
        }
      }
      return n;
    });
  };
  parseGvar = function(u8){
    var r, na, ns, soff, ng, flags, doff, offs, res$, i$, i, shared, lresult$, j$, k;
    r = new Reader(u8);
    r.skip(4);
    na = r.u16();
    ns = r.u16();
    soff = r.u32();
    ng = r.u16();
    flags = r.u16();
    doff = r.u32();
    res$ = [];
    for (i$ = 0; i$ <= ng; ++i$) {
      i = i$;
      if (flags & 1) {
        res$.push(r.u32());
      } else {
        res$.push(r.u16() * 2);
      }
    }
    offs = res$;
    r.seek(soff);
    res$ = [];
    for (i$ = 0; i$ < ns; ++i$) {
      i = i$;
      lresult$ = [];
      for (j$ = 0; j$ < na; ++j$) {
        k = j$;
        lresult$.push(r.f2dot14());
      }
      res$.push(lresult$);
    }
    shared = res$;
    return {
      u8: u8,
      na: na,
      shared: shared,
      doff: doff,
      offs: offs
    };
  };
  readPoints = function(r){
    var n, pts, v, c, k, i$, i;
    n = r.u8_();
    if (n === 0) {
      return null;
    }
    if (n & 0x80) {
      n = (n & 0x7F) << 8 | r.u8_();
    }
    pts = [];
    v = 0;
    while (pts.length < n) {
      c = r.u8_();
      k = (c & 0x7F) + 1;
      for (i$ = 0; i$ < k; ++i$) {
        i = i$;
        v += c & 0x80
          ? r.u16()
          : r.u8_();
        pts.push(v);
      }
    }
    return pts;
  };
  readDeltas = function(r, n){
    var ret, c, k, i$, i;
    ret = [];
    while (ret.length < n) {
      c = r.u8_();
      k = (c & 0x3F) + 1;
      for (i$ = 0; i$ < k; ++i$) {
        i = i$;
        ret.push(c & 0x80
          ? 0
          : c & 0x40
            ? r.i16()
            : r.i8());
      }
    }
    return ret;
  };
  scalar = function(coords, peak, start, end){
    var s, i$, len$, i, p, c, ref$, a, b;
    s = 1;
    for (i$ = 0, len$ = peak.length; i$ < len$; ++i$) {
      i = i$;
      p = peak[i$];
      c = coords[i];
      if (p === 0) {
        continue;
      }
      if (c === 0) {
        return 0;
      }
      if (start) {
        ref$ = [start[i], end[i]], a = ref$[0], b = ref$[1];
        if (a > p || p > b || (a < 0 && b > 0 && p !== 0)) {
          continue;
        }
        if (c < a || c > b) {
          return 0;
        }
        s *= c === p
          ? 1
          : c < p
            ? (c - a) / (p - a)
            : (b - c) / (b - p);
      } else {
        if (c < Math.min(0, p) || c > Math.max(0, p)) {
          return 0;
        }
        s *= c / p;
      }
    }
    return s;
  };
  iup = function(pts, dx, dy, has, ends){
    var s, i$, len$, e, idx, res$, j$, i, ref$, len1$, ref1$, d, k, k$, len2$, m, j, j2, p1, p2, v, d1, d2, results$ = [];
    s = 0;
    for (i$ = 0, len$ = ends.length; i$ < len$; ++i$) {
      e = ends[i$];
      res$ = [];
      for (j$ = s; j$ <= e; ++j$) {
        i = j$;
        if (has[i]) {
          res$.push(i);
        }
      }
      idx = res$;
      if (idx.length && idx.length < e - s + 1) {
        for (j$ = 0, len1$ = (ref$ = [[dx, 0], [dy, 1]]).length; j$ < len1$; ++j$) {
          ref1$ = ref$[j$], d = ref1$[0], k = ref1$[1];
          for (k$ = 0, len2$ = idx.length; k$ < len2$; ++k$) {
            m = k$;
            j = idx[k$];
            j2 = idx[(m + 1) % idx.length];
            i = j;
            for (;;) {
              i = i === e
                ? s
                : i + 1;
              if (i === j2) {
                break;
              }
              ref1$ = [pts[j][k], pts[j2][k], pts[i][k]], p1 = ref1$[0], p2 = ref1$[1], v = ref1$[2];
              ref1$ = [d[j], d[j2]], d1 = ref1$[0], d2 = ref1$[1];
              d[i] = p1 === p2
                ? d1 === d2 ? d1 : 0
                : v <= Math.min(p1, p2)
                  ? p1 < p2 ? d1 : d2
                  : v >= Math.max(p1, p2)
                    ? p1 > p2 ? d1 : d2
                    : d1 + (v - p1) * (d2 - d1) / (p2 - p1);
            }
          }
        }
      }
      results$.push(s = e + 1);
    }
    return results$;
  };
  glyphDeltas = function(gv, gid, coords, pts, ends){
    var n, dx, dy, ref$, a, b, r, base, cnt, dpos, heads, res$, i$, to$, i, size, idx, peak, k, start, end, d, sharedPts, len$, h, next, s, ps, m, xs, ys, j$, tx, ty, has, len1$, p;
    n = pts.length;
    dx = new Float64Array(n);
    dy = new Float64Array(n);
    ref$ = [gv.offs[gid], gv.offs[gid + 1]], a = ref$[0], b = ref$[1];
    if (b <= a) {
      return [dx, dy];
    }
    r = new Reader(gv.u8, gv.doff + a);
    base = r.pos;
    cnt = r.u16();
    dpos = base + r.u16();
    res$ = [];
    for (i$ = 0, to$ = cnt & 0x0FFF; i$ < to$; ++i$) {
      i = i$;
      size = r.u16();
      idx = r.u16();
      peak = idx & 0x8000
        ? (fn$())
        : gv.shared[idx & 0x0FFF];
      ref$ = idx & 0x4000
        ? [(fn1$()), (fn2$())]
        : [null, null], start = ref$[0], end = ref$[1];
      res$.push({
        size: size,
        priv: !!(idx & 0x2000),
        peak: peak,
        start: start,
        end: end
      });
    }
    heads = res$;
    d = new Reader(gv.u8, dpos);
    sharedPts = cnt & 0x8000 ? readPoints(d) : null;
    for (i$ = 0, len$ = heads.length; i$ < len$; ++i$) {
      h = heads[i$];
      next = d.pos + h.size;
      s = scalar(coords, h.peak, h.start, h.end);
      if (s !== 0) {
        ps = h.priv ? readPoints(d) : sharedPts;
        m = ps ? ps.length : n;
        xs = readDeltas(d, m);
        ys = readDeltas(d, m);
        if (!ps) {
          for (j$ = 0; j$ < n; ++j$) {
            i = j$;
            dx[i] += xs[i] * s;
            dy[i] += ys[i] * s;
          }
        } else {
          tx = new Float64Array(n);
          ty = new Float64Array(n);
          has = new Uint8Array(n);
          for (j$ = 0, len1$ = ps.length; j$ < len1$; ++j$) {
            i = j$;
            p = ps[j$];
            if (p < n) {
              tx[p] = xs[i];
              ty[p] = ys[i];
              has[p] = 1;
            }
          }
          if (ends) {
            iup(pts, tx, ty, has, ends);
          }
          for (j$ = 0; j$ < n; ++j$) {
            i = j$;
            dx[i] += tx[i] * s;
            dy[i] += ty[i] * s;
          }
        }
      }
      d.seek(next);
    }
    return [dx, dy];
    function fn$(){
      var i$, to$, results$ = [];
      for (i$ = 0, to$ = gv.na; i$ < to$; ++i$) {
        k = i$;
        results$.push(r.f2dot14());
      }
      return results$;
    }
    function fn1$(){
      var i$, to$, results$ = [];
      for (i$ = 0, to$ = gv.na; i$ < to$; ++i$) {
        k = i$;
        results$.push(r.f2dot14());
      }
      return results$;
    }
    function fn2$(){
      var i$, to$, results$ = [];
      for (i$ = 0, to$ = gv.na; i$ < to$; ++i$) {
        k = i$;
        results$.push(r.f2dot14());
      }
      return results$;
    }
  };
  parseVarStore = function(u8, ofs){
    var r, roff, n, doffs, res$, i$, i, na, nr, regions, lresult$, j$, k, data, weight;
    r = new Reader(u8, ofs);
    r.skip(2);
    roff = r.u32();
    n = r.u16();
    res$ = [];
    for (i$ = 0; i$ < n; ++i$) {
      i = i$;
      res$.push(r.u32());
    }
    doffs = res$;
    r.seek(ofs + roff);
    na = r.u16();
    nr = r.u16();
    res$ = [];
    for (i$ = 0; i$ < nr; ++i$) {
      i = i$;
      lresult$ = [];
      for (j$ = 0; j$ < na; ++j$) {
        k = j$;
        lresult$.push([r.f2dot14(), r.f2dot14(), r.f2dot14()]);
      }
      res$.push(lresult$);
    }
    regions = res$;
    data = doffs.map(function(o){
      var d, cnt, wc, long, ri, res$, i$, to$, i, rows, lresult$, j$, k;
      d = new Reader(u8, ofs + o);
      cnt = d.u16();
      wc = d.u16();
      long = !!(wc & 0x8000);
      wc = wc & 0x7FFF;
      res$ = [];
      for (i$ = 0, to$ = d.u16(); i$ < to$; ++i$) {
        i = i$;
        res$.push(d.u16());
      }
      ri = res$;
      res$ = [];
      for (i$ = 0; i$ < cnt; ++i$) {
        i = i$;
        lresult$ = [];
        for (j$ = 0, to$ = ri.length; j$ < to$; ++j$) {
          k = j$;
          if (k < wc) {
            if (long) {
              lresult$.push(d.i32());
            } else {
              lresult$.push(d.i16());
            }
          } else {
            if (long) {
              lresult$.push(d.i16());
            } else {
              lresult$.push(d.i8());
            }
          }
        }
        res$.push(lresult$);
      }
      rows = res$;
      return {
        ri: ri,
        rows: rows
      };
    });
    weight = function(reg, coords){
      var s, i$, len$, i, ref$, a, p, b, c;
      s = 1;
      for (i$ = 0, len$ = reg.length; i$ < len$; ++i$) {
        i = i$;
        ref$ = reg[i$], a = ref$[0], p = ref$[1], b = ref$[2];
        c = coords[i] || 0;
        if (p === 0 || a > p || p > b || (a < 0 && b > 0)) {
          continue;
        }
        if (c < a || c > b) {
          return 0;
        }
        s *= c === p
          ? 1
          : c < p
            ? (c - a) / (p - a)
            : (b - c) / (b - p);
      }
      return s;
    };
    return function(outer, inner, coords){
      var d, row, v, i$, ref$, len$, k, ri;
      d = data[outer];
      if (!d || !(row = d.rows[inner])) {
        return 0;
      }
      v = 0;
      for (i$ = 0, len$ = (ref$ = d.ri).length; i$ < len$; ++i$) {
        k = i$;
        ri = ref$[i$];
        if (row[k]) {
          v += row[k] * weight(regions[ri], coords);
        }
      }
      return v;
    };
  };
  parseIndexMap = function(u8, ofs){
    var r, fmt, ef, n, size, bits, map, res$, i$, i, v, j$, k;
    r = new Reader(u8, ofs);
    fmt = r.u8_();
    ef = r.u8_();
    n = fmt === 0
      ? r.u16()
      : r.u32();
    size = ((ef & 0x30) >> 4) + 1;
    bits = (ef & 0x0F) + 1;
    res$ = [];
    for (i$ = 0; i$ < n; ++i$) {
      i = i$;
      v = 0;
      for (j$ = 0; j$ < size; ++j$) {
        k = j$;
        v = v * 256 + r.u8_();
      }
      res$.push([Math.floor(v / Math.pow(2, bits)), v % Math.pow(2, bits)]);
    }
    map = res$;
    return function(gid){
      if (!map.length) {
        return [0, gid];
      } else {
        return map[Math.min(gid, map.length - 1)];
      }
    };
  };
  parseHvar = function(u8){
    var r, so, mo, store, idx;
    r = new Reader(u8);
    r.skip(4);
    so = r.u32();
    mo = r.u32();
    store = parseVarStore(u8, so);
    idx = mo
      ? parseIndexMap(u8, mo)
      : function(gid){
        return [0, gid];
      };
    return function(gid, coords){
      var ref$, o, i;
      ref$ = idx(gid), o = ref$[0], i = ref$[1];
      return store(o, i, coords);
    };
  };
  parseName = function(u8){
    var r, n, soff, i$, i, ref$, platform, encoding, language, id, len, ofs, results$ = [];
    r = new Reader(u8);
    r.skip(2);
    n = r.u16();
    soff = r.u16();
    for (i$ = 0; i$ < n; ++i$) {
      i = i$;
      ref$ = [r.u16(), r.u16(), r.u16(), r.u16(), r.u16(), r.u16()], platform = ref$[0], encoding = ref$[1], language = ref$[2], id = ref$[3], len = ref$[4], ofs = ref$[5];
      results$.push({
        platform: platform,
        encoding: encoding,
        language: language,
        id: id,
        bytes: u8.slice(soff + ofs, soff + ofs + len)
      });
    }
    return results$;
  };
  utf16 = function(s){
    var w, i$, to$, i;
    w = new Writer();
    for (i$ = 0, to$ = s.length; i$ < to$; ++i$) {
      i = i$;
      w.u16(s.charCodeAt(i));
    }
    return w.done();
  };
  recordText = function(rec){
    var b, i;
    b = rec.bytes;
    if (rec.platform === 1) {
      return String.fromCharCode.apply(String, b);
    }
    return (function(){
      var i$, to$, results$ = [];
      for (i$ = 0, to$ = b.length - 1; i$ < to$; i$ += 2) {
        i = i$;
        results$.push(String.fromCharCode(b[i] << 8 | b[i + 1]));
      }
      return results$;
    }()).join('');
  };
  nameText = function(recs, id){
    var list, r;
    list = recs.filter(function(it){
      return it.id === id;
    });
    r = list.find(function(it){
      return it.platform === 3 && it.language === 0x409;
    }) || list.find(function(it){
      return it.platform === 3;
    }) || list.find(function(it){
      return it.platform === 0;
    }) || list.find(function(it){
      return it.platform === 1;
    });
    if (r) {
      return recordText(r);
    } else {
      return '';
    }
  };
  NAMEREPLACED = [1, 2, 3, 4, 6, 16, 17, 18, 21, 22, 25];
  buildName = function(recs, set){
    var keep, add, res$, k, v, list, w, ofs, i$, len$, r;
    keep = recs.filter(function(r){
      return !in$(r.id, NAMEREPLACED) && set[r.id] == null;
    });
    res$ = [];
    for (k in set) {
      v = set[k];
      if (v) {
        res$.push({
          platform: 3,
          encoding: 1,
          language: 0x409,
          id: +k,
          bytes: utf16(v)
        });
      }
    }
    add = res$;
    list = (keep.concat(add)).sort(function(a, b){
      return a.platform - b.platform || a.encoding - b.encoding || a.language - b.language || a.id - b.id;
    });
    w = new Writer();
    w.u16(0);
    w.u16(list.length);
    w.u16(6 + list.length * 12);
    ofs = 0;
    for (i$ = 0, len$ = list.length; i$ < len$; ++i$) {
      r = list[i$];
      w.u16(r.platform);
      w.u16(r.encoding);
      w.u16(r.language);
      w.u16(r.id);
      w.u16(r.bytes.length);
      w.u16(ofs);
      ofs += r.bytes.length;
    }
    for (i$ = 0, len$ = list.length; i$ < len$; ++i$) {
      r = list[i$];
      w.bytes(r.bytes);
    }
    return w.done();
  };
  psName = function(s){
    return (s.replace(/[^\x21-\x7e]|[\[\](){}<>\/%]/g, '') || 'Untitled').slice(0, 63);
  };
  buildCmap = function(map){
    var codes, bmp, segs, i$, len$, c, g, s, n, p, e, f4, f12, groups, w, subs, off4, ref$, pl, en, k;
    codes = Object.keys(map).map(function(it){
      return +it;
    }).filter(function(it){
      return it >= 0 && it <= 0x10FFFF && map[it];
    }).sort(function(a, b){
      return a - b;
    });
    bmp = codes.filter((function(it){
      return it < 0x10000;
    }));
    segs = [];
    for (i$ = 0, len$ = bmp.length; i$ < len$; ++i$) {
      c = bmp[i$];
      g = map[c];
      s = segs[segs.length - 1];
      if (s && c === s.end + 1 && g - c === s.delta) {
        s.end = c;
      } else {
        segs.push({
          start: c,
          end: c,
          delta: g - c
        });
      }
    }
    segs.push({
      start: 0xFFFF,
      end: 0xFFFF,
      delta: 1
    });
    n = segs.length;
    p = 1;
    e = 0;
    while (p * 2 <= n) {
      p *= 2;
      e++;
    }
    f4 = new Writer();
    f4.u16(4);
    f4.u16(0);
    f4.u16(0);
    f4.u16(n * 2);
    f4.u16(p * 2);
    f4.u16(e);
    f4.u16(n * 2 - p * 2);
    for (i$ = 0, len$ = segs.length; i$ < len$; ++i$) {
      s = segs[i$];
      f4.u16(s.end);
    }
    f4.u16(0);
    for (i$ = 0, len$ = segs.length; i$ < len$; ++i$) {
      s = segs[i$];
      f4.u16(s.start);
    }
    for (i$ = 0, len$ = segs.length; i$ < len$; ++i$) {
      s = segs[i$];
      f4.u16(s.delta & 0xFFFF);
    }
    for (i$ = 0, len$ = segs.length; i$ < len$; ++i$) {
      s = segs[i$];
      f4.u16(0);
    }
    f4 = f4.done();
    new DataView(f4.buffer).setUint16(2, f4.length);
    f12 = null;
    if (codes.some((function(it){
      return it >= 0x10000;
    }))) {
      groups = [];
      for (i$ = 0, len$ = codes.length; i$ < len$; ++i$) {
        c = codes[i$];
        g = map[c];
        s = groups[groups.length - 1];
        if (s && c === s.end + 1 && g === s.gid + (c - s.start)) {
          s.end = c;
        } else {
          groups.push({
            start: c,
            end: c,
            gid: g
          });
        }
      }
      w = new Writer();
      w.u16(12);
      w.u16(0);
      w.u32(16 + groups.length * 12);
      w.u32(0);
      w.u32(groups.length);
      for (i$ = 0, len$ = groups.length; i$ < len$; ++i$) {
        s = groups[i$];
        w.u32(s.start);
        w.u32(s.end);
        w.u32(s.gid);
      }
      f12 = w.done();
    }
    subs = f12
      ? [[0, 3, 0], [0, 4, 1], [3, 1, 0], [3, 10, 1]]
      : [[0, 3, 0], [3, 1, 0]];
    w = new Writer();
    w.u16(0);
    w.u16(subs.length);
    off4 = 4 + subs.length * 8;
    for (i$ = 0, len$ = subs.length; i$ < len$; ++i$) {
      ref$ = subs[i$], pl = ref$[0], en = ref$[1], k = ref$[2];
      w.u16(pl);
      w.u16(en);
      w.u32(k ? off4 + f4.length : off4);
    }
    w.bytes(f4);
    if (f12) {
      w.bytes(f12);
    }
    return w.done();
  };
  gsubClosure = function(u8, gids){
    var set, r, lroot, coverage, subtables, nl, i$, ref$, i, len$, o, l, type, ns, j$, ref1$, len1$, so, ofs, t, x, before, s, f, cov, d, g, n, subs, res$, offs, q, k$, k, len2$, lo, lr, lig, comp, l$, to$;
    set = new Set(gids);
    if (!u8) {
      return set;
    }
    r = new Reader(u8);
    r.skip(8);
    lroot = r.u16();
    coverage = function(ofs){
      var c, f, n, i, ret, i$, ref$, s, e, j$, g;
      c = new Reader(u8, ofs);
      f = c.u16();
      n = c.u16();
      if (f === 1) {
        return (function(){
          var i$, to$, results$ = [];
          for (i$ = 0, to$ = n; i$ < to$; ++i$) {
            i = i$;
            results$.push(c.u16());
          }
          return results$;
        }());
      }
      ret = [];
      for (i$ = 0; i$ < n; ++i$) {
        i = i$;
        ref$ = [c.u16(), c.u16()], s = ref$[0], e = ref$[1];
        c.skip(2);
        for (j$ = s; j$ <= e; ++j$) {
          g = j$;
          ret.push(g);
        }
      }
      return ret;
    };
    subtables = [];
    r.seek(lroot);
    nl = r.u16();
    for (i$ = 0, len$ = (ref$ = (fn$())).length; i$ < len$; ++i$) {
      o = ref$[i$];
      l = new Reader(u8, lroot + o);
      type = l.u16();
      l.skip(2);
      ns = l.u16();
      for (j$ = 0, len1$ = (ref1$ = (fn1$())).length; j$ < len1$; ++j$) {
        so = ref1$[j$];
        ofs = lroot + o + so;
        t = type;
        if (t === 7) {
          x = new Reader(u8, ofs);
          x.skip(2);
          t = x.u16();
          ofs = ofs + x.u32();
        }
        subtables.push([t, ofs]);
      }
    }
    for (;;) {
      before = set.size;
      for (i$ = 0, len$ = subtables.length; i$ < len$; ++i$) {
        ref$ = subtables[i$], t = ref$[0], ofs = ref$[1];
        if (t === 1 || t === 2 || t === 3 || t === 4) {
          s = new Reader(u8, ofs);
          f = s.u16();
          cov = coverage(ofs + s.u16());
          if (t === 1) {
            if (f === 1) {
              d = s.i16();
              for (j$ = 0, len1$ = cov.length; j$ < len1$; ++j$) {
                g = cov[j$];
                if (set.has(g)) {
                  set.add(g + d & 0xFFFF);
                }
              }
            } else {
              n = s.u16();
              res$ = [];
              for (j$ = 0; j$ < n; ++j$) {
                i = j$;
                res$.push(s.u16());
              }
              subs = res$;
              for (j$ = 0, len1$ = cov.length; j$ < len1$; ++j$) {
                i = j$;
                g = cov[j$];
                if (set.has(g)) {
                  set.add(subs[i]);
                }
              }
            }
          } else {
            n = s.u16();
            res$ = [];
            for (j$ = 0; j$ < n; ++j$) {
              i = j$;
              res$.push(s.u16());
            }
            offs = res$;
            for (j$ = 0, len1$ = cov.length; j$ < len1$; ++j$) {
              i = j$;
              g = cov[j$];
              if (set.has(g) && offs[i] != null) {
                q = new Reader(u8, ofs + offs[i]);
                if (t === 4) {
                  for (k$ = 0, len2$ = (ref$ = (fn2$())).length; k$ < len2$; ++k$) {
                    lo = ref$[k$];
                    lr = new Reader(u8, ofs + offs[i] + lo);
                    lig = lr.u16();
                    res$ = [];
                    for (l$ = 1, to$ = lr.u16(); l$ < to$; ++l$) {
                      k = l$;
                      res$.push(lr.u16());
                    }
                    comp = res$;
                    if (comp.every(fn3$)) {
                      set.add(lig);
                    }
                  }
                } else {
                  for (k$ = 0, to$ = q.u16(); k$ < to$; ++k$) {
                    k = k$;
                    set.add(q.u16());
                  }
                }
              }
            }
          }
        }
      }
      if (set.size === before) {
        break;
      }
    }
    return set;
    function fn$(){
      var i$, to$, results$ = [];
      for (i$ = 0, to$ = nl; i$ < to$; ++i$) {
        i = i$;
        results$.push(r.u16());
      }
      return results$;
    }
    function fn1$(){
      var i$, to$, results$ = [];
      for (i$ = 0, to$ = ns; i$ < to$; ++i$) {
        i = i$;
        results$.push(l.u16());
      }
      return results$;
    }
    function fn2$(){
      var i$, to$, results$ = [];
      for (i$ = 0, to$ = q.u16(); i$ < to$; ++i$) {
        k = i$;
        results$.push(q.u16());
      }
      return results$;
    }
    function fn3$(it){
      return set.has(it);
    }
  };
  PK = null;
  pkReady = null;
  pkInit = function(wasm){
    if (pkReady) {
      return pkReady;
    }
    if (typeof PathKitInit === 'undefined') {
      return Promise.resolve(null);
    }
    return pkReady = PathKitInit({
      locateFile: function(f){
        return (wasm || '') + f;
      }
    }).then(function(it){
      return PK = lib.PK = it;
    });
  };
  toPk = function(cmds){
    var p, i$, len$, c;
    p = PK.NewPath();
    for (i$ = 0, len$ = cmds.length; i$ < len$; ++i$) {
      c = cmds[i$];
      switch (c.type) {
      case 'M':
        p.moveTo(c.x, c.y);
        break;
      case 'L':
        p.lineTo(c.x, c.y);
        break;
      case 'Q':
        p.quadTo(c.x1, c.y1, c.x, c.y);
        break;
      case 'C':
        p.cubicTo(c.x1, c.y1, c.x2, c.y2, c.x, c.y);
        break;
      case 'Z':
        p.close();
      }
    }
    return p;
  };
  fromPk = function(p){
    var out, cx, cy, i$, ref$, len$, c, ref1$, k;
    out = [];
    cx = cy = 0;
    for (i$ = 0, len$ = (ref$ = p.toCmds()).length; i$ < len$; ++i$) {
      c = ref$[i$];
      switch (c[0]) {
      case PK.MOVE_VERB:
        out.push({
          type: 'M',
          x: c[1],
          y: c[2]
        });
        ref1$ = [c[1], c[2]], cx = ref1$[0], cy = ref1$[1];
        break;
      case PK.LINE_VERB:
        out.push({
          type: 'L',
          x: c[1],
          y: c[2]
        });
        ref1$ = [c[1], c[2]], cx = ref1$[0], cy = ref1$[1];
        break;
      case PK.QUAD_VERB:
        out.push({
          type: 'Q',
          x1: c[1],
          y1: c[2],
          x: c[3],
          y: c[4]
        });
        ref1$ = [c[3], c[4]], cx = ref1$[0], cy = ref1$[1];
        break;
      case PK.CUBIC_VERB:
        out.push({
          type: 'C',
          x1: c[1],
          y1: c[2],
          x2: c[3],
          y2: c[4],
          x: c[5],
          y: c[6]
        });
        ref1$ = [c[5], c[6]], cx = ref1$[0], cy = ref1$[1];
        break;
      case PK.CONIC_VERB:
        k = 4 * c[5] / (3 * (1 + c[5]));
        out.push({
          type: 'C',
          x: c[3],
          y: c[4],
          x1: cx + (c[1] - cx) * k,
          y1: cy + (c[2] - cy) * k,
          x2: c[3] + (c[1] - c[3]) * k,
          y2: c[4] + (c[2] - c[4]) * k
        });
        ref1$ = [c[3], c[4]], cx = ref1$[0], cy = ref1$[1];
        break;
      case PK.CLOSE_VERB:
        out.push({
          type: 'Z'
        });
      }
    }
    return fixWinding(out);
  };
  fixWinding = function(cmds){
    var contours, i$, len$, c, polys, out, i, cs, poly, ref$, px, py, depth, j$, len1$, j, q;
    contours = [];
    for (i$ = 0, len$ = cmds.length; i$ < len$; ++i$) {
      c = cmds[i$];
      if (c.type === 'M') {
        contours.push([]);
      }
      if (contours.length) {
        contours[contours.length - 1].push(c);
      }
    }
    polys = contours.map(flatten);
    out = [];
    for (i$ = 0, len$ = contours.length; i$ < len$; ++i$) {
      i = i$;
      cs = contours[i$];
      poly = polys[i];
      if (poly.length < 3) {
        continue;
      }
      ref$ = poly[0], px = ref$[0], py = ref$[1];
      depth = 0;
      for (j$ = 0, len1$ = polys.length; j$ < len1$; ++j$) {
        j = j$;
        q = polys[j$];
        if (j !== i && inside(px, py, q)) {
          depth++;
        }
      }
      out = out.concat(area(poly) > 0 === (depth % 2 === 0)
        ? cs
        : reverse(cs));
    }
    return out;
  };
  flatten = function(cs){
    var pts, i$, len$, c, ref$, x0, y0, j$, k, t, u;
    pts = [];
    for (i$ = 0, len$ = cs.length; i$ < len$; ++i$) {
      c = cs[i$];
      ref$ = pts.length
        ? pts[pts.length - 1]
        : [0, 0], x0 = ref$[0], y0 = ref$[1];
      switch (c.type) {
      case 'M':
      case 'L':
        pts.push([c.x, c.y]);
        break;
      case 'Q':
        for (j$ = 1; j$ <= 8; ++j$) {
          k = j$;
          t = k / 8;
          u = 1 - t;
          pts.push([u * u * x0 + 2 * u * t * c.x1 + t * t * c.x, u * u * y0 + 2 * u * t * c.y1 + t * t * c.y]);
        }
        break;
      case 'C':
        for (j$ = 1; j$ <= 8; ++j$) {
          k = j$;
          t = k / 8;
          u = 1 - t;
          pts.push([u * u * u * x0 + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x, u * u * u * y0 + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y]);
        }
      }
    }
    return pts;
  };
  area = function(poly){
    var s, i$, len$, i, ref$, x0, y0, x1, y1;
    s = 0;
    for (i$ = 0, len$ = poly.length; i$ < len$; ++i$) {
      i = i$;
      ref$ = poly[i$], x0 = ref$[0], y0 = ref$[1];
      ref$ = poly[(i + 1) % poly.length], x1 = ref$[0], y1 = ref$[1];
      s += x0 * y1 - x1 * y0;
    }
    return s / 2;
  };
  inside = function(x, y, poly){
    var r, i$, len$, i, ref$, x0, y0, x1, y1;
    r = false;
    for (i$ = 0, len$ = poly.length; i$ < len$; ++i$) {
      i = i$;
      ref$ = poly[i$], x0 = ref$[0], y0 = ref$[1];
      ref$ = poly[(i + 1) % poly.length], x1 = ref$[0], y1 = ref$[1];
      if (y0 > y !== y1 > y && x < (x1 - x0) * (y - y0) / (y1 - y0) + x0) {
        r = !r;
      }
    }
    return r;
  };
  reverse = function(cs){
    var start, segs, pts, last, out, i$, k, s, ref$, x, y;
    start = cs[0];
    segs = cs.slice(1).filter(function(it){
      return it.type !== 'Z';
    });
    pts = [[start.x, start.y]].concat(segs.map(function(it){
      return [it.x, it.y];
    }));
    last = pts[pts.length - 1];
    if (last[0] !== start.x || last[1] !== start.y) {
      segs.push({
        type: 'L',
        x: start.x,
        y: start.y
      });
      pts.push([start.x, start.y]);
    }
    out = [{
      type: 'M',
      x: pts[pts.length - 1][0],
      y: pts[pts.length - 1][1]
    }];
    for (i$ = segs.length - 1; i$ >= 0; --i$) {
      k = i$;
      s = segs[k];
      ref$ = pts[k], x = ref$[0], y = ref$[1];
      out.push((fn$()));
    }
    out.push({
      type: 'Z'
    });
    return out;
    function fn$(){
      switch (s.type) {
      case 'L':
        return {
          type: 'L',
          x: x,
          y: y
        };
      case 'Q':
        return {
          type: 'Q',
          x1: s.x1,
          y1: s.y1,
          x: x,
          y: y
        };
      case 'C':
        return {
          type: 'C',
          x1: s.x2,
          y1: s.y2,
          x2: s.x1,
          y2: s.y1,
          x: x,
          y: y
        };
      }
    }
  };
  free = function(){
    var ps, res$, i$, to$;
    res$ = [];
    for (i$ = 0, to$ = arguments.length; i$ < to$; ++i$) {
      res$.push(arguments[i$]);
    }
    ps = res$;
    return ps.map(function(it){
      return it['delete']();
    });
  };
  toPkSimple = function(cmds){
    var p;
    p = toPk(cmds);
    p.simplify();
    return p;
  };
  rect = function(x0, y0, x1, y1){
    return [
      {
        type: 'M',
        x: x0,
        y: y0
      }, {
        type: 'L',
        x: x0,
        y: y1
      }, {
        type: 'L',
        x: x1,
        y: y1
      }, {
        type: 'L',
        x: x1,
        y: y0
      }, {
        type: 'Z'
      }
    ];
  };
  circle = function(x, y, r){
    var k;
    k = r * 0.5523;
    return [
      {
        type: 'M',
        x: x,
        y: y + r
      }, {
        type: 'C',
        x1: x + k,
        y1: y + r,
        x2: x + r,
        y2: y + k,
        x: x + r,
        y: y
      }, {
        type: 'C',
        x1: x + r,
        y1: y - k,
        x2: x + k,
        y2: y - r,
        x: x,
        y: y - r
      }, {
        type: 'C',
        x1: x - k,
        y1: y - r,
        x2: x - r,
        y2: y - k,
        x: x - r,
        y: y
      }, {
        type: 'C',
        x1: x - r,
        y1: y + k,
        x2: x - k,
        y2: y + r,
        x: x,
        y: y + r
      }, {
        type: 'Z'
      }
    ];
  };
  poly = function(pts){
    return [{
      type: 'M',
      x: pts[0][0],
      y: pts[0][1]
    }].concat(pts.slice(1).map(function(it){
      return {
        type: 'L',
        x: it[0],
        y: it[1]
      };
    }), [{
      type: 'Z'
    }]);
  };
  star = function(x, y, r, n, inner, rot){
    n == null && (n = 5);
    inner == null && (inner = 0.45);
    rot == null && (rot = 0);
    return poly((function(){
      var i$, to$, results$ = [];
      for (i$ = 0, to$ = n * 2; i$ < to$; ++i$) {
        results$.push(i$);
      }
      return results$;
    }()).map(function(i){
      var a, k;
      a = rot + Math.PI / 2 - i * Math.PI / n;
      k = i % 2 ? r * inner : r;
      return [x + k * Math.cos(a), y + k * Math.sin(a)];
    }));
  };
  bbox = function(cmds){
    var b, i$, len$, c, j$, ref$, len1$, ref1$, kx, ky;
    b = [Infinity, Infinity, -Infinity, -Infinity];
    for (i$ = 0, len$ = cmds.length; i$ < len$; ++i$) {
      c = cmds[i$];
      for (j$ = 0, len1$ = (ref$ = [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']]).length; j$ < len1$; ++j$) {
        ref1$ = ref$[j$], kx = ref1$[0], ky = ref1$[1];
        if (c[kx] != null) {
          b[0] = Math.min(b[0], c[kx]);
          b[1] = Math.min(b[1], c[ky]);
          b[2] = Math.max(b[2], c[kx]);
          b[3] = Math.max(b[3], c[ky]);
        }
      }
    }
    return b;
  };
  pp = null;
  paperScope = function(){
    if (!pp) {
      pp = new paper.PaperScope();
      pp.setup(new pp.Size(1, 1));
    }
    return pp;
  };
  cmdD = function(c){
    switch (c.type) {
    case 'M':
      return "M" + c.x + " " + c.y;
    case 'L':
      return "L" + c.x + " " + c.y;
    case 'Q':
      return "Q" + c.x1 + " " + c.y1 + " " + c.x + " " + c.y;
    case 'C':
      return "C" + c.x1 + " " + c.y1 + " " + c.x2 + " " + c.y2 + " " + c.x + " " + c.y;
    case 'Z':
      return "Z";
    }
  };
  toPaper = function(cmds){
    var ps;
    ps = paperScope();
    return new ps.CompoundPath({
      pathData: cmds.map(cmdD).join(' '),
      insert: false,
      fillRule: 'nonzero'
    });
  };
  fromPaper = function(item){
    var out, i$, ref$, len$, p, segs, n, j$, i, ref1$, a, b;
    out = [];
    for (i$ = 0, len$ = (ref$ = item.children
      ? item.children
      : [item]).length; i$ < len$; ++i$) {
      p = ref$[i$];
      if (p.segments && p.segments.length) {
        segs = p.segments;
        out.push({
          type: 'M',
          x: segs[0].point.x,
          y: segs[0].point.y
        });
        n = p.closed
          ? segs.length
          : segs.length - 1;
        for (j$ = 1; j$ <= n; ++j$) {
          i = j$;
          ref1$ = [segs[i - 1], segs[i % segs.length]], a = ref1$[0], b = ref1$[1];
          if (a.handleOut.isZero() && b.handleIn.isZero()) {
            out.push({
              type: 'L',
              x: b.point.x,
              y: b.point.y
            });
          } else {
            out.push({
              type: 'C',
              x: b.point.x,
              y: b.point.y,
              x1: a.point.x + a.handleOut.x,
              y1: a.point.y + a.handleOut.y,
              x2: b.point.x + b.handleIn.x,
              y2: b.point.y + b.handleIn.y
            });
          }
        }
        if (p.closed) {
          out.push({
            type: 'Z'
          });
        }
      }
    }
    return fixWinding(out);
  };
  MN = 128;
  NB = [-MN - 1, -MN, -MN + 1, -1, 1, MN - 1, MN, MN + 1];
  mcanvas = mctx = null;
  drawMask = function(list, bb){
    var s, i$, len$, ref$, cmds, op, p, j$, len1$, c, d, m, to$, k;
    if (!mcanvas) {
      mcanvas = document.createElement('canvas');
      mcanvas.width = mcanvas.height = MN;
      mctx = mcanvas.getContext('2d', {
        willReadFrequently: true
      });
    }
    mctx.globalCompositeOperation = 'source-over';
    mctx.clearRect(0, 0, MN, MN);
    s = (MN - 2) / Math.max(bb[2] - bb[0], bb[3] - bb[1], 1);
    for (i$ = 0, len$ = list.length; i$ < len$; ++i$) {
      ref$ = list[i$], cmds = ref$[0], op = ref$[1];
      p = new Path2D();
      for (j$ = 0, len1$ = cmds.length; j$ < len1$; ++j$) {
        c = cmds[j$];
        switch (c.type) {
        case 'M':
          p.moveTo(1 + (c.x - bb[0]) * s, 1 + (bb[3] - c.y) * s);
          break;
        case 'L':
          p.lineTo(1 + (c.x - bb[0]) * s, 1 + (bb[3] - c.y) * s);
          break;
        case 'Q':
          p.quadraticCurveTo(1 + (c.x1 - bb[0]) * s, 1 + (bb[3] - c.y1) * s, 1 + (c.x - bb[0]) * s, 1 + (bb[3] - c.y) * s);
          break;
        case 'C':
          p.bezierCurveTo(1 + (c.x1 - bb[0]) * s, 1 + (bb[3] - c.y1) * s, 1 + (c.x2 - bb[0]) * s, 1 + (bb[3] - c.y2) * s, 1 + (c.x - bb[0]) * s, 1 + (bb[3] - c.y) * s);
          break;
        case 'Z':
          p.closePath();
        }
      }
      mctx.globalCompositeOperation = op || 'source-over';
      mctx.fillStyle = '#000';
      mctx.fill(p, 'nonzero');
    }
    d = mctx.getImageData(0, 0, MN, MN).data;
    m = new Uint8Array(MN * MN);
    for (i$ = 0, to$ = MN * MN; i$ < to$; ++i$) {
      k = i$;
      m[k] = d[k * 4 + 3] > 127 ? 1 : 0;
    }
    return m;
  };
  maskDiff = function(m, ref){
    var ref$, n, t, c, i$, to$, y, j$, to1$, x, k, v;
    ref$ = [0, 0, 0], n = ref$[0], t = ref$[1], c = ref$[2];
    for (i$ = 1, to$ = MN - 1; i$ < to$; ++i$) {
      y = i$;
      for (j$ = 1, to1$ = MN - 1; j$ < to1$; ++j$) {
        x = j$;
        k = y * MN + x;
        if (m[k]) {
          c++;
        }
        if (ref[k]) {
          t++;
        }
        if (m[k] === ref[k]) {
          continue;
        }
        v = ref[k];
        if (NB.every(fn$)) {
          n++;
        }
      }
    }
    if (Math.abs(c - t) > t * 0.25 + 4) {
      return 1;
    }
    return n / Math.max(t, 1);
    function fn$(it){
      return ref[k + it] === v;
    }
  };
  bbOf = function(){
    var list, res$, i$, to$, b, len$, cmds, q;
    res$ = [];
    for (i$ = 0, to$ = arguments.length; i$ < to$; ++i$) {
      res$.push(arguments[i$]);
    }
    list = res$;
    b = [Infinity, Infinity, -Infinity, -Infinity];
    for (i$ = 0, len$ = list.length; i$ < len$; ++i$) {
      cmds = list[i$];
      q = bbox(cmds);
      b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])];
    }
    return b;
  };
  stats = {
    ops: 0,
    retry: 0,
    inexact: 0,
    fallback: 0,
    kinds: {}
  };
  pickBest = function(ref, bb, tries, fallback, tol, kind){
    var best, i$, len$, i, f, r, e, d;
    tol == null && (tol = 0.02);
    kind == null && (kind = 'op');
    stats.ops++;
    best = null;
    for (i$ = 0, len$ = tries.length; i$ < len$; ++i$) {
      i = i$;
      f = tries[i$];
      r = (fn$());
      if (!r) {
        continue;
      }
      d = maskDiff(drawMask([[r]], bb), ref);
      if (d <= tol) {
        if (i) {
          stats.retry++;
        }
        return r;
      }
      if (!best || d < best.d) {
        best = {
          r: r,
          d: d
        };
      }
    }
    if (fallback && (!best || best.d > tol * 5)) {
      stats.fallback++;
      stats.kinds[kind] = (stats.kinds[kind] || 0) + 1;
      return fallback();
    }
    stats.inexact++;
    if (best) {
      return best.r;
    } else {
      return [];
    }
    function fn$(){
      try {
        return f();
      } catch (e$) {
        e = e$;
        return null;
      }
    }
  };
  OPS = {
    unite: 'source-over',
    subtract: 'destination-out',
    intersect: 'destination-in',
    exclude: 'xor'
  };
  bool = function(kind, a, b){
    var bb, ref, pa, pb, pb2, tries, pkOp, fallback;
    if (!a.length) {
      return kind === 'unite' || kind === 'exclude'
        ? b
        : [];
    }
    if (!b.length) {
      return kind === 'intersect' ? [] : a;
    }
    bb = bbOf(a, b);
    ref = drawMask([[a], [b, OPS[kind]]], bb);
    pa = function(){
      return toPaper(a);
    };
    pb = function(){
      return toPaper(b);
    };
    pb2 = function(){
      return toPaper(translate(b, 0.013, 0.007));
    };
    tries = [
      function(){
        return fromPaper(pa()[kind](pb(), {
          insert: false
        }));
      }, function(){
        return fromPaper(pa()[kind](pb2(), {
          insert: false
        }));
      }
    ];
    pkOp = PK.PathOp[{
      unite: 'UNION',
      subtract: 'DIFFERENCE',
      intersect: 'INTERSECT',
      exclude: 'XOR'
    }[kind]];
    tries.push(function(){
      var ref$, x, y;
      ref$ = [toPk(a), toPk(b)], x = ref$[0], y = ref$[1];
      try {
        if (!x.op(y, pkOp)) {
          return null;
        }
        x.simplify();
        return fromPk(x);
      } finally {
        free(x, y);
      }
    });
    if (kind === 'subtract') {
      tries = [
        function(){
          var x;
          x = pa();
          return fromPaper(x.exclude(x.intersect(pb(), {
            insert: false
          }), {
            insert: false
          }));
        }, function(){
          var x;
          x = pa();
          return fromPaper(x.intersect(x.exclude(pb(), {
            insert: false
          }), {
            insert: false
          }));
        }, function(){
          var x;
          x = pa();
          return fromPaper(x.exclude(x.intersect(pb2(), {
            insert: false
          }), {
            insert: false
          }));
        }
      ].concat(tries);
    }
    fallback = (function(){
      switch (kind) {
      case 'unite':
        return function(){
          return a.concat(b);
        };
      case 'subtract':
        return function(){
          return a;
        };
      default:
        return null;
      }
    }());
    return pickBest(ref, bb, tries, fallback, 0.02, kind);
  };
  clean = function(cmds){
    var bb, ref, empty;
    if (!cmds.length) {
      return cmds;
    }
    bb = bbOf(cmds);
    ref = drawMask([[cmds]], bb);
    empty = function(){
      return new (paperScope()).CompoundPath({
        insert: false
      });
    };
    return pickBest(ref, bb, [
      function(){
        return fromPaper(toPaper(cmds).unite(empty(), {
          insert: false
        }));
      }, function(){
        var r;
        r = toPaper(cmds);
        r.resolveCrossings();
        r.reorient(true, true);
        return fromPaper(r.unite(empty(), {
          insert: false
        }));
      }, function(){
        var r;
        r = toPaper(cmds);
        return fromPaper(r.unite(toPaper(cmds), {
          insert: false
        }));
      }, function(){
        var x;
        x = toPkSimple(cmds);
        try {
          return fromPk(x);
        } finally {
          free(x);
        }
      }
    ], function(){
      return cmds;
    }, 0.02, 'clean');
  };
  uniteAll = function(list){
    list = list.filter(function(it){
      return it.length;
    });
    if (!list.length) {
      return [];
    }
    return list.slice(1).reduce(function(r, x){
      return bool('unite', r, x);
    }, list[0]);
  };
  stroke = function(cmds, w, round){
    var a, j, c, ret;
    round == null && (round = true);
    if (!cmds.length || w <= 0) {
      return [];
    }
    a = toPkSimple(cmds);
    j = round
      ? PK.StrokeJoin.ROUND
      : PK.StrokeJoin.MITER;
    c = round
      ? PK.StrokeCap.ROUND
      : PK.StrokeCap.BUTT;
    a.stroke({
      width: w,
      join: j,
      cap: c
    });
    a.simplify();
    ret = fromPk(a);
    free(a);
    return ret;
  };
  translate = function(cmds, dx, dy){
    return cmds.map(function(c){
      var r, i$, ref$, len$, ref1$, kx, ky;
      r = import$({}, c);
      for (i$ = 0, len$ = (ref$ = [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']]).length; i$ < len$; ++i$) {
        ref1$ = ref$[i$], kx = ref1$[0], ky = ref1$[1];
        if (c[kx] != null) {
          r[kx] = c[kx] + dx;
          r[ky] = c[ky] + dy;
        }
      }
      return r;
    });
  };
  dilate = function(cmds, d, round){
    if (d > 0) {
      return bool('unite', cmds, stroke(cmds, 2 * d, round));
    } else {
      return cmds;
    }
  };
  erode = function(cmds, d, round){
    if (d > 0) {
      return bool('subtract', cmds, stroke(cmds, 2 * d, round));
    } else {
      return cmds;
    }
  };
  ring = function(cmds, d0, d1, round){
    var outer, f0, r;
    outer = stroke(cmds, 2 * d1, round);
    if (d0 <= 0) {
      return outer;
    }
    f0 = stats.fallback;
    r = bool('subtract', outer, stroke(cmds, 2 * d0, round));
    if (stats.fallback > f0) {
      return [];
    } else {
      return r;
    }
  };
  toPolys = function(cmds, step){
    var polys, cur, i$, len$, c, ref$, x0, y0, len, n, j$, k, t, u;
    polys = [];
    cur = null;
    for (i$ = 0, len$ = cmds.length; i$ < len$; ++i$) {
      c = cmds[i$];
      switch (c.type) {
      case 'M':
        polys.push(cur = [[c.x, c.y]]);
        break;
      case 'L':
        cur.push([c.x, c.y]);
        break;
      case 'Q':
      case 'C':
        ref$ = cur[cur.length - 1], x0 = ref$[0], y0 = ref$[1];
        len = Math.hypot(c.x1 - x0, c.y1 - y0) + (c.type === 'C'
          ? Math.hypot(c.x2 - c.x1, c.y2 - c.y1) + Math.hypot(c.x - c.x2, c.y - c.y2)
          : Math.hypot(c.x - c.x1, c.y - c.y1));
        n = Math.max(2, Math.ceil(len / step));
        for (j$ = 1; j$ <= n; ++j$) {
          k = j$;
          t = k / n;
          u = 1 - t;
          cur.push(c.type === 'Q'
            ? [u * u * x0 + 2 * u * t * c.x1 + t * t * c.x, u * u * y0 + 2 * u * t * c.y1 + t * t * c.y]
            : [u * u * u * x0 + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x, u * u * u * y0 + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y]);
        }
      }
    }
    return polys.filter(function(it){
      return it.length > 2;
    });
  };
  clipHalf = function(poly, f){
    var out, i$, len$, i, cur, prev, ref$, fc, fp;
    out = [];
    for (i$ = 0, len$ = poly.length; i$ < len$; ++i$) {
      i = i$;
      cur = poly[i$];
      prev = poly[(i + poly.length - 1) % poly.length];
      ref$ = [f(cur), f(prev)], fc = ref$[0], fp = ref$[1];
      if (fc >= 0) {
        if (fp < 0) {
          out.push(lerp(prev, cur, fp / (fp - fc)));
        }
        out.push(cur);
      } else if (fp >= 0) {
        out.push(lerp(prev, cur, fp / (fp - fc)));
      }
    }
    return out;
  };
  lerp = function(a, b, t){
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  clipBand = function(polys, n, lo, hi){
    var out, i$, len$, poly, q, j$, to$, i;
    out = [];
    for (i$ = 0, len$ = polys.length; i$ < len$; ++i$) {
      poly = polys[i$];
      q = clipHalf(poly, fn$);
      q = clipHalf(q, fn1$);
      if (q.length < 3) {
        continue;
      }
      out.push({
        type: 'M',
        x: q[0][0],
        y: q[0][1]
      });
      for (j$ = 1, to$ = q.length; j$ < to$; ++j$) {
        i = j$;
        out.push({
          type: 'L',
          x: q[i][0],
          y: q[i][1]
        });
      }
      out.push({
        type: 'Z'
      });
    }
    return out;
    function fn$(p){
      return p[0] * n[0] + p[1] * n[1] - lo;
    }
    function fn1$(p){
      return hi - p[0] * n[0] - p[1] * n[1];
    }
  };
  SS = 4;
  canvas = ctx = null;
  covCache = new WeakMap;
  coverage = function(cmds, cell){
    var m, ref$;
    if (!(m = covCache.get(cmds))) {
      covCache.set(cmds, m = {});
    }
    return (ref$ = m[cell]) != null
      ? ref$
      : m[cell] = coverageRaw(cmds, cell);
  };
  cutOf = function(cells, cut){
    var vs;
    if (!cells.length) {
      return cut;
    }
    vs = cells.map(function(it){
      return it[2];
    }).sort(function(a, b){
      return b - a;
    });
    return Math.min(cut, vs[Math.floor(vs.length * 0.05)] * 0.6);
  };
  coverageRaw = function(cmds, cell){
    var ref$, x0, y0, x1, y1, c0, c1, r0, r1, cols, rows, s, tx, ty, p, i$, len$, c, data, ret, r, j$, sum, k$, to$, j, l$, to1$, i;
    ref$ = bbox(cmds), x0 = ref$[0], y0 = ref$[1], x1 = ref$[2], y1 = ref$[3];
    if (!isFinite(x0)) {
      return [];
    }
    c0 = Math.floor(x0 / cell);
    c1 = Math.ceil(x1 / cell);
    r0 = Math.floor(y0 / cell);
    r1 = Math.ceil(y1 / cell);
    cols = c1 - c0;
    rows = r1 - r0;
    if (!canvas) {
      canvas = document.createElement('canvas');
      ctx = canvas.getContext('2d', {
        willReadFrequently: true
      });
    }
    canvas.width = cols * SS;
    canvas.height = rows * SS;
    s = SS / cell;
    tx = function(x){
      return (x - c0 * cell) * s;
    };
    ty = function(y){
      return (r1 * cell - y) * s;
    };
    p = new Path2D();
    for (i$ = 0, len$ = cmds.length; i$ < len$; ++i$) {
      c = cmds[i$];
      switch (c.type) {
      case 'M':
        p.moveTo(tx(c.x), ty(c.y));
        break;
      case 'L':
        p.lineTo(tx(c.x), ty(c.y));
        break;
      case 'Q':
        p.quadraticCurveTo(tx(c.x1), ty(c.y1), tx(c.x), ty(c.y));
        break;
      case 'C':
        p.bezierCurveTo(tx(c.x1), ty(c.y1), tx(c.x2), ty(c.y2), tx(c.x), ty(c.y));
        break;
      case 'Z':
        p.closePath();
      }
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    ctx.fill(p, 'nonzero');
    data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    ret = [];
    for (i$ = 0; i$ < rows; ++i$) {
      r = i$;
      for (j$ = 0; j$ < cols; ++j$) {
        c = j$;
        sum = 0;
        for (k$ = 0, to$ = SS; k$ < to$; ++k$) {
          j = k$;
          for (l$ = 0, to1$ = SS; l$ < to1$; ++l$) {
            i = l$;
            sum += data[((r * SS + j) * canvas.width + c * SS + i) * 4 + 3];
          }
        }
        if (sum) {
          ret.push([c0 + c, r1 - r - 1, sum / (SS * SS * 255)]);
        }
      }
    }
    return ret;
  };
  rand = function(seed){
    return function(){
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
  };
  warp = function(cmds, f, step){
    var out, cx, cy, seg, i$, len$, c, ref$, x, y, x0, y0, n;
    out = [];
    cx = cy = 0;
    seg = function(P, D, n){
      var i$, i, ref$, t0, t1, dt, a, b, da, db, p1, p2, e, results$ = [];
      for (i$ = 0; i$ < n; ++i$) {
        i = i$;
        ref$ = [i / n, (i + 1) / n], t0 = ref$[0], t1 = ref$[1];
        dt = (t1 - t0) / 3;
        ref$ = [P(t0), P(t1)], a = ref$[0], b = ref$[1];
        ref$ = [D(t0), D(t1)], da = ref$[0], db = ref$[1];
        p1 = f(a[0] + da[0] * dt, a[1] + da[1] * dt);
        p2 = f(b[0] - db[0] * dt, b[1] - db[1] * dt);
        e = f(b[0], b[1]);
        results$.push(out.push({
          type: 'C',
          x1: p1[0],
          y1: p1[1],
          x2: p2[0],
          y2: p2[1],
          x: e[0],
          y: e[1]
        }));
      }
      return results$;
    };
    for (i$ = 0, len$ = cmds.length; i$ < len$; ++i$) {
      c = cmds[i$];
      switch (c.type) {
      case 'M':
        ref$ = f(c.x, c.y), x = ref$[0], y = ref$[1];
        out.push({
          type: 'M',
          x: x,
          y: y
        });
        break;
      case 'L':
        ref$ = [cx, cy], x0 = ref$[0], y0 = ref$[1];
        n = Math.max(1, Math.ceil(Math.hypot(c.x - x0, c.y - y0) / step));
        seg(fn$, fn1$, n);
        break;
      case 'Q':
        ref$ = [cx, cy], x0 = ref$[0], y0 = ref$[1];
        n = Math.max(1, Math.ceil((Math.hypot(c.x1 - x0, c.y1 - y0) + Math.hypot(c.x - c.x1, c.y - c.y1)) / step));
        seg(fn2$, fn3$, n);
        break;
      case 'C':
        ref$ = [cx, cy], x0 = ref$[0], y0 = ref$[1];
        n = Math.max(1, Math.ceil((Math.hypot(c.x1 - x0, c.y1 - y0) + Math.hypot(c.x2 - c.x1, c.y2 - c.y1) + Math.hypot(c.x - c.x2, c.y - c.y2)) / step));
        seg(fn4$, fn5$, n);
        break;
      case 'Z':
        out.push({
          type: 'Z'
        });
      }
      if (c.x != null) {
        ref$ = [c.x, c.y], cx = ref$[0], cy = ref$[1];
      }
    }
    return out;
    function fn$(t){
      return [x0 + (c.x - x0) * t, y0 + (c.y - y0) * t];
    }
    function fn1$(){
      return [c.x - x0, c.y - y0];
    }
    function fn2$(t){
      var u;
      u = 1 - t;
      return [u * u * x0 + 2 * u * t * c.x1 + t * t * c.x, u * u * y0 + 2 * u * t * c.y1 + t * t * c.y];
    }
    function fn3$(t){
      var u;
      u = 1 - t;
      return [2 * u * (c.x1 - x0) + 2 * t * (c.x - c.x1), 2 * u * (c.y1 - y0) + 2 * t * (c.y - c.y1)];
    }
    function fn4$(t){
      var u;
      u = 1 - t;
      return [u * u * u * x0 + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x, u * u * u * y0 + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y];
    }
    function fn5$(t){
      var u;
      u = 1 - t;
      return [3 * u * u * (c.x1 - x0) + 6 * u * t * (c.x2 - c.x1) + 3 * t * t * (c.x - c.x2), 3 * u * u * (c.y1 - y0) + 6 * u * t * (c.y2 - c.y1) + 3 * t * t * (c.y - c.y2)];
    }
  };
  reset = function(){
    return covCache = new WeakMap;
  };
  lib = {
    PK: PK,
    toPk: toPk,
    fromPk: fromPk,
    fixWinding: fixWinding,
    flatten: flatten,
    area: area,
    inside: inside,
    reverse: reverse,
    free: free,
    toPkSimple: toPkSimple,
    rect: rect,
    circle: circle,
    poly: poly,
    star: star,
    bbox: bbox,
    toPolys: toPolys,
    clipHalf: clipHalf,
    clipBand: clipBand,
    lerp: lerp,
    coverage: coverage,
    cutOf: cutOf,
    rand: rand,
    warp: warp,
    bool: bool,
    uniteAll: uniteAll,
    toPaper: toPaper,
    fromPaper: fromPaper,
    clean: clean,
    stroke: stroke,
    translate: translate,
    dilate: dilate,
    erode: erode,
    ring: ring,
    stats: stats,
    reset: reset,
    TAU: 2 * Math.PI
  };
  DROP = ['fpgm', 'prep', 'hdmx', 'LTSH', 'VDMX', 'EBDT', 'EBLC', 'EBSC', 'CBDT', 'CBLC', 'sbix', 'CFF2', 'VORG', 'fvar', 'gvar', 'avar', 'cvar', 'HVAR', 'VVAR', 'MVAR', 'STAT', 'DSIG'].concat(['cvt ', 'SVG ', 'CFF ']);
  tick = function(){
    return new Promise(function(res){
      return setTimeout(res, 0);
    });
  };
  hash = function(s){
    var h1, h2, i$, to$, i, c, h;
    s = typeof s === 'string'
      ? s
      : JSON.stringify(s);
    h1 = 0xdeadbeef;
    h2 = 0x41c6ce57;
    for (i$ = 0, to$ = s.length; i$ < to$; ++i$) {
      i = i$;
      c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ h1 >>> 16, 2246822507) ^ Math.imul(h2 ^ h2 >>> 13, 3266489909);
    h2 = Math.imul(h2 ^ h2 >>> 16, 2246822507) ^ Math.imul(h1 ^ h1 >>> 13, 3266489909);
    h = 4294967296 * (2097151 & h2) + (h1 >>> 0);
    return (h % 281474976710656).toString(16).padStart(12, '0');
  };
  opentypeLib = function(){
    if (typeof opentype !== 'undefined') {
      return opentype;
    }
    if (typeof require !== 'undefined') {
      return require('@plotdb/opentype.js');
    }
    throw new Error("opentype.js is required");
  };
  Font = (function(){
    Font.displayName = 'Font';
    var prototype = Font.prototype, constructor = Font;
    function Font(src){
      var u8, t, long, nh, r, i$, to$, i, ref$, m, k, v, g, e, j$, len$, u, ref1$, recs, id, k2;
      if (src && src.glyphs && src.unitsPerEm) {
        this.otf = src;
        this.raw = null;
      } else {
        u8 = src instanceof Uint8Array
          ? new Uint8Array(src.buffer, src.byteOffset, src.byteLength)
          : new Uint8Array(src);
        this.raw = parseSfnt(u8);
        this.otf = opentypeLib().parse(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength));
      }
      this.upm = this.otf.unitsPerEm;
      this.count = this.otf.glyphs.length;
      t = this.raw && this.raw.tables;
      this.format = t && t.glyf
        ? 'glyf'
        : t && t.CFF2 ? 'cff2' : 'cff';
      if (t && t.glyf) {
        long = new Reader(t.head).seek(50).i16() === 1;
        this.loca = parseLoca(t.loca, this.count, long);
        this.cache = {};
      }
      if (t && t.hmtx) {
        nh = new Reader(t.hhea).seek(34).u16();
        r = new Reader(t.hmtx);
        this.adv = new Uint16Array(this.count);
        this.lsb = new Int16Array(this.count);
        for (i$ = 0, to$ = this.count; i$ < to$; ++i$) {
          i = i$;
          if (i < nh) {
            this.adv[i] = r.u16();
            this.lsb[i] = r.i16();
          } else {
            this.adv[i] = this.adv[nh - 1];
            this.lsb[i] = r.i16();
          }
        }
      }
      this.axes = [];
      if (t && t.fvar) {
        ref$ = parseFvar(t.fvar), this.axes = ref$.axes, this.instances = ref$.instances;
        this.avar = t.avar ? parseAvar(t.avar, this.axes.length) : null;
        this.gvar = t.gvar ? parseGvar(t.gvar) : null;
        this.hvar = t.HVAR ? parseHvar(t.HVAR) : null;
      }
      this.cmap = {};
      if (m = this.otf.tables.cmap && this.otf.tables.cmap.glyphIndexMap) {
        for (k in m) {
          v = m[k];
          this.cmap[k] = v;
        }
      }
      if (!Object.keys(this.cmap).length) {
        for (i$ = 0, to$ = this.count; i$ < to$; ++i$) {
          i = i$;
          g = (fn$.call(this));
          if (!g) {
            continue;
          }
          for (j$ = 0, len$ = (ref$ = (g.unicodes || []).concat(g.unicode != null
            ? [g.unicode]
            : [])).length; j$ < len$; ++j$) {
            u = ref$[j$];
            (ref1$ = this.cmap)[u] == null && (ref1$[u] = i);
          }
        }
      }
      this.names = this.raw && t.name
        ? (recs = parseName(t.name), (function(){
          var ref$, resultObj$ = {};
          for (k in ref$ = {
            copyright: 0,
            family: 1,
            style: 2,
            version: 5,
            designer: 9,
            license: 13,
            licenseURL: 14,
            description: 10
          }) {
            id = ref$[k];
            resultObj$[k] = nameText(recs, id);
          }
          return resultObj$;
        }()))
        : (function(){
          var ref$, resultObj$ = {};
          for (k in ref$ = {
            copyright: 'copyright',
            family: 'fontFamily',
            style: 'fontSubfamily',
            version: 'version',
            designer: 'designer',
            license: 'license',
            licenseURL: 'licenseURL',
            description: 'description'
          }) {
            k2 = ref$[k];
            resultObj$[k] = (this.otf.names[k2] || {}).en || '';
          }
          return resultObj$;
        }.call(this));
      function fn$(){
        try {
          return this.otf.glyphs.get(i);
        } catch (e$) {
          e = e$;
          return null;
        }
      }
    }
    Font.prototype.variable = function(){
      return this.axes.length > 0;
    };
    Font.prototype.advance = function(gid, loc){
      var e;
      if (this.adv) {
        if (loc && this.axes.length && (this.hvar || this.gvar)) {
          return this.outline(gid, loc).adv;
        }
        return this.adv[gid];
      }
      try {
        return this.otf.glyphs.get(gid).advanceWidth || 0;
      } catch (e$) {
        e = e$;
        return 0;
      }
    };
    Font.prototype.glyphOf = function(code){
      return this.cmap[code] || 0;
    };
    Font.prototype.outline = function(gid, loc){
      var g, cmds;
      if (this.format === 'glyf') {
        return this.glyfOutline(gid, loc && this.gvar ? normalize(this.axes, this.avar, loc) : null);
      }
      if (this.format === 'cff2') {
        throw new Error("CFF2 variable fonts are not supported");
      }
      g = this.otf.glyphs.get(gid);
      cmds = ((g.path && g.path.commands) || []).map(function(it){
        return import$({}, it);
      });
      return {
        cmds: cmds,
        adv: g.advanceWidth || 0
      };
    };
    Font.prototype.glyfOutline = function(gid, coords, depth){
      var raw, g, ref$, ref1$, adv, contours, pts, n, xmin, pp1, ends, e, i$, len$, c, dx, dy, k, comps, cmds, sub, a, b, cc, d, j$, len1$, p, q, k$, len2$, kx, ky;
      depth == null && (depth = 0);
      raw = this.raw.tables.glyf.subarray(this.loca[gid], this.loca[gid + 1]);
      g = (ref1$ = (ref$ = this.cache)[gid]) != null
        ? ref1$
        : ref$[gid] = parseGlyph(raw);
      adv = this.adv[gid];
      if (!g) {
        return {
          cmds: [],
          adv: adv + (coords && this.gvar ? this.phantomDelta(gid, coords) : 0)
        };
      }
      if (g.contours) {
        contours = g.contours;
        if (coords && this.gvar) {
          pts = (ref$ = []).concat.apply(ref$, contours.map(function(it){
            return it.map(function(it){
              return [it[0], it[1]];
            });
          }));
          n = pts.length;
          xmin = n ? Math.min.apply(Math, pts.map(function(it){
            return it[0];
          })) : 0;
          pp1 = xmin - this.lsb[gid];
          pts = pts.concat([[pp1, 0], [pp1 + adv, 0], [0, 0], [0, 0]]);
          ends = [];
          e = -1;
          for (i$ = 0, len$ = contours.length; i$ < len$; ++i$) {
            c = contours[i$];
            e += c.length;
            ends.push(e);
          }
          ref$ = glyphDeltas(this.gvar, gid, coords, pts, ends), dx = ref$[0], dy = ref$[1];
          k = 0;
          contours = contours.map(function(it){
            return it.map(function(it){
              var p;
              p = [it[0] + dx[k], it[1] + dy[k], it[2]];
              k++;
              return p;
            });
          });
          adv = Math.round(adv + (this.hvar
            ? this.hvar(gid, coords)
            : dx[n + 1] - dx[n]));
        }
        return {
          cmds: contoursToCmds(contours),
          adv: adv
        };
      }
      comps = g.comps;
      if (coords && this.gvar) {
        n = comps.length;
        pts = comps.map(function(it){
          return [it.dx, it.dy];
        }).concat([[0, 0], [adv, 0], [0, 0], [0, 0]]);
        ref$ = glyphDeltas(this.gvar, gid, coords, pts, null), dx = ref$[0], dy = ref$[1];
        comps = comps.map(function(c, i){
          var ref$;
          return ref$ = import$({}, c), ref$.dx = c.dx + dx[i], ref$.dy = c.dy + dy[i], ref$;
        });
        adv = Math.round(adv + (this.hvar
          ? this.hvar(gid, coords)
          : dx[n + 1] - dx[n]));
      }
      cmds = [];
      if (depth > 8) {
        return {
          cmds: cmds,
          adv: adv
        };
      }
      for (i$ = 0, len$ = comps.length; i$ < len$; ++i$) {
        c = comps[i$];
        sub = this.glyfOutline(c.gid, coords, depth + 1).cmds;
        ref$ = c.m, a = ref$[0], b = ref$[1], cc = ref$[2], d = ref$[3];
        for (j$ = 0, len1$ = sub.length; j$ < len1$; ++j$) {
          p = sub[j$];
          q = {
            type: p.type
          };
          for (k$ = 0, len2$ = (ref$ = [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']]).length; k$ < len2$; ++k$) {
            ref1$ = ref$[k$], kx = ref1$[0], ky = ref1$[1];
            if (p[kx] != null) {
              q[kx] = p[kx] * a + p[ky] * cc + c.dx;
              q[ky] = p[kx] * b + p[ky] * d + c.dy;
            }
          }
          cmds.push(q);
        }
      }
      return {
        cmds: cmds,
        adv: adv
      };
    };
    Font.prototype.phantomDelta = function(gid, coords){
      var adv, dx;
      if (this.hvar) {
        return Math.round(this.hvar(gid, coords));
      }
      adv = this.adv[gid];
      dx = glyphDeltas(this.gvar, gid, coords, [[0, 0], [adv, 0], [0, 0], [0, 0]], null)[0];
      return Math.round(dx[1] - dx[0]);
    };
    return Font;
  }());
  effects = {};
  register = function(e){
    return effects[e.key] = e;
  };
  defaults = function(e){
    var n, ref$, v, resultObj$ = {};
    for (n in ref$ = e.params || {}) {
      v = ref$[n];
      resultObj$[n] = v.value;
    }
    return resultObj$;
  };
  make = function(opt){
    var font, e, params, upm, tol, batch, loc, name, n, todo, gids, s, want, i$, len$, g, codeOf, k, ref$, out, errors, i, step;
    font = opt.font;
    e = typeof opt.effect === 'function'
      ? {
        run: opt.effect
      }
      : typeof opt.effect === 'string'
        ? effects[opt.effect]
        : opt.effect;
    if (!e) {
      return Promise.reject(new Error("unknown effect: " + opt.effect));
    }
    params = import$(import$({}, defaults(e)), opt.params || {});
    upm = font.upm;
    tol = opt.tol || upm / 1000;
    batch = opt.batch || 40;
    loc = font.variable() ? opt.loc || {} : null;
    name = opt.name || {};
    if (!name.family) {
      return Promise.reject(new Error("name.family is required"));
    }
    n = font.count;
    todo = opt.codes
      ? (gids = [0].concat(opt.codes.map(function(it){
        return font.cmap[it];
      }).filter(function(it){
        return it != null;
      })), s = gsubClosure(font.raw && font.raw.tables.GSUB, gids), Array.from(s).filter((function(it){
        return it < n;
      })).sort(function(a, b){
        return a - b;
      }))
      : (function(){
        var i$, to$, results$ = [];
        for (i$ = 0, to$ = n; i$ < to$; ++i$) {
          results$.push(i$);
        }
        return results$;
      }());
    want = new Uint8Array(n);
    for (i$ = 0, len$ = todo.length; i$ < len$; ++i$) {
      g = todo[i$];
      want[g] = 1;
    }
    codeOf = {};
    for (k in ref$ = font.cmap) {
      g = ref$[k];
      codeOf[g] == null && (codeOf[g] = +k);
    }
    out = new Array(n);
    errors = [];
    i = 0;
    step = function(){
      var end, g, ref$, cmds, adv, err;
      end = Math.min(n, i + batch);
      while (i < end) {
        g = i++;
        if (!want[g]) {
          out[g] = {
            contours: [],
            adv: font.advance(g, loc)
          };
          continue;
        }
        try {
          ref$ = font.outline(g, loc), cmds = ref$.cmds, adv = ref$.adv;
          cmds = cmds.length && !(g === 0 && opt.keepNotdef !== false) ? e.run(cmds, {
            upm: upm,
            adv: adv,
            gid: g,
            code: (ref$ = codeOf[g]) != null
              ? ref$
              : 0x110000 + g,
            p: params,
            font: font
          }) : cmds;
          out[g] = {
            contours: cmdsToContours(cmds, tol),
            adv: adv
          };
        } catch (e$) {
          err = e$;
          errors.push({
            gid: g,
            error: err.message || err + ""
          });
          out[g] = {
            contours: [],
            adv: font.advance(g, loc)
          };
        }
      }
      if (opt.progress) {
        opt.progress(i, n);
      }
      if (i < n) {
        return tick().then(step);
      } else {
        return Promise.resolve();
      }
    };
    return step().then(function(){
      var buffer;
      buffer = assemble(font, out, {
        name: name,
        loc: loc,
        codes: opt.codes,
        want: want
      });
      return {
        buffer: buffer,
        family: name.family,
        glyphs: todo.length,
        size: buffer.byteLength,
        errors: errors
      };
    });
  };
  assemble = function(font, out, arg$){
    var name, loc, codes, want, n, glyf, loca, hmtx, bb, ref$, maxPts, maxCt, maxAdv, minLsb, minRsb, maxExt, i$, g, o, enc, adv, lsb, x0, y0, x1, y1, t, len$, k, head, hv, secs, hhea, dv, m, map, os2, gd, x, recs, old, style, full, set, id, pv, names, p;
    name = arg$.name, loc = arg$.loc, codes = arg$.codes, want = arg$.want;
    n = font.count;
    glyf = new Writer();
    loca = new Writer();
    hmtx = new Writer();
    bb = [Infinity, Infinity, -Infinity, -Infinity];
    ref$ = [0, 0, 0, Infinity, Infinity, -Infinity], maxPts = ref$[0], maxCt = ref$[1], maxAdv = ref$[2], minLsb = ref$[3], minRsb = ref$[4], maxExt = ref$[5];
    for (i$ = 0; i$ < n; ++i$) {
      g = i$;
      o = out[g];
      enc = encodeGlyph(o.contours);
      loca.u32(glyf.pos);
      glyf.bytes(enc.data);
      adv = Math.max(0, Math.round(o.adv));
      lsb = enc.bbox ? enc.bbox[0] : 0;
      hmtx.u16(adv);
      hmtx.i16(lsb);
      maxAdv >= adv || (maxAdv = adv);
      if (enc.bbox) {
        ref$ = enc.bbox, x0 = ref$[0], y0 = ref$[1], x1 = ref$[2], y1 = ref$[3];
        bb = [Math.min(bb[0], x0), Math.min(bb[1], y0), Math.max(bb[2], x1), Math.max(bb[3], y1)];
        maxPts >= (ref$ = enc.points) || (maxPts = ref$);
        maxCt >= (ref$ = enc.contours) || (maxCt = ref$);
        minLsb <= x0 || (minLsb = x0);
        minRsb <= (ref$ = adv - x1) || (minRsb = ref$);
        maxExt >= x1 || (maxExt = x1);
      }
    }
    loca.u32(glyf.pos);
    if (!isFinite(bb[0])) {
      bb = [0, 0, 0, 0];
      minLsb = minRsb = maxExt = 0;
    }
    t = font.raw
      ? import$({}, font.raw.tables)
      : skeleton(font);
    for (i$ = 0, len$ = (ref$ = DROP).length; i$ < len$; ++i$) {
      k = ref$[i$];
      delete t[k];
    }
    t.glyf = glyf.done();
    t.loca = loca.done();
    t.hmtx = hmtx.done();
    head = t.head.slice();
    hv = new DataView(head.buffer);
    secs = Math.floor(Date.now() / 1000) + 2082844800;
    hv.setUint32(28, Math.floor(secs / 4294967296));
    hv.setUint32(32, secs >>> 0);
    if (!hv.getUint32(20) && !hv.getUint32(24)) {
      hv.setUint32(20, Math.floor(secs / 4294967296));
      hv.setUint32(24, secs >>> 0);
    }
    hv.setInt16(36, bb[0]);
    hv.setInt16(38, bb[1]);
    hv.setInt16(40, bb[2]);
    hv.setInt16(42, bb[3]);
    hv.setInt16(50, 1);
    hv.setInt16(52, 0);
    t.head = head;
    hhea = t.hhea.slice();
    dv = new DataView(hhea.buffer);
    dv.setUint16(10, maxAdv);
    dv.setInt16(12, minLsb);
    dv.setInt16(14, minRsb);
    dv.setInt16(16, maxExt);
    dv.setUint16(34, n);
    t.hhea = hhea;
    m = new Writer();
    m.u32(0x00010000);
    m.u16(n);
    m.u16(maxPts);
    m.u16(maxCt);
    m.u16(0);
    m.u16(0);
    m.u16(2);
    m.u16(0);
    m.u16(0);
    m.u16(0);
    m.u16(0);
    m.u16(0);
    m.u16(0);
    m.u16(0);
    m.u16(0);
    t.maxp = m.done();
    if (codes || !font.raw) {
      map = {};
      for (k in ref$ = font.cmap) {
        g = ref$[k];
        if (want[g]) {
          map[k] = g;
        }
      }
      t.cmap = buildCmap(map);
    }
    if (font.raw && font.variable()) {
      if (loc && loc.wght != null && t['OS/2']) {
        os2 = t['OS/2'].slice();
        new DataView(os2.buffer).setUint16(4, Math.max(1, Math.min(1000, Math.round(loc.wght))));
        t['OS/2'] = os2;
      }
      if (t.GDEF && new Reader(t.GDEF).seek(2).u16() >= 3 && t.GDEF.length >= 18) {
        gd = t.GDEF.slice();
        new DataView(gd.buffer).setUint32(14, 0);
        t.GDEF = gd;
      }
      for (i$ = 0, len$ = (ref$ = ['GSUB', 'GPOS']).length; i$ < len$; ++i$) {
        k = ref$[i$];
        if (t[k] && new Reader(t[k]).seek(2).u16() >= 1 && t[k].length >= 14) {
          x = t[k].slice();
          new DataView(x.buffer).setUint32(10, 0);
          t[k] = x;
        }
      }
    }
    recs = font.raw && t.name
      ? parseName(t.name)
      : [];
    old = font.names;
    style = name.style || 'Regular';
    full = style === 'Regular'
      ? name.family
      : name.family + " " + style;
    set = {
      1: name.family,
      2: style,
      3: full + ";" + hash([name.family, style, Date.now()]),
      4: full,
      6: psName(full.replace(/\s+/g, '-'))
    };
    if (name.copyright) {
      set[0] = [old.copyright, name.copyright].filter(function(it){
        return it;
      }).join('\n');
    }
    if (name.description) {
      set[10] = name.description;
    }
    if (!old.license && name.license) {
      set[13] = name.license;
    }
    if (!old.licenseURL && name.licenseURL) {
      set[14] = name.licenseURL;
    }
    if (!font.raw) {
      for (k in ref$ = {
        copyright: 0,
        version: 5,
        designer: 9,
        license: 13,
        licenseURL: 14
      }) {
        id = ref$[k];
        if (old[k] && set[id] == null) {
          set[id] = old[k];
        }
      }
      set[5] == null && (set[5] = 'Version 1.000');
    }
    t.name = buildName(recs, set);
    pv = t.post && new Reader(t.post).u32();
    if (t.post && (pv !== 0x00020000 || !font.raw || font.format !== 'glyf')) {
      names = n + 258 <= 32767
        ? (function(){
          var i$, to$, results$ = [];
          for (i$ = 0, to$ = n; i$ < to$; ++i$) {
            g = i$;
            results$.push(font.otf.glyphs.get(g).name || '');
          }
          return results$;
        }())
        : [];
      if (names.length && names.every(function(it){
        return it;
      })) {
        t.post = buildPost(t.post, names);
      } else if (pv !== 0x00030000) {
        p = t.post.slice(0, 32);
        new DataView(p.buffer).setUint32(0, 0x00030000);
        t.post = p;
      }
    }
    return writeSfnt({
      version: 0x00010000,
      tables: t
    });
  };
  buildPost = function(header, names){
    var w, i$, len$, i, nm, b, ret;
    w = new Writer();
    w.bytes(header.slice(0, 32));
    w.u16(names.length);
    for (i$ = 0, len$ = names.length; i$ < len$; ++i$) {
      i = i$;
      nm = names[i$];
      w.u16(258 + i);
    }
    for (i$ = 0, len$ = names.length; i$ < len$; ++i$) {
      nm = names[i$];
      b = Array.from(nm.slice(0, 255)).map(fn$);
      w.u8_(b.length);
      w.bytes(b);
    }
    ret = w.done();
    new DataView(ret.buffer).setUint32(0, 0x00020000);
    return ret;
    function fn$(it){
      return it.charCodeAt(0) & 0x7F;
    }
  };
  skeleton = function(font){
    var o, ts, head, i$, i, hh, hhea, s, v, os2, ref$, len$, k, pt, post;
    o = font.otf;
    ts = o.tables;
    head = new Writer();
    head.u32(0x00010000);
    head.u32(0x00010000);
    head.u32(0);
    head.u32(0x5F0F3CF5);
    head.u16((ts.head && ts.head.flags) || 3);
    head.u16(font.upm);
    for (i$ = 0; i$ < 4; ++i$) {
      i = i$;
      head.u32(0);
    }
    for (i$ = 0; i$ < 4; ++i$) {
      i = i$;
      head.i16(0);
    }
    head.u16((ts.head && ts.head.macStyle) || 0);
    head.u16(8);
    head.i16(2);
    head.i16(1);
    head.i16(0);
    hh = ts.hhea || {};
    hhea = new Writer();
    hhea.u32(0x00010000);
    hhea.i16(o.ascender || 0);
    hhea.i16(o.descender || 0);
    hhea.i16(hh.lineGap || 0);
    hhea.u16(0);
    hhea.i16(0);
    hhea.i16(0);
    hhea.i16(0);
    hhea.i16(1);
    hhea.i16(0);
    hhea.i16(0);
    for (i$ = 0; i$ < 5; ++i$) {
      i = i$;
      hhea.i16(0);
    }
    hhea.u16(0);
    s = ts.os2 || {};
    v = function(k, d){
      d == null && (d = 0);
      if (s[k] != null) {
        return s[k];
      } else {
        return d;
      }
    };
    os2 = new Writer();
    os2.u16(4);
    os2.i16(v('xAvgCharWidth', font.upm / 2));
    os2.u16(v('usWeightClass', 400));
    os2.u16(v('usWidthClass', 5));
    os2.u16(0);
    for (i$ = 0, len$ = (ref$ = ['ySubscriptXSize', 'ySubscriptYSize', 'ySubscriptXOffset', 'ySubscriptYOffset', 'ySuperscriptXSize', 'ySuperscriptYSize', 'ySuperscriptXOffset', 'ySuperscriptYOffset', 'yStrikeoutSize', 'yStrikeoutPosition']).length; i$ < len$; ++i$) {
      k = ref$[i$];
      os2.i16(v(k));
    }
    os2.i16(v('sFamilyClass'));
    for (i$ = 0; i$ < 10; ++i$) {
      i = i$;
      os2.u8_(0);
    }
    for (i$ = 1; i$ <= 4; ++i$) {
      i = i$;
      os2.u32(v("ulUnicodeRange" + i));
    }
    os2.tag('XFCR');
    os2.u16(v('fsSelection', 64));
    os2.u16(v('usFirstCharIndex', 32));
    os2.u16(v('usLastCharIndex', 0xFFFF));
    os2.i16(v('sTypoAscender', o.ascender));
    os2.i16(v('sTypoDescender', o.descender));
    os2.i16(v('sTypoLineGap'));
    os2.u16(v('usWinAscent', Math.max(0, o.ascender)));
    os2.u16(v('usWinDescent', Math.max(0, -o.descender)));
    os2.u32(v('ulCodePageRange1', 1));
    os2.u32(v('ulCodePageRange2'));
    os2.i16(v('sxHeight', Math.round(font.upm / 2)));
    os2.i16(v('sCapHeight', Math.round(font.upm * 0.7)));
    os2.u16(0);
    os2.u16(32);
    os2.u16(0);
    pt = ts.post || {};
    post = new Writer();
    post.u32(0x00030000);
    post.i32(Math.round((pt.italicAngle || 0) * 65536));
    post.i16(pt.underlinePosition || 0);
    post.i16(pt.underlineThickness || 0);
    post.u32(pt.isFixedPitch || 0);
    post.u32(0);
    post.u32(0);
    post.u32(0);
    post.u32(0);
    return {
      head: head.done(),
      hhea: hhea.done(),
      'OS/2': os2.done(),
      post: post.done()
    };
  };
  WEIGHTCHARS = 'nolHEIu一口中永';
  weight = function(font, loc){
    var ws, i$, ref$, len$, ch, g, cmds, e, polys, a, j$, len1$, i, p, depth, per, k$, len2$, q;
    ws = [];
    for (i$ = 0, len$ = (ref$ = Array.from(WEIGHTCHARS)).length; i$ < len$; ++i$) {
      ch = ref$[i$];
      g = font.glyphOf(ch.codePointAt(0));
      if (!g) {
        continue;
      }
      cmds = (fn$());
      if (!(cmds && cmds.length)) {
        continue;
      }
      polys = toPolys(cmds, font.upm / 50);
      a = 0;
      for (j$ = 0, len1$ = polys.length; j$ < len1$; ++j$) {
        i = j$;
        p = polys[j$];
        depth = polys.filter(fn1$).length;
        a += (depth % 2 ? -1 : 1) * Math.abs(area(p));
      }
      per = 0;
      for (j$ = 0, len1$ = polys.length; j$ < len1$; ++j$) {
        p = polys[j$];
        for (k$ = 0, len2$ = p.length; k$ < len2$; ++k$) {
          i = k$;
          q = p[k$];
          per += Math.hypot(p[(i + 1) % p.length][0] - q[0], p[(i + 1) % p.length][1] - q[1]);
        }
      }
      if (per > 0 && a > 0) {
        ws.push(2 * a / per / font.upm);
      }
    }
    if (!ws.length) {
      return null;
    }
    ws.sort(function(a, b){
      return a - b;
    });
    return ws[Math.floor(ws.length / 2)];
    function fn$(){
      try {
        return font.outline(g, loc).cmds;
      } catch (e$) {
        e = e$;
        return null;
      }
    }
    function fn1$(q, j){
      return j !== i && inside(p[0][0], p[0][1], q);
    }
  };
  xfcraft = {
    init: function(opt){
      opt == null && (opt = {});
      return pkInit(opt.wasm);
    },
    open: function(src){
      return new Font(src);
    },
    Font: Font,
    make: make,
    register: register,
    effects: effects,
    defaults: defaults,
    hash: hash,
    weight: weight,
    lib: lib,
    sfnt: {
      parse: parseSfnt,
      write: writeSfnt,
      Reader: Reader,
      Writer: Writer
    },
    glyf: {
      parse: parseGlyph,
      toCmds: contoursToCmds,
      fromCmds: cmdsToContours,
      encode: encodeGlyph
    }
  };
  if (typeof module != 'undefined' && module !== null) {
    module.exports = xfcraft;
  } else if (typeof window != 'undefined' && window !== null) {
    window.xfcraft = xfcraft;
  }
  function import$(obj, src){
    var own = {}.hasOwnProperty;
    for (var key in src) if (own.call(src, key)) obj[key] = src[key];
    return obj;
  }
  function in$(x, xs){
    var i = -1, l = xs.length >>> 0;
    while (++i < l) if (x === xs[i]) return true;
    return false;
  }
}).call(this);
