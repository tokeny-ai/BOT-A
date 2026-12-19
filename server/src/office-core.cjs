// Standalone snapshot of the Tokeny slide layout and OOXML engine.
/* MIT License

Copyright (c) 2026 Arjun Barrett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. */
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// <stdin>
var stdin_exports = {};
__export(stdin_exports, {
  compileLayoutsToPptxBuffer: () => compileLayoutsToPptxBuffer,
  computeSlideLayout: () => computeSlideLayout,
  strFromU8: () => strFromU8,
  strToU8: () => strToU8,
  unzipSync: () => unzipSync,
  zipSync: () => zipSync
});
module.exports = __toCommonJS(stdin_exports);

// ../electron/services/presentation/slideDsl/ooxmlWriter.ts
var crypto = __toESM(require("node:crypto"), 1);
var fs = __toESM(require("node:fs"), 1);
var path2 = __toESM(require("node:path"), 1);

// ../node_modules/.pnpm/fflate@0.8.3/node_modules/fflate/esm/index.mjs
var import_module = require("module");
var require2 = (0, import_module.createRequire)("/");
var _a;
var Worker;
var isMarkedAsUntransferable;
try {
  _a = require2("worker_threads"), Worker = _a.Worker, isMarkedAsUntransferable = _a.isMarkedAsUntransferable;
} catch (e) {
}
var u8 = Uint8Array;
var u16 = Uint16Array;
var i32 = Int32Array;
var fleb = new u8([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0,
  /* unused */
  0,
  0,
  /* impossible */
  0
]);
var fdeb = new u8([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13,
  /* unused */
  0,
  0
]);
var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
var freb = function(eb, start) {
  var b = new u16(31);
  for (var i = 0; i < 31; ++i) {
    b[i] = start += 1 << eb[i - 1];
  }
  var r = new i32(b[30]);
  for (var i = 1; i < 30; ++i) {
    for (var j = b[i]; j < b[i + 1]; ++j) {
      r[j] = j - b[i] << 5 | i;
    }
  }
  return { b, r };
};
var _a = freb(fleb, 2);
var fl = _a.b;
var revfl = _a.r;
fl[28] = 258, revfl[258] = 28;
var _b = freb(fdeb, 0);
var fd = _b.b;
var revfd = _b.r;
var rev = new u16(32768);
for (i = 0; i < 32768; ++i) {
  x2 = (i & 43690) >> 1 | (i & 21845) << 1;
  x2 = (x2 & 52428) >> 2 | (x2 & 13107) << 2;
  x2 = (x2 & 61680) >> 4 | (x2 & 3855) << 4;
  rev[i] = ((x2 & 65280) >> 8 | (x2 & 255) << 8) >> 1;
}
var x2;
var i;
var hMap = function(cd, mb, r) {
  var s = cd.length;
  var i = 0;
  var l = new u16(mb);
  for (; i < s; ++i) {
    if (cd[i])
      ++l[cd[i] - 1];
  }
  var le = new u16(mb);
  for (i = 1; i < mb; ++i) {
    le[i] = le[i - 1] + l[i - 1] << 1;
  }
  var co;
  if (r) {
    co = new u16(1 << mb);
    var rvb = 15 - mb;
    for (i = 0; i < s; ++i) {
      if (cd[i]) {
        var sv = i << 4 | cd[i];
        var r_1 = mb - cd[i];
        var v = le[cd[i] - 1]++ << r_1;
        for (var m = v | (1 << r_1) - 1; v <= m; ++v) {
          co[rev[v] >> rvb] = sv;
        }
      }
    }
  } else {
    co = new u16(s);
    for (i = 0; i < s; ++i) {
      if (cd[i]) {
        co[i] = rev[le[cd[i] - 1]++] >> 15 - cd[i];
      }
    }
  }
  return co;
};
var flt = new u8(288);
for (i = 0; i < 144; ++i)
  flt[i] = 8;
var i;
for (i = 144; i < 256; ++i)
  flt[i] = 9;
var i;
for (i = 256; i < 280; ++i)
  flt[i] = 7;
var i;
for (i = 280; i < 288; ++i)
  flt[i] = 8;
var i;
var fdt = new u8(32);
for (i = 0; i < 32; ++i)
  fdt[i] = 5;
var i;
var flm = /* @__PURE__ */ hMap(flt, 9, 0);
var flrm = /* @__PURE__ */ hMap(flt, 9, 1);
var fdm = /* @__PURE__ */ hMap(fdt, 5, 0);
var fdrm = /* @__PURE__ */ hMap(fdt, 5, 1);
var max = function(a) {
  var m = a[0];
  for (var i = 1; i < a.length; ++i) {
    if (a[i] > m)
      m = a[i];
  }
  return m;
};
var bits = function(d, p, m) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8) >> (p & 7) & m;
};
var bits16 = function(d, p) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8 | d[o + 2] << 16) >> (p & 7);
};
var shft = function(p) {
  return (p + 7) / 8 | 0;
};
var slc = function(v, s, e) {
  if (s == null || s < 0)
    s = 0;
  if (e == null || e > v.length)
    e = v.length;
  return new u8(v.subarray(s, e));
};
var ec = [
  "unexpected EOF",
  "invalid block type",
  "invalid length/literal",
  "invalid distance",
  "stream finished",
  "no stream handler",
  ,
  // determined by compression function
  "no callback",
  "invalid UTF-8 data",
  "extra field too long",
  "date not in range 1980-2099",
  "filename too long",
  "stream finishing",
  "invalid zip data"
  // determined by unknown compression method
];
var err = function(ind, msg, nt) {
  var e = new Error(msg || ec[ind]);
  e.code = ind;
  if (Error.captureStackTrace)
    Error.captureStackTrace(e, err);
  if (!nt)
    throw e;
  return e;
};
var inflt = function(dat, st, buf, dict) {
  var sl = dat.length, dl = dict ? dict.length : 0;
  if (!sl || st.f && !st.l)
    return buf || new u8(0);
  var noBuf = !buf;
  var resize = noBuf || st.i != 2;
  var noSt = st.i;
  if (noBuf)
    buf = new u8(sl * 3);
  var cbuf = function(l2) {
    var bl = buf.length;
    if (l2 > bl) {
      var nbuf = new u8(Math.max(bl * 2, l2));
      nbuf.set(buf);
      buf = nbuf;
    }
  };
  var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, lm = st.l, dm = st.d, lbt = st.m, dbt = st.n;
  var tbts = sl * 8;
  do {
    if (!lm) {
      final = bits(dat, pos, 1);
      var type = bits(dat, pos + 1, 3);
      pos += 3;
      if (!type) {
        var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
        if (t > sl) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + l);
        buf.set(dat.subarray(s, t), bt);
        st.b = bt += l, st.p = pos = t * 8, st.f = final;
        continue;
      } else if (type == 1)
        lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
      else if (type == 2) {
        var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
        var tl = hLit + bits(dat, pos + 5, 31) + 1;
        pos += 14;
        var ldt = new u8(tl);
        var clt = new u8(19);
        for (var i = 0; i < hcLen; ++i) {
          clt[clim[i]] = bits(dat, pos + i * 3, 7);
        }
        pos += hcLen * 3;
        var clb = max(clt), clbmsk = (1 << clb) - 1;
        var clm = hMap(clt, clb, 1);
        for (var i = 0; i < tl; ) {
          var r = clm[bits(dat, pos, clbmsk)];
          pos += r & 15;
          var s = r >> 4;
          if (s < 16) {
            ldt[i++] = s;
          } else {
            var c = 0, n = 0;
            if (s == 16)
              n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i - 1];
            else if (s == 17)
              n = 3 + bits(dat, pos, 7), pos += 3;
            else if (s == 18)
              n = 11 + bits(dat, pos, 127), pos += 7;
            while (n--)
              ldt[i++] = c;
          }
        }
        var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
        lbt = max(lt);
        dbt = max(dt);
        lm = hMap(lt, lbt, 1);
        dm = hMap(dt, dbt, 1);
      } else
        err(1);
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
    }
    if (resize)
      cbuf(bt + 131072);
    var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
    var lpos = pos;
    for (; ; lpos = pos) {
      var c = lm[bits16(dat, pos) & lms], sym = c >> 4;
      pos += c & 15;
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
      if (!c)
        err(2);
      if (sym < 256)
        buf[bt++] = sym;
      else if (sym == 256) {
        lpos = pos, lm = null;
        break;
      } else {
        var add = sym - 254;
        if (sym > 264) {
          var i = sym - 257, b = fleb[i];
          add = bits(dat, pos, (1 << b) - 1) + fl[i];
          pos += b;
        }
        var d = dm[bits16(dat, pos) & dms], dsym = d >> 4;
        if (!d)
          err(3);
        pos += d & 15;
        var dt = fd[dsym];
        if (dsym > 3) {
          var b = fdeb[dsym];
          dt += bits16(dat, pos) & (1 << b) - 1, pos += b;
        }
        if (pos > tbts) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + 131072);
        var end = bt + add;
        if (bt < dt) {
          var shift = dl - dt, dend = Math.min(dt, end);
          if (shift + bt < 0)
            err(3);
          for (; bt < dend; ++bt)
            buf[bt] = dict[shift + bt];
        }
        for (; bt < end; ++bt)
          buf[bt] = buf[bt - dt];
      }
    }
    st.l = lm, st.p = lpos, st.b = bt, st.f = final;
    if (lm)
      final = 1, st.m = lbt, st.d = dm, st.n = dbt;
  } while (!final);
  return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
};
var wbits = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
};
var wbits16 = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
  d[o + 2] |= v >> 16;
};
var hTree = function(d, mb) {
  var t = [];
  for (var i = 0; i < d.length; ++i) {
    if (d[i])
      t.push({ s: i, f: d[i] });
  }
  var s = t.length;
  var t2 = t.slice();
  if (!s)
    return { t: et, l: 0 };
  if (s == 1) {
    var v = new u8(t[0].s + 1);
    v[t[0].s] = 1;
    return { t: v, l: 1 };
  }
  t.sort(function(a, b) {
    return a.f - b.f;
  });
  t.push({ s: -1, f: 25001 });
  var l = t[0], r = t[1], i0 = 0, i1 = 1, i2 = 2;
  t[0] = { s: -1, f: l.f + r.f, l, r };
  while (i1 != s - 1) {
    l = t[t[i0].f < t[i2].f ? i0++ : i2++];
    r = t[i0 != i1 && t[i0].f < t[i2].f ? i0++ : i2++];
    t[i1++] = { s: -1, f: l.f + r.f, l, r };
  }
  var maxSym = t2[0].s;
  for (var i = 1; i < s; ++i) {
    if (t2[i].s > maxSym)
      maxSym = t2[i].s;
  }
  var tr = new u16(maxSym + 1);
  var mbt = ln(t[i1 - 1], tr, 0);
  if (mbt > mb) {
    var i = 0, dt = 0;
    var lft = mbt - mb, cst = 1 << lft;
    t2.sort(function(a, b) {
      return tr[b.s] - tr[a.s] || a.f - b.f;
    });
    for (; i < s; ++i) {
      var i2_1 = t2[i].s;
      if (tr[i2_1] > mb) {
        dt += cst - (1 << mbt - tr[i2_1]);
        tr[i2_1] = mb;
      } else
        break;
    }
    dt >>= lft;
    while (dt > 0) {
      var i2_2 = t2[i].s;
      if (tr[i2_2] < mb)
        dt -= 1 << mb - tr[i2_2]++ - 1;
      else
        ++i;
    }
    for (; i >= 0 && dt; --i) {
      var i2_3 = t2[i].s;
      if (tr[i2_3] == mb) {
        --tr[i2_3];
        ++dt;
      }
    }
    mbt = mb;
  }
  return { t: new u8(tr), l: mbt };
};
var ln = function(n, l, d) {
  return n.s == -1 ? Math.max(ln(n.l, l, d + 1), ln(n.r, l, d + 1)) : l[n.s] = d;
};
var lc = function(c) {
  var s = c.length;
  while (s && !c[--s])
    ;
  var cl = new u16(++s);
  var cli = 0, cln = c[0], cls = 1;
  var w = function(v) {
    cl[cli++] = v;
  };
  for (var i = 1; i <= s; ++i) {
    if (c[i] == cln && i != s)
      ++cls;
    else {
      if (!cln && cls > 2) {
        for (; cls > 138; cls -= 138)
          w(32754);
        if (cls > 2) {
          w(cls > 10 ? cls - 11 << 5 | 28690 : cls - 3 << 5 | 12305);
          cls = 0;
        }
      } else if (cls > 3) {
        w(cln), --cls;
        for (; cls > 6; cls -= 6)
          w(8304);
        if (cls > 2)
          w(cls - 3 << 5 | 8208), cls = 0;
      }
      while (cls--)
        w(cln);
      cls = 1;
      cln = c[i];
    }
  }
  return { c: cl.subarray(0, cli), n: s };
};
var clen = function(cf, cl) {
  var l = 0;
  for (var i = 0; i < cl.length; ++i)
    l += cf[i] * cl[i];
  return l;
};
var wfblk = function(out, pos, dat) {
  var s = dat.length;
  var o = shft(pos + 2);
  out[o] = s & 255;
  out[o + 1] = s >> 8;
  out[o + 2] = out[o] ^ 255;
  out[o + 3] = out[o + 1] ^ 255;
  for (var i = 0; i < s; ++i)
    out[o + i + 4] = dat[i];
  return (o + 4 + s) * 8;
};
var wblk = function(dat, out, final, syms, lf, df, eb, li, bs, bl, p) {
  wbits(out, p++, final);
  ++lf[256];
  var _a2 = hTree(lf, 15), dlt = _a2.t, mlb = _a2.l;
  var _b2 = hTree(df, 15), ddt = _b2.t, mdb = _b2.l;
  var _c = lc(dlt), lclt = _c.c, nlc = _c.n;
  var _d = lc(ddt), lcdt = _d.c, ndc = _d.n;
  var lcfreq = new u16(19);
  for (var i = 0; i < lclt.length; ++i)
    ++lcfreq[lclt[i] & 31];
  for (var i = 0; i < lcdt.length; ++i)
    ++lcfreq[lcdt[i] & 31];
  var _e = hTree(lcfreq, 7), lct = _e.t, mlcb = _e.l;
  var nlcc = 19;
  for (; nlcc > 4 && !lct[clim[nlcc - 1]]; --nlcc)
    ;
  var flen = bl + 5 << 3;
  var ftlen = clen(lf, flt) + clen(df, fdt) + eb;
  var dtlen = clen(lf, dlt) + clen(df, ddt) + eb + 14 + 3 * nlcc + clen(lcfreq, lct) + 2 * lcfreq[16] + 3 * lcfreq[17] + 7 * lcfreq[18];
  if (bs >= 0 && flen <= ftlen && flen <= dtlen)
    return wfblk(out, p, dat.subarray(bs, bs + bl));
  var lm, ll, dm, dl;
  wbits(out, p, 1 + (dtlen < ftlen)), p += 2;
  if (dtlen < ftlen) {
    lm = hMap(dlt, mlb, 0), ll = dlt, dm = hMap(ddt, mdb, 0), dl = ddt;
    var llm = hMap(lct, mlcb, 0);
    wbits(out, p, nlc - 257);
    wbits(out, p + 5, ndc - 1);
    wbits(out, p + 10, nlcc - 4);
    p += 14;
    for (var i = 0; i < nlcc; ++i)
      wbits(out, p + 3 * i, lct[clim[i]]);
    p += 3 * nlcc;
    var lcts = [lclt, lcdt];
    for (var it = 0; it < 2; ++it) {
      var clct = lcts[it];
      for (var i = 0; i < clct.length; ++i) {
        var len = clct[i] & 31;
        wbits(out, p, llm[len]), p += lct[len];
        if (len > 15)
          wbits(out, p, clct[i] >> 5 & 127), p += clct[i] >> 12;
      }
    }
  } else {
    lm = flm, ll = flt, dm = fdm, dl = fdt;
  }
  for (var i = 0; i < li; ++i) {
    var sym = syms[i];
    if (sym > 255) {
      var len = sym >> 18 & 31;
      wbits16(out, p, lm[len + 257]), p += ll[len + 257];
      if (len > 7)
        wbits(out, p, sym >> 23 & 31), p += fleb[len];
      var dst = sym & 31;
      wbits16(out, p, dm[dst]), p += dl[dst];
      if (dst > 3)
        wbits16(out, p, sym >> 5 & 8191), p += fdeb[dst];
    } else {
      wbits16(out, p, lm[sym]), p += ll[sym];
    }
  }
  wbits16(out, p, lm[256]);
  return p + ll[256];
};
var deo = /* @__PURE__ */ new i32([65540, 131080, 131088, 131104, 262176, 1048704, 1048832, 2114560, 2117632]);
var et = /* @__PURE__ */ new u8(0);
var dflt = function(dat, lvl, plvl, pre, post, st) {
  var s = st.z || dat.length;
  var o = new u8(pre + s + 5 * (1 + Math.ceil(s / 7e3)) + post);
  var w = o.subarray(pre, o.length - post);
  var lst = st.l;
  var pos = (st.r || 0) & 7;
  if (lvl) {
    if (pos)
      w[0] = st.r >> 3;
    var opt = deo[lvl - 1];
    var n = opt >> 13, c = opt & 8191;
    var msk_1 = (1 << plvl) - 1;
    var prev = st.p || new u16(32768), head = st.h || new u16(msk_1 + 1);
    var bs1_1 = Math.ceil(plvl / 3), bs2_1 = 2 * bs1_1;
    var hsh = function(i2) {
      return (dat[i2] ^ dat[i2 + 1] << bs1_1 ^ dat[i2 + 2] << bs2_1) & msk_1;
    };
    var syms = new i32(25e3);
    var lf = new u16(288), df = new u16(32);
    var lc_1 = 0, eb = 0, i = st.i || 0, li = 0, wi = st.w || 0, bs = 0;
    for (; i + 2 < s; ++i) {
      var hv = hsh(i);
      var imod = i & 32767, pimod = head[hv];
      prev[imod] = pimod;
      head[hv] = imod;
      if (wi <= i) {
        var rem = s - i;
        if ((lc_1 > 7e3 || li > 24576) && (rem > 423 || !lst)) {
          pos = wblk(dat, w, 0, syms, lf, df, eb, li, bs, i - bs, pos);
          li = lc_1 = eb = 0, bs = i;
          for (var j = 0; j < 286; ++j)
            lf[j] = 0;
          for (var j = 0; j < 30; ++j)
            df[j] = 0;
        }
        var l = 2, d = 0, ch_1 = c, dif = imod - pimod & 32767;
        if (rem > 2 && hv == hsh(i - dif)) {
          var maxn = Math.min(n, rem) - 1;
          var maxd = Math.min(32767, i);
          var ml = Math.min(258, rem);
          while (dif <= maxd && --ch_1 && imod != pimod) {
            if (dat[i + l] == dat[i + l - dif]) {
              var nl = 0;
              for (; nl < ml && dat[i + nl] == dat[i + nl - dif]; ++nl)
                ;
              if (nl > l) {
                l = nl, d = dif;
                if (nl > maxn)
                  break;
                var mmd = Math.min(dif, nl - 2);
                var md = 0;
                for (var j = 0; j < mmd; ++j) {
                  var ti = i - dif + j & 32767;
                  var pti = prev[ti];
                  var cd = ti - pti & 32767;
                  if (cd > md)
                    md = cd, pimod = ti;
                }
              }
            }
            imod = pimod, pimod = prev[imod];
            dif += imod - pimod & 32767;
          }
        }
        if (d) {
          syms[li++] = 268435456 | revfl[l] << 18 | revfd[d];
          var lin = revfl[l] & 31, din = revfd[d] & 31;
          eb += fleb[lin] + fdeb[din];
          ++lf[257 + lin];
          ++df[din];
          wi = i + l;
          ++lc_1;
        } else {
          syms[li++] = dat[i];
          ++lf[dat[i]];
        }
      }
    }
    for (i = Math.max(i, wi); i < s; ++i) {
      syms[li++] = dat[i];
      ++lf[dat[i]];
    }
    pos = wblk(dat, w, lst, syms, lf, df, eb, li, bs, i - bs, pos);
    if (!lst) {
      st.r = pos & 7 | w[pos / 8 | 0] << 3;
      pos -= 7;
      st.h = head, st.p = prev, st.i = i, st.w = wi;
    }
  } else {
    for (var i = st.w || 0; i < s + lst; i += 65535) {
      var e = i + 65535;
      if (e >= s) {
        w[pos / 8 | 0] = lst;
        e = s;
      }
      pos = wfblk(w, pos + 1, dat.subarray(i, e));
    }
    st.i = s;
  }
  return slc(o, 0, pre + shft(pos) + post);
};
var crct = /* @__PURE__ */ function() {
  var t = new Int32Array(256);
  for (var i = 0; i < 256; ++i) {
    var c = i, k = 9;
    while (--k)
      c = (c & 1 && -306674912) ^ c >>> 1;
    t[i] = c;
  }
  return t;
}();
var crc = function() {
  var c = -1;
  return {
    p: function(d) {
      var cr = c;
      for (var i = 0; i < d.length; ++i)
        cr = crct[cr & 255 ^ d[i]] ^ cr >>> 8;
      c = cr;
    },
    d: function() {
      return ~c;
    }
  };
};
var dopt = function(dat, opt, pre, post, st) {
  if (!st) {
    st = { l: 1 };
    if (opt.dictionary) {
      var dict = opt.dictionary.subarray(-32768);
      var newDat = new u8(dict.length + dat.length);
      newDat.set(dict);
      newDat.set(dat, dict.length);
      dat = newDat;
      st.w = dict.length;
    }
  }
  return dflt(dat, opt.level == null ? 6 : opt.level, opt.mem == null ? st.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(dat.length))) * 1.5) : 20 : 12 + opt.mem, pre, post, st);
};
var mrg = function(a, b) {
  var o = {};
  for (var k in a)
    o[k] = a[k];
  for (var k in b)
    o[k] = b[k];
  return o;
};
var b2 = function(d, b) {
  return d[b] | d[b + 1] << 8;
};
var b4 = function(d, b) {
  return (d[b] | d[b + 1] << 8 | d[b + 2] << 16 | d[b + 3] << 24) >>> 0;
};
var b8 = function(d, b) {
  return b4(d, b) + b4(d, b + 4) * 4294967296;
};
var wbytes = function(d, b, v) {
  for (; v; ++b)
    d[b] = v, v >>>= 8;
};
function deflateSync(data, opts) {
  return dopt(data, opts || {}, 0, 0);
}
function inflateSync(data, opts) {
  return inflt(data, { i: 2 }, opts && opts.out, opts && opts.dictionary);
}
var fltn = function(d, p, t, o) {
  for (var k in d) {
    var val = d[k], n = p + k, op = o;
    if (Array.isArray(val))
      op = mrg(o, val[1]), val = val[0];
    if (ArrayBuffer.isView(val))
      t[n] = [val, op];
    else {
      t[n += "/"] = [new u8(0), op];
      fltn(val, n, t, o);
    }
  }
};
var te = typeof TextEncoder != "undefined" && /* @__PURE__ */ new TextEncoder();
var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
var tds = 0;
try {
  td.decode(et, { stream: true });
  tds = 1;
} catch (e) {
}
var dutf8 = function(d) {
  for (var r = "", i = 0; ; ) {
    var c = d[i++];
    var eb = (c > 127) + (c > 223) + (c > 239);
    if (i + eb > d.length)
      return { s: r, r: slc(d, i - 1) };
    if (!eb)
      r += String.fromCharCode(c);
    else if (eb == 3) {
      c = ((c & 15) << 18 | (d[i++] & 63) << 12 | (d[i++] & 63) << 6 | d[i++] & 63) - 65536, r += String.fromCharCode(55296 | c >> 10, 56320 | c & 1023);
    } else if (eb & 1)
      r += String.fromCharCode((c & 31) << 6 | d[i++] & 63);
    else
      r += String.fromCharCode((c & 15) << 12 | (d[i++] & 63) << 6 | d[i++] & 63);
  }
};
function strToU8(str, latin1) {
  if (latin1) {
    var ar_1 = new u8(str.length);
    for (var i = 0; i < str.length; ++i)
      ar_1[i] = str.charCodeAt(i);
    return ar_1;
  }
  if (te)
    return te.encode(str);
  var l = str.length;
  var ar = new u8(str.length + (str.length >> 1));
  var ai = 0;
  var w = function(v) {
    ar[ai++] = v;
  };
  for (var i = 0; i < l; ++i) {
    if (ai + 5 > ar.length) {
      var n = new u8(ai + 8 + (l - i << 1));
      n.set(ar);
      ar = n;
    }
    var c = str.charCodeAt(i);
    if (c < 128 || latin1)
      w(c);
    else if (c < 2048)
      w(192 | c >> 6), w(128 | c & 63);
    else if (c > 55295 && c < 57344)
      c = 65536 + (c & 1023 << 10) | str.charCodeAt(++i) & 1023, w(240 | c >> 18), w(128 | c >> 12 & 63), w(128 | c >> 6 & 63), w(128 | c & 63);
    else
      w(224 | c >> 12), w(128 | c >> 6 & 63), w(128 | c & 63);
  }
  return slc(ar, 0, ai);
}
function strFromU8(dat, latin1) {
  if (latin1) {
    var r = "";
    for (var i = 0; i < dat.length; i += 16384)
      r += String.fromCharCode.apply(null, dat.subarray(i, i + 16384));
    return r;
  } else if (td) {
    return td.decode(dat);
  } else {
    var _a2 = dutf8(dat), s = _a2.s, r = _a2.r;
    if (r.length)
      err(8);
    return s;
  }
}
var slzh = function(d, b) {
  return b + 30 + b2(d, b + 26) + b2(d, b + 28);
};
var zh = function(d, b, z) {
  var fnl = b2(d, b + 28), efl = b2(d, b + 30), fn = strFromU8(d.subarray(b + 46, b + 46 + fnl), !(b2(d, b + 8) & 2048)), es = b + 46 + fnl;
  var _a2 = z64hs(d, es, efl, z, b4(d, b + 20), b4(d, b + 24), b4(d, b + 42)), sc = _a2[0], su = _a2[1], off = _a2[2];
  return [b2(d, b + 10), sc, su, fn, es + efl + b2(d, b + 32), off];
};
var z64hs = function(d, b, l, z, sc, su, off) {
  var nsc = sc == 4294967295, nsu = su == 4294967295, noff = off == 4294967295, e = b + l;
  var nf = nsc + nsu + noff;
  if (z && nf) {
    for (; b + 4 < e; b += 4 + b2(d, b + 2)) {
      if (b2(d, b) == 1) {
        return [
          nsc ? b8(d, b + 4 + 8 * nsu) : sc,
          nsu ? b8(d, b + 4) : su,
          noff ? b8(d, b + 4 + 8 * (nsu + nsc)) : off,
          1
        ];
      }
    }
    if (z < 2)
      err(13);
  }
  return [sc, su, off, 0];
};
var exfl = function(ex) {
  var le = 0;
  if (ex) {
    for (var k in ex) {
      var l = ex[k].length;
      if (l > 65535)
        err(9);
      le += l + 4;
    }
  }
  return le;
};
var wzh = function(d, b, f, fn, u, c, ce, co) {
  var fl2 = fn.length, ex = f.extra, col = co && co.length;
  var exl = exfl(ex);
  wbytes(d, b, ce != null ? 33639248 : 67324752), b += 4;
  if (ce != null)
    d[b++] = 20, d[b++] = f.os;
  d[b] = 20, b += 2;
  d[b++] = f.flag << 1 | (c < 0 && 8), d[b++] = u && 8;
  d[b++] = f.compression & 255, d[b++] = f.compression >> 8;
  var dt = new Date(f.mtime == null ? Date.now() : f.mtime), y = dt.getFullYear() - 1980;
  if (y < 0 || y > 119)
    err(10);
  wbytes(d, b, y << 25 | dt.getMonth() + 1 << 21 | dt.getDate() << 16 | dt.getHours() << 11 | dt.getMinutes() << 5 | dt.getSeconds() >> 1), b += 4;
  if (c != -1) {
    wbytes(d, b, f.crc);
    wbytes(d, b + 4, c < 0 ? -c - 2 : c);
    wbytes(d, b + 8, f.size);
  }
  wbytes(d, b + 12, fl2);
  wbytes(d, b + 14, exl), b += 16;
  if (ce != null) {
    wbytes(d, b, col);
    wbytes(d, b + 6, f.attrs);
    wbytes(d, b + 10, ce), b += 14;
  }
  d.set(fn, b);
  b += fl2;
  if (exl) {
    for (var k in ex) {
      var exf = ex[k], l = exf.length;
      wbytes(d, b, +k);
      wbytes(d, b + 2, l);
      d.set(exf, b + 4), b += 4 + l;
    }
  }
  if (col)
    d.set(co, b), b += col;
  return b;
};
var wzf = function(o, b, c, d, e) {
  wbytes(o, b, 101010256);
  wbytes(o, b + 8, c);
  wbytes(o, b + 10, c);
  wbytes(o, b + 12, d);
  wbytes(o, b + 16, e);
};
function zipSync(data, opts) {
  if (!opts)
    opts = {};
  var r = {};
  var files = [];
  fltn(data, "", r, opts);
  var o = 0;
  var tot = 0;
  for (var fn in r) {
    var _a2 = r[fn], file = _a2[0], p = _a2[1];
    var compression = p.level == 0 ? 0 : 8;
    var f = strToU8(fn), s = f.length;
    var com = p.comment, m = com && strToU8(com), ms = m && m.length;
    var exl = exfl(p.extra);
    if (s > 65535)
      err(11);
    var d = compression ? deflateSync(file, p) : file, l = d.length;
    var c = crc();
    c.p(file);
    files.push(mrg(p, {
      size: file.length,
      crc: c.d(),
      c: d,
      f,
      m,
      u: s != fn.length || m && com.length != ms,
      o,
      compression
    }));
    o += 30 + s + exl + l;
    tot += 76 + 2 * (s + exl) + (ms || 0) + l;
  }
  var out = new u8(tot + 22), oe = o, cdl = tot - o;
  for (var i = 0; i < files.length; ++i) {
    var f = files[i];
    wzh(out, f.o, f, f.f, f.u, f.c.length);
    var badd = 30 + f.f.length + exfl(f.extra);
    out.set(f.c, f.o + badd);
    wzh(out, o, f, f.f, f.u, f.c.length, f.o, f.m), o += 16 + badd + (f.m ? f.m.length : 0);
  }
  wzf(out, o, files.length, cdl, oe);
  return out;
}
function unzipSync(data, opts) {
  var files = {};
  var e = data.length - 22;
  for (; b4(data, e) != 101010256; --e) {
    if (!e || data.length - e > 65558)
      err(13);
  }
  ;
  var c = b2(data, e + 8);
  if (!c)
    return {};
  var o = b4(data, e + 16);
  var z = b4(data, e - 20) == 117853008;
  if (z) {
    var ze = b4(data, e - 12);
    z = b4(data, ze) == 101075792;
    if (z) {
      c = b4(data, ze + 32);
      o = b4(data, ze + 48);
    }
  }
  var fltr = opts && opts.filter;
  for (var i = 0; i < c; ++i) {
    var _a2 = zh(data, o, z), c_2 = _a2[0], sc = _a2[1], su = _a2[2], fn = _a2[3], no = _a2[4], off = _a2[5], b = slzh(data, off);
    o = no;
    if (!fltr || fltr({
      name: fn,
      size: sc,
      originalSize: su,
      compression: c_2
    })) {
      if (!c_2)
        files[fn] = slc(data, b, b + sc);
      else if (c_2 == 8)
        files[fn] = inflateSync(data.subarray(b, b + sc), { out: new u8(su) });
      else
        err(14, "unknown compression type " + c_2);
    }
  }
  return files;
}

// ../electron/services/presentation/ooxml/xml.ts
function escapeXml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function xmlHeader() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`;
}
function x(name, attrs = {}, children = []) {
  return { name, attrs, children };
}
function serializeAttrs(attrs = {}) {
  return Object.entries(attrs).filter(([, value]) => value !== void 0).map(([key, value]) => ` ${key}="${escapeXml(String(value))}"`).join("");
}
function serializeXml(content) {
  if (typeof content === "string") {
    return escapeXml(content);
  }
  if ("kind" in content && content.kind === "raw") {
    return content.value;
  }
  const node = content;
  const attrs = serializeAttrs(node.attrs);
  const children = node.children ?? [];
  if (children.length === 0) {
    return `<${node.name}${attrs}/>`;
  }
  return `<${node.name}${attrs}>${children.map((child) => serializeXml(child)).join("")}</${node.name}>`;
}
function xmlDocument(root) {
  return `${xmlHeader()}${serializeXml(root)}`;
}
function relationships(entries) {
  return xmlDocument(
    x("Relationships", { xmlns: "http://schemas.openxmlformats.org/package/2006/relationships" }, entries.map(
      (entry) => x("Relationship", {
        Id: entry.id,
        Type: entry.type,
        Target: entry.target
      })
    ))
  );
}

// ../electron/services/presentation/slideDsl/colorAndGradient.ts
var NAMED_COLORS = {
  white: "#FFFFFF",
  black: "#000000",
  red: "#FF0000",
  green: "#008000",
  blue: "#0000FF",
  navy: "#000080",
  teal: "#008080",
  gold: "#FFD700",
  gray: "#808080",
  grey: "#808080",
  silver: "#C0C0C0",
  orange: "#FFA500"
};
function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}
function clamp01(n) {
  return Math.max(0, Math.min(1, n));
}
function toHex6(r, g, b) {
  return [r, g, b].map((v) => clampByte(v).toString(16).padStart(2, "0")).join("").toUpperCase();
}
function parseColor(raw) {
  if (!raw) return null;
  const input = raw.trim();
  if (!input || input.toLowerCase() === "none") return null;
  if (input.toLowerCase() === "transparent") {
    return { r: 0, g: 0, b: 0, a: 0, hex6: "000000" };
  }
  const named = NAMED_COLORS[input.toLowerCase()];
  if (named) return parseColor(named);
  const hexMatch = input.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);
  if (hexMatch) {
    const h = hexMatch[1];
    if (!input.startsWith("#") && h.length !== 6) return null;
    if (h.length === 3 || h.length === 4) {
      const r2 = parseInt(h[0] + h[0], 16);
      const g2 = parseInt(h[1] + h[1], 16);
      const b3 = parseInt(h[2] + h[2], 16);
      const a2 = h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1;
      return { r: r2, g: g2, b: b3, a: clamp01(a2), hex6: toHex6(r2, g2, b3) };
    }
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return { r, g, b, a: clamp01(a), hex6: toHex6(r, g, b) };
  }
  const rgbMatch = input.match(
    /^rgba?\(\s*([\d.]+%?)\s*[,/\s]\s*([\d.]+%?)\s*[,/\s]\s*([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i
  );
  if (rgbMatch) {
    const parseChannel = (s) => s.endsWith("%") ? clampByte(parseFloat(s) / 100 * 255) : clampByte(parseFloat(s));
    const r = parseChannel(rgbMatch[1]);
    const g = parseChannel(rgbMatch[2]);
    const b = parseChannel(rgbMatch[3]);
    let a = 1;
    if (rgbMatch[4] !== void 0) {
      a = rgbMatch[4].endsWith("%") ? parseFloat(rgbMatch[4]) / 100 : parseFloat(rgbMatch[4]);
    }
    return { r, g, b, a: clamp01(a), hex6: toHex6(r, g, b) };
  }
  return null;
}
function cssAngleToOoxml(cssDeg) {
  const ooxmlDeg = ((cssDeg - 90) % 360 + 360) % 360;
  return Math.round(ooxmlDeg * 6e4);
}
function splitTopLevelCommas(body) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === "," && depth === 0) {
      parts.push(body.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = body.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}
var DIRECTION_TO_DEG = {
  "to top": 0,
  "to top right": 45,
  "to right top": 45,
  "to right": 90,
  "to bottom right": 135,
  "to right bottom": 135,
  "to bottom": 180,
  "to bottom left": 225,
  "to left bottom": 225,
  "to left": 270,
  "to top left": 315,
  "to left top": 315
};
function parseLinearGradient(raw) {
  const trimmed = raw.trim();
  const match = trimmed.match(/^linear-gradient\(([\s\S]+)\)$/i);
  if (!match) return null;
  const tokens = splitTopLevelCommas(match[1]);
  if (tokens.length < 2) return null;
  let angleDeg = 180;
  let stopStartIdx = 0;
  const first = tokens[0].trim().toLowerCase();
  const degMatch = first.match(/^(-?[\d.]+)deg$/);
  if (degMatch) {
    angleDeg = parseFloat(degMatch[1]);
    stopStartIdx = 1;
  } else if (first in DIRECTION_TO_DEG) {
    angleDeg = DIRECTION_TO_DEG[first];
    stopStartIdx = 1;
  }
  const rawStops = tokens.slice(stopStartIdx);
  if (rawStops.length < 2) return null;
  const parsedStops = [];
  for (const stopStr of rawStops) {
    const posMatch = stopStr.match(/^(.*?)\s+([\d.]+)%\s*$/);
    const colorPart = posMatch ? posMatch[1].trim() : stopStr.trim();
    const posPart = posMatch ? clamp01(parseFloat(posMatch[2]) / 100) : null;
    const col = parseColor(colorPart);
    if (!col) return null;
    parsedStops.push({ color: col, pos: posPart });
  }
  if (parsedStops[0].pos === null) parsedStops[0].pos = 0;
  if (parsedStops[parsedStops.length - 1].pos === null) parsedStops[parsedStops.length - 1].pos = 1;
  let lastKnownIdx = 0;
  for (let i = 1; i < parsedStops.length; i++) {
    if (parsedStops[i].pos !== null) {
      const startPos = parsedStops[lastKnownIdx].pos;
      const endPos = parsedStops[i].pos;
      const span = i - lastKnownIdx;
      for (let k = 1; k < span; k++) {
        parsedStops[lastKnownIdx + k].pos = startPos + (endPos - startPos) * k / span;
      }
      lastKnownIdx = i;
    }
  }
  return {
    kind: "linear-gradient",
    angleDeg,
    ooxmlAngle: cssAngleToOoxml(angleDeg),
    stops: parsedStops.map((s) => ({ pos: s.pos ?? 0, color: s.color }))
  };
}
function parseBackground(raw) {
  if (!raw) return { kind: "none" };
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "none" || trimmed === "transparent") return { kind: "none" };
  if (/^linear-gradient\(/i.test(trimmed)) {
    const grad = parseLinearGradient(trimmed);
    if (grad) return grad;
  }
  const solid = parseColor(trimmed);
  if (solid && solid.a > 0) return { kind: "solid", color: solid };
  return { kind: "none" };
}
function parseBorderShorthand(raw) {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "none" || trimmed === "0") return null;
  const widthMatch = trimmed.match(/([\d.]+)px/);
  const width = widthMatch ? parseFloat(widthMatch[1]) : 1;
  if (width <= 0) return null;
  let style = "solid";
  if (/\bdashed\b/i.test(trimmed)) style = "dashed";
  else if (/\bdotted\b/i.test(trimmed)) style = "dotted";
  const withoutWidthAndStyle = trimmed.replace(/([\d.]+)px/i, "").replace(/\b(solid|dashed|dotted)\b/i, "").trim();
  const color = parseColor(withoutWidthAndStyle) ?? { r: 0, g: 0, b: 0, a: 1, hex6: "000000" };
  if (color.a <= 0) return null;
  return { width, style, color };
}

// ../electron/services/presentation/slideDsl/textMeasure.ts
function normalizeFontWeight(w, fallback = 400) {
  if (typeof w === "number" && Number.isFinite(w)) return w;
  if (typeof w === "string") {
    const s = w.trim().toLowerCase();
    if (s === "bold" || s === "bolder") return 700;
    if (s === "normal" || s === "regular") return 400;
    if (s === "lighter" || s === "light") return 300;
    if (s === "medium") return 500;
    if (s === "semibold" || s === "demibold") return 600;
    if (s === "extrabold") return 800;
    if (s === "black" || s === "heavy") return 900;
    const parsed = parseInt(s, 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}
function resolveInheritedTextProps(style, parent) {
  return {
    fontFamily: style.fontFamily || parent.fontFamily,
    eaFontFamily: style.eaFontFamily || style.fontFamily || parent.eaFontFamily,
    fontSize: typeof style.fontSize === "number" && style.fontSize > 0 ? style.fontSize : parent.fontSize,
    fontWeight: normalizeFontWeight(style.fontWeight, parent.fontWeight),
    italic: style.fontStyle ? style.fontStyle === "italic" : parent.italic,
    color: style.color || parent.color,
    lineHeight: typeof style.lineHeight === "number" && style.lineHeight > 0 ? style.lineHeight : parent.lineHeight,
    letterSpacing: typeof style.letterSpacing === "number" && Number.isFinite(style.letterSpacing) ? style.letterSpacing : parent.letterSpacing,
    textAlign: style.textAlign || parent.textAlign
  };
}
function applyTextTransform(text, transform) {
  if (transform === "uppercase") return text.toUpperCase();
  if (transform === "lowercase") return text.toLowerCase();
  return text;
}
function collectTextRuns(children, baseProps, ownStyle) {
  const runs = [];
  const mergedBase = resolveInheritedTextProps(ownStyle, baseProps);
  const baseUnderline = ownStyle.textDecoration === "underline";
  const baseStrike = ownStyle.textDecoration === "line-through";
  const baseTransform = ownStyle.textTransform;
  const visit = (items, inherited, underline, strike, transform) => {
    for (const child of items) {
      if (child.kind === "text") {
        const transformed = applyTextTransform(child.value, transform);
        if (transformed.length > 0) {
          runs.push({
            text: transformed,
            fontFamily: inherited.fontFamily,
            eaFontFamily: inherited.eaFontFamily,
            fontSize: inherited.fontSize,
            fontWeight: inherited.fontWeight,
            italic: inherited.italic,
            underline,
            strike,
            color: inherited.color,
            letterSpacing: inherited.letterSpacing
          });
        }
      } else if (child.tag === "br") {
        runs.push({
          text: "\n",
          fontFamily: inherited.fontFamily,
          eaFontFamily: inherited.eaFontFamily,
          fontSize: inherited.fontSize,
          fontWeight: inherited.fontWeight,
          italic: inherited.italic,
          underline,
          strike,
          color: inherited.color,
          letterSpacing: inherited.letterSpacing
        });
      } else {
        const spanProps = resolveInheritedTextProps(child.style, inherited);
        const spanUnderline = child.style.textDecoration !== void 0 ? child.style.textDecoration === "underline" : underline;
        const spanStrike = child.style.textDecoration !== void 0 ? child.style.textDecoration === "line-through" : strike;
        const spanTransform = child.style.textTransform ?? transform;
        visit(child.children, spanProps, spanUnderline, spanStrike, spanTransform);
      }
    }
  };
  visit(children, mergedBase, baseUnderline, baseStrike, baseTransform);
  return runs;
}
function isCjkCodePoint(cp) {
  return cp >= 11904 && cp <= 40959 || cp >= 44032 && cp <= 55215 || cp >= 63744 && cp <= 64255 || cp >= 65072 && cp <= 65103 || cp >= 65281 && cp <= 65376 || cp >= 65504 && cp <= 65510 || cp >= 131072 && cp <= 195103 || cp === 12288 || // Ideographic full-width space
  cp >= 12289 && cp <= 12351;
}
var NO_LINE_START_CHARS = /* @__PURE__ */ new Set([
  "\uFF0C",
  "\u3002",
  "\u3001",
  "\uFF1B",
  "\uFF1A",
  "\uFF01",
  "\uFF1F",
  "\uFF09",
  "\u300B",
  "\u300D",
  "\u300F",
  "\u3011",
  "\u3015",
  ",",
  ".",
  ";",
  ":",
  "!",
  "?",
  ")",
  "]",
  "}",
  "%",
  "\xB0"
]);
function estimateCharAdvance(ch, fontSize, fontWeight, letterSpacing) {
  const cp = ch.codePointAt(0) ?? 32;
  const boldFactor = fontWeight >= 800 ? 1.045 : fontWeight >= 600 ? 1.025 : 1;
  let em = 0.55;
  if (isCjkCodePoint(cp)) {
    em = 1;
  } else if (cp === 32 || cp === 160) {
    em = 0.28;
  } else if (cp >= 48 && cp <= 57) {
    em = 0.59;
  } else if (cp >= 65 && cp <= 90) {
    if (ch === "W" || ch === "M") em = 0.88;
    else if (ch === "I" || ch === "J") em = 0.36;
    else em = 0.67;
  } else if (cp >= 97 && cp <= 122) {
    if (ch === "w" || ch === "m") em = 0.79;
    else if ("iltjf".includes(ch)) em = 0.3;
    else if (ch === "r") em = 0.36;
    else em = 0.54;
  } else if (".,:;'!|/\\()[]{}".includes(ch)) {
    em = 0.3;
  } else if ("\xB7-\u2013+=".includes(ch)) {
    em = 0.44;
  } else if ("\u2014%@#&*".includes(ch)) {
    em = 0.86;
  } else if (cp > 126976) {
    em = 1.15;
  }
  return fontSize * em * boldFactor + letterSpacing;
}
function tokenizeRuns(runs) {
  const tokens = [];
  for (const run of runs) {
    const chars = Array.from(run.text);
    let i = 0;
    while (i < chars.length) {
      const ch = chars[i];
      if (ch === "\r") {
        i++;
        continue;
      }
      if (ch === "\n") {
        tokens.push({
          text: "\n",
          width: 0,
          fontSize: run.fontSize,
          letterSpacing: 0,
          isWhitespace: false,
          isNewline: true,
          isCjk: false
        });
        i++;
        continue;
      }
      if (ch === " " || ch === "	") {
        let ws = "";
        let w2 = 0;
        while (i < chars.length && (chars[i] === " " || chars[i] === "	")) {
          const step = chars[i] === "	" ? 4 : 1;
          ws += chars[i];
          w2 += step * estimateCharAdvance(" ", run.fontSize, run.fontWeight, run.letterSpacing);
          i++;
        }
        tokens.push({
          text: ws,
          width: w2,
          fontSize: run.fontSize,
          letterSpacing: run.letterSpacing,
          isWhitespace: true,
          isNewline: false,
          isCjk: false
        });
        continue;
      }
      const cp = ch.codePointAt(0) ?? 32;
      if (isCjkCodePoint(cp)) {
        let cluster = ch;
        let w2 = estimateCharAdvance(ch, run.fontSize, run.fontWeight, run.letterSpacing);
        i++;
        while (i < chars.length && NO_LINE_START_CHARS.has(chars[i])) {
          cluster += chars[i];
          w2 += estimateCharAdvance(chars[i], run.fontSize, run.fontWeight, run.letterSpacing);
          i++;
        }
        tokens.push({
          text: cluster,
          width: w2,
          fontSize: run.fontSize,
          letterSpacing: run.letterSpacing,
          isWhitespace: false,
          isNewline: false,
          isCjk: true
        });
        continue;
      }
      let word = "";
      let w = 0;
      while (i < chars.length) {
        const c = chars[i];
        if (c === "\n" || c === "\r" || c === " " || c === "	") break;
        const ccp = c.codePointAt(0) ?? 32;
        if (isCjkCodePoint(ccp)) break;
        word += c;
        w += estimateCharAdvance(c, run.fontSize, run.fontWeight, run.letterSpacing);
        i++;
        if (c === "-" || c === "/") break;
      }
      tokens.push({
        text: word,
        width: w,
        fontSize: run.fontSize,
        letterSpacing: run.letterSpacing,
        isWhitespace: false,
        isNewline: false,
        isCjk: false
      });
    }
  }
  return tokens;
}
function computeLineHeightPx(lineMaxFontSize, lineHeightProp) {
  if (lineHeightProp <= 4) {
    return lineMaxFontSize * lineHeightProp;
  }
  return lineHeightProp;
}
function measureTextElement(node, inherited, maxWidth) {
  const resolved = resolveInheritedTextProps(node.style, inherited);
  const runs = collectTextRuns(node.children, inherited, node.style);
  const plainText = runs.map((r) => r.text).join("");
  if (runs.length === 0 || plainText.length === 0) {
    return {
      width: 0,
      height: 0,
      lineCount: 0,
      firstLineAscent: resolved.fontSize * 0.82,
      runs,
      plainText: ""
    };
  }
  const tokens = tokenizeRuns(runs);
  const limit = maxWidth !== void 0 && Number.isFinite(maxWidth) ? Math.max(1, maxWidth) : Infinity;
  const lines = [];
  let curWidth = 0;
  let curMaxFont = resolved.fontSize;
  let curLastLs = 0;
  let hasContentOnLine = false;
  const pushLine = () => {
    const effectiveW = Math.max(0, curWidth - curLastLs);
    lines.push({
      width: effectiveW,
      maxFontSize: curMaxFont,
      lastLetterSpacing: curLastLs
    });
    curWidth = 0;
    curMaxFont = resolved.fontSize;
    curLastLs = 0;
    hasContentOnLine = false;
  };
  for (const tok of tokens) {
    if (tok.isNewline) {
      pushLine();
      continue;
    }
    if (tok.isWhitespace && !hasContentOnLine) {
      continue;
    }
    const effectiveTokW = Math.max(0, tok.width - tok.letterSpacing);
    if (hasContentOnLine && curWidth + effectiveTokW > limit + 0.5) {
      pushLine();
      if (tok.isWhitespace) continue;
    }
    if (!tok.isWhitespace && effectiveTokW > limit + 0.5 && Number.isFinite(limit)) {
      const approxLines = Math.ceil(tok.width / limit);
      for (let k = 0; k < approxLines - 1; k++) {
        lines.push({ width: limit, maxFontSize: Math.max(curMaxFont, tok.fontSize), lastLetterSpacing: 0 });
      }
      curWidth = tok.width - (approxLines - 1) * limit;
      curMaxFont = Math.max(curMaxFont, tok.fontSize);
      curLastLs = tok.letterSpacing;
      hasContentOnLine = true;
      continue;
    }
    curWidth += tok.width;
    curMaxFont = Math.max(curMaxFont, tok.fontSize);
    curLastLs = tok.letterSpacing;
    hasContentOnLine = true;
  }
  if (hasContentOnLine || lines.length === 0) {
    pushLine();
  }
  let maxLineWidth = 0;
  let totalHeight = 0;
  for (const ln2 of lines) {
    if (ln2.width > maxLineWidth) maxLineWidth = ln2.width;
    totalHeight += computeLineHeightPx(ln2.maxFontSize, resolved.lineHeight);
  }
  const measuredWidth = maxWidth !== void 0 && Number.isFinite(maxWidth) ? Math.min(maxWidth, Math.ceil(maxLineWidth + 4)) : Math.ceil(maxLineWidth + 6);
  const firstFont = lines[0]?.maxFontSize ?? resolved.fontSize;
  return {
    width: measuredWidth,
    height: Math.ceil(totalHeight),
    lineCount: lines.length,
    firstLineAscent: Math.round(firstFont * 0.82),
    runs,
    plainText
  };
}

// ../electron/services/presentation/slideDsl/flexLayout.ts
var DEFAULT_SLIDE_WIDTH = 1280;
var DEFAULT_SLIDE_HEIGHT = 720;
function parseShorthandEdges(val) {
  if (typeof val === "number" && Number.isFinite(val)) {
    return { top: val, right: val, bottom: val, left: val };
  }
  if (typeof val === "string") {
    const nums = val.trim().split(/\s+/).map((s) => parseFloat(s)).filter((n) => Number.isFinite(n));
    if (nums.length === 1) return { top: nums[0], right: nums[0], bottom: nums[0], left: nums[0] };
    if (nums.length === 2) return { top: nums[0], right: nums[1], bottom: nums[0], left: nums[1] };
    if (nums.length === 3) return { top: nums[0], right: nums[1], bottom: nums[2], left: nums[1] };
    if (nums.length >= 4) return { top: nums[0], right: nums[1], bottom: nums[2], left: nums[3] };
  }
  return { top: 0, right: 0, bottom: 0, left: 0 };
}
function resolvePadding(style) {
  const base = parseShorthandEdges(style.padding);
  const px = style.paddingHorizontal ?? style.paddingX;
  const py = style.paddingVertical ?? style.paddingY;
  return {
    top: style.paddingTop ?? py ?? base.top,
    right: style.paddingRight ?? px ?? base.right,
    bottom: style.paddingBottom ?? py ?? base.bottom,
    left: style.paddingLeft ?? px ?? base.left
  };
}
function resolveMargin(style) {
  const base = parseShorthandEdges(style.margin);
  const mx = style.marginHorizontal;
  const my = style.marginVertical;
  return {
    top: style.marginTop ?? my ?? base.top,
    right: style.marginRight ?? mx ?? base.right,
    bottom: style.marginBottom ?? my ?? base.bottom,
    left: style.marginLeft ?? mx ?? base.left
  };
}
function resolveDimension(val, parentSize) {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed.endsWith("%")) {
      if (parentSize === void 0 || !Number.isFinite(parentSize)) return void 0;
      return parseFloat(trimmed) / 100 * parentSize;
    }
    if (trimmed.endsWith("px")) {
      const n2 = parseFloat(trimmed);
      return Number.isFinite(n2) ? n2 : void 0;
    }
    const n = Number(trimmed);
    if (trimmed !== "" && Number.isFinite(n)) return n;
  }
  return void 0;
}
function applyMinMax(size, minVal, maxVal) {
  let out = size;
  if (typeof maxVal === "number" && Number.isFinite(maxVal)) out = Math.min(out, maxVal);
  if (typeof minVal === "number" && Number.isFinite(minVal)) out = Math.max(out, minVal);
  return Math.max(0, out);
}
function isTextLeaf(node) {
  return node.tag === "Text";
}
function measureIntrinsic(node, inherited, constrainedWidth, constrainedHeight) {
  const style = node.style;
  const pad = resolvePadding(style);
  const explicitW = resolveDimension(style.width, constrainedWidth);
  const explicitH = resolveDimension(style.height, constrainedHeight);
  const rawOuterW = explicitW ?? constrainedWidth;
  const targetOuterW = rawOuterW !== void 0 ? applyMinMax(rawOuterW, style.minWidth, style.maxWidth) : void 0;
  const innerAvailW = targetOuterW !== void 0 ? Math.max(0, targetOuterW - pad.left - pad.right) : void 0;
  if (isTextLeaf(node)) {
    const measured = measureTextElement(node, inherited, innerAvailW);
    const w2 = explicitW ?? measured.width + pad.left + pad.right;
    const h2 = explicitH ?? measured.height + pad.top + pad.bottom;
    return {
      width: applyMinMax(w2, style.minWidth, style.maxWidth),
      height: applyMinMax(h2, style.minHeight, style.maxHeight),
      baseline: pad.top + measured.firstLineAscent
    };
  }
  if (node.tag === "Icon") {
    const size = typeof node.props.size === "number" ? node.props.size : explicitW ?? explicitH ?? 24;
    const w2 = explicitW ?? size + pad.left + pad.right;
    const h2 = explicitH ?? size + pad.top + pad.bottom;
    return { width: w2, height: h2, baseline: h2 };
  }
  if (node.tag === "Image" || node.tag === "SVG" || node.tag === "svg") {
    const propW = typeof node.props.width === "number" ? node.props.width : void 0;
    const propH = typeof node.props.height === "number" ? node.props.height : void 0;
    const w2 = explicitW ?? propW ?? constrainedWidth ?? 200;
    const h2 = explicitH ?? propH ?? constrainedHeight ?? 150;
    return {
      width: applyMinMax(w2, style.minWidth, style.maxWidth),
      height: applyMinMax(h2, style.minHeight, style.maxHeight),
      baseline: h2
    };
  }
  if (node.tag === "Chart" || node.tag === "Table") {
    const w2 = explicitW ?? constrainedWidth ?? 480;
    const h2 = explicitH ?? constrainedHeight ?? 280;
    return {
      width: applyMinMax(w2, style.minWidth, style.maxWidth),
      height: applyMinMax(h2, style.minHeight, style.maxHeight),
      baseline: h2
    };
  }
  const childInherited = resolveInheritedTextProps(style, inherited);
  const dir = style.flexDirection ?? "column";
  const isRow = dir === "row";
  const rowGap = style.rowGap ?? style.gap ?? 0;
  const colGap = style.columnGap ?? style.gap ?? 0;
  const mainGap = isRow ? colGap : rowGap;
  const inFlowElements = node.children.filter(
    (c) => c.kind === "element" && c.style.position !== "absolute"
  );
  const hasOnlyInlineText = inFlowElements.length === 0 && node.children.some((c) => c.kind === "text");
  if (hasOnlyInlineText) {
    const measured = measureTextElement(node, inherited, innerAvailW);
    const w2 = explicitW ?? measured.width + pad.left + pad.right;
    const h2 = explicitH ?? measured.height + pad.top + pad.bottom;
    return {
      width: applyMinMax(w2, style.minWidth, style.maxWidth),
      height: applyMinMax(h2, style.minHeight, style.maxHeight),
      baseline: pad.top + measured.firstLineAscent
    };
  }
  let totalW = 0;
  let totalH = 0;
  let firstBaseline;
  if (isRow) {
    let maxChildH = 0;
    inFlowElements.forEach((child, idx) => {
      const m = resolveMargin(child.style);
      const childExplicitW = resolveDimension(child.style.width, innerAvailW);
      const cMeas = measureIntrinsic(child, childInherited, childExplicitW, void 0);
      totalW += cMeas.width + m.left + m.right + (idx > 0 ? mainGap : 0);
      maxChildH = Math.max(maxChildH, cMeas.height + m.top + m.bottom);
      if (firstBaseline === void 0) firstBaseline = m.top + cMeas.baseline;
    });
    totalH = maxChildH;
  } else {
    let maxChildW = 0;
    inFlowElements.forEach((child, idx) => {
      const m = resolveMargin(child.style);
      const childAlign = child.style.alignSelf && child.style.alignSelf !== "auto" ? child.style.alignSelf : style.alignItems ?? "stretch";
      const childAvailW = innerAvailW !== void 0 && childAlign === "stretch" ? Math.max(0, innerAvailW - m.left - m.right) : resolveDimension(child.style.width, innerAvailW);
      const cMeas = measureIntrinsic(child, childInherited, childAvailW, void 0);
      totalH += cMeas.height + m.top + m.bottom + (idx > 0 ? mainGap : 0);
      maxChildW = Math.max(maxChildW, cMeas.width + m.left + m.right);
      if (firstBaseline === void 0) firstBaseline = m.top + cMeas.baseline;
    });
    totalW = maxChildW;
  }
  const w = explicitW ?? totalW + pad.left + pad.right;
  const h = explicitH ?? totalH + pad.top + pad.bottom;
  return {
    width: applyMinMax(w, style.minWidth, style.maxWidth),
    height: applyMinMax(h, style.minHeight, style.maxHeight),
    baseline: pad.top + (firstBaseline ?? totalH)
  };
}
function resolveFlexShorthand(style) {
  if (typeof style.flex === "number" && Number.isFinite(style.flex)) {
    if (style.flex > 0) {
      return {
        grow: style.flexGrow ?? style.flex,
        shrink: style.flexShrink ?? 1,
        basis: style.flexBasis ?? 0
      };
    }
    if (style.flex === 0) {
      return {
        grow: style.flexGrow ?? 0,
        shrink: style.flexShrink ?? 0,
        basis: style.flexBasis
      };
    }
  }
  return {
    grow: style.flexGrow ?? 0,
    shrink: style.flexShrink ?? 1,
    basis: style.flexBasis
  };
}
function computeSlideLayout(root, options) {
  const defaultW = options?.slideWidth ?? DEFAULT_SLIDE_WIDTH;
  const defaultH = options?.slideHeight ?? DEFAULT_SLIDE_HEIGHT;
  const slideW = resolveDimension(root.style.width, defaultW) ?? defaultW;
  const slideH = resolveDimension(root.style.height, defaultH) ?? defaultH;
  const defaultInherited = {
    fontFamily: root.style.fontFamily || "Arial",
    eaFontFamily: root.style.eaFontFamily || root.style.fontFamily || "Microsoft YaHei",
    fontSize: typeof root.style.fontSize === "number" ? root.style.fontSize : 18,
    fontWeight: 400,
    italic: false,
    color: root.style.color || "#13292F",
    lineHeight: typeof root.style.lineHeight === "number" ? root.style.lineHeight : 1.5,
    letterSpacing: typeof root.style.letterSpacing === "number" ? root.style.letterSpacing : 0,
    textAlign: root.style.textAlign || "left"
  };
  let seq = 0;
  const nextId = (tag) => `${tag}_${++seq}`;
  function layoutBox(node, x2, y, width, height, inherited) {
    const style = node.style;
    const ownTextProps = resolveInheritedTextProps(style, inherited);
    const pad = resolvePadding(style);
    const innerX = x2 + pad.left;
    const innerY = y + pad.top;
    const innerW = Math.max(0, width - pad.left - pad.right);
    const innerH = Math.max(0, height - pad.top - pad.bottom);
    if (isTextLeaf(node)) {
      const measured = measureTextElement(node, inherited, innerW);
      return {
        id: nextId(node.tag),
        node,
        x: x2,
        y,
        width,
        height,
        style,
        inheritedTextStyle: ownTextProps,
        measuredText: measured,
        children: []
      };
    }
    const elementChildren = node.children.filter(
      (c) => c.kind === "element"
    );
    if (elementChildren.length === 0 && node.children.some((c) => c.kind === "text")) {
      const measured = measureTextElement(node, inherited, innerW);
      return {
        id: nextId(node.tag),
        node,
        x: x2,
        y,
        width,
        height,
        style,
        inheritedTextStyle: ownTextProps,
        measuredText: measured,
        children: []
      };
    }
    const inFlow = elementChildren.filter((c) => c.style.position !== "absolute");
    const absolutes = elementChildren.filter((c) => c.style.position === "absolute");
    const dir = style.flexDirection ?? "column";
    const isRow = dir === "row";
    const wrap = style.flexWrap === "wrap";
    const justify = style.justifyContent ?? "flex-start";
    const alignItems = style.alignItems ?? "stretch";
    const rowGap = style.rowGap ?? style.gap ?? 0;
    const colGap = style.columnGap ?? style.gap ?? 0;
    const mainGap = isRow ? colGap : rowGap;
    const crossGap = isRow ? rowGap : colGap;
    const containerMain = isRow ? innerW : innerH;
    const containerCross = isRow ? innerH : innerW;
    const items = inFlow.map((child) => {
      const cs = child.style;
      const m = resolveMargin(cs);
      const flexSpec = resolveFlexShorthand(cs);
      const itemAlign = cs.alignSelf && cs.alignSelf !== "auto" ? cs.alignSelf : alignItems;
      const explicitW = resolveDimension(cs.width, innerW);
      const explicitH = resolveDimension(cs.height, innerH);
      const explicitMain = isRow ? explicitW : explicitH;
      const explicitCross = isRow ? explicitH : explicitW;
      const basisVal = flexSpec.basis !== void 0 ? resolveDimension(flexSpec.basis, containerMain) : explicitMain;
      let baseMain;
      let crossSize;
      let baseline;
      if (basisVal !== void 0) {
        baseMain = basisVal;
        if (isRow) {
          const meas = measureIntrinsic(child, ownTextProps, baseMain, explicitCross);
          crossSize = explicitCross ?? meas.height;
          baseline = meas.baseline;
        } else {
          const stretchedW = explicitCross ?? (itemAlign === "stretch" ? Math.max(0, innerW - m.left - m.right) : void 0);
          const meas = measureIntrinsic(child, ownTextProps, stretchedW, baseMain);
          crossSize = explicitCross ?? stretchedW ?? meas.width;
          baseline = meas.baseline;
        }
      } else {
        if (isRow) {
          const meas = measureIntrinsic(child, ownTextProps, explicitW, explicitCross);
          baseMain = meas.width;
          crossSize = explicitCross ?? meas.height;
          baseline = meas.baseline;
        } else {
          const stretchedW = explicitCross ?? (itemAlign === "stretch" ? Math.max(0, innerW - m.left - m.right) : void 0);
          const meas = measureIntrinsic(child, ownTextProps, stretchedW, void 0);
          baseMain = meas.height;
          crossSize = explicitCross ?? stretchedW ?? meas.width;
          baseline = meas.baseline;
        }
      }
      return {
        node: child,
        margin: m,
        flexGrow: flexSpec.grow,
        flexShrink: flexSpec.shrink,
        baseMain: Math.max(0, baseMain),
        mainSize: Math.max(0, baseMain),
        crossSize: Math.max(0, crossSize),
        baseline,
        align: itemAlign,
        explicitMain,
        explicitCross
      };
    });
    const lines = [];
    if (!wrap || items.length <= 1) {
      if (items.length > 0) lines.push(items);
    } else {
      let curLine = [];
      let used = 0;
      for (const item of items) {
        const mMain = isRow ? item.margin.left + item.margin.right : item.margin.top + item.margin.bottom;
        const needed = item.baseMain + mMain + (curLine.length > 0 ? mainGap : 0);
        if (curLine.length > 0 && used + needed > containerMain + 0.5) {
          lines.push(curLine);
          curLine = [item];
          used = item.baseMain + mMain;
        } else {
          curLine.push(item);
          used += needed;
        }
      }
      if (curLine.length > 0) lines.push(curLine);
    }
    const solvedLines = lines.map((lineItems) => {
      const totalGaps = Math.max(0, lineItems.length - 1) * mainGap;
      let totalHypothetical = totalGaps;
      let sumGrow = 0;
      let sumShrinkWeighted = 0;
      for (const it of lineItems) {
        const mMain = isRow ? it.margin.left + it.margin.right : it.margin.top + it.margin.bottom;
        totalHypothetical += it.baseMain + mMain;
        sumGrow += it.flexGrow;
        sumShrinkWeighted += it.flexShrink * Math.max(1, it.baseMain);
      }
      const freeSpace = containerMain - totalHypothetical;
      if (freeSpace > 0 && sumGrow > 0) {
        for (const it of lineItems) {
          if (it.flexGrow > 0) {
            it.mainSize = it.baseMain + freeSpace * it.flexGrow / sumGrow;
          }
        }
      } else if (freeSpace < 0 && sumShrinkWeighted > 0) {
        for (const it of lineItems) {
          if (it.flexShrink > 0) {
            const weight = it.flexShrink * Math.max(1, it.baseMain) / sumShrinkWeighted;
            it.mainSize = Math.max(0, it.baseMain + freeSpace * weight);
          }
        }
      }
      let maxAscent = 0;
      let maxDescent = 0;
      let lineCross = 0;
      for (const it of lineItems) {
        const cs = it.node.style;
        if (isRow) {
          it.mainSize = applyMinMax(it.mainSize, cs.minWidth, cs.maxWidth);
          if (it.explicitCross === void 0) {
            const remeas = measureIntrinsic(it.node, ownTextProps, it.mainSize, void 0);
            it.crossSize = applyMinMax(remeas.height, cs.minHeight, cs.maxHeight);
            it.baseline = remeas.baseline;
          }
        } else {
          it.mainSize = applyMinMax(it.mainSize, cs.minHeight, cs.maxHeight);
        }
        const mCrossStart = isRow ? it.margin.top : it.margin.left;
        const mCrossEnd = isRow ? it.margin.bottom : it.margin.right;
        if (isRow && it.align === "baseline") {
          const asc = mCrossStart + it.baseline;
          const desc = it.crossSize + mCrossEnd - it.baseline;
          maxAscent = Math.max(maxAscent, asc);
          maxDescent = Math.max(maxDescent, desc);
        }
        lineCross = Math.max(lineCross, it.crossSize + mCrossStart + mCrossEnd);
      }
      if (maxAscent + maxDescent > lineCross) {
        lineCross = maxAscent + maxDescent;
      }
      if (lines.length === 1 && containerCross > 0) {
        lineCross = containerCross;
      }
      return { items: lineItems, lineCross, maxAscent };
    });
    const childLayouts = [];
    let crossCursor = 0;
    for (let li = 0; li < solvedLines.length; li++) {
      const { items: lineItems, lineCross, maxAscent } = solvedLines[li];
      const totalGaps = Math.max(0, lineItems.length - 1) * mainGap;
      let occupiedMain = totalGaps;
      for (const it of lineItems) {
        const mMain = isRow ? it.margin.left + it.margin.right : it.margin.top + it.margin.bottom;
        occupiedMain += it.mainSize + mMain;
      }
      const remaining = containerMain - occupiedMain;
      let mainCursor = 0;
      let extraStep = 0;
      if (justify === "center") {
        mainCursor = remaining / 2;
      } else if (justify === "flex-end") {
        mainCursor = remaining;
      } else if (justify === "space-between" && lineItems.length > 1) {
        extraStep = Math.max(0, remaining) / (lineItems.length - 1);
      } else if (justify === "space-around" && lineItems.length > 0) {
        extraStep = Math.max(0, remaining) / lineItems.length;
        mainCursor = extraStep / 2;
      } else if (justify === "space-evenly" && lineItems.length > 0) {
        extraStep = Math.max(0, remaining) / (lineItems.length + 1);
        mainCursor = extraStep;
      }
      for (let idx = 0; idx < lineItems.length; idx++) {
        const it = lineItems[idx];
        const cs = it.node.style;
        const mMainStart = isRow ? it.margin.left : it.margin.top;
        const mMainEnd = isRow ? it.margin.right : it.margin.bottom;
        const mCrossStart = isRow ? it.margin.top : it.margin.left;
        const mCrossEnd = isRow ? it.margin.bottom : it.margin.right;
        let finalCrossSize = it.crossSize;
        if (it.align === "stretch" && it.explicitCross === void 0) {
          finalCrossSize = Math.max(0, lineCross - mCrossStart - mCrossEnd);
          finalCrossSize = isRow ? applyMinMax(finalCrossSize, cs.minHeight, cs.maxHeight) : applyMinMax(finalCrossSize, cs.minWidth, cs.maxWidth);
        }
        let crossOffset = crossCursor + mCrossStart;
        if (it.align === "center") {
          crossOffset = crossCursor + mCrossStart + (lineCross - mCrossStart - mCrossEnd - finalCrossSize) / 2;
        } else if (it.align === "flex-end") {
          crossOffset = crossCursor + lineCross - mCrossEnd - finalCrossSize;
        } else if (isRow && it.align === "baseline") {
          crossOffset = crossCursor + maxAscent - it.baseline;
        }
        const itemMainPos = mainCursor + mMainStart;
        const childX = isRow ? innerX + itemMainPos : innerX + crossOffset;
        const childY = isRow ? innerY + crossOffset : innerY + itemMainPos;
        const childW = isRow ? it.mainSize : finalCrossSize;
        const childH = isRow ? finalCrossSize : it.mainSize;
        childLayouts.push(
          layoutBox(it.node, childX, childY, childW, childH, ownTextProps)
        );
        mainCursor += mMainStart + it.mainSize + mMainEnd + mainGap + extraStep;
      }
      crossCursor += lineCross + crossGap;
    }
    for (const absChild of absolutes) {
      const cs = absChild.style;
      const m = resolveMargin(cs);
      const hasInset = cs.inset !== void 0;
      const insetEdges = typeof cs.inset === "string" && cs.inset.trim().includes(" ") ? parseShorthandEdges(cs.inset) : void 0;
      const rawTop = cs.top ?? (insetEdges ? insetEdges.top : hasInset ? cs.inset : void 0);
      const rawRight = cs.right ?? (insetEdges ? insetEdges.right : hasInset ? cs.inset : void 0);
      const rawBottom = cs.bottom ?? (insetEdges ? insetEdges.bottom : hasInset ? cs.inset : void 0);
      const rawLeft = cs.left ?? (insetEdges ? insetEdges.left : hasInset ? cs.inset : void 0);
      const posLeft = resolveDimension(rawLeft, width);
      const posRight = resolveDimension(rawRight, width);
      const posTop = resolveDimension(rawTop, height);
      const posBottom = resolveDimension(rawBottom, height);
      const explicitW = resolveDimension(cs.width, width);
      const explicitH = resolveDimension(cs.height, height);
      let absW;
      if (explicitW !== void 0) {
        absW = explicitW;
      } else if (posLeft !== void 0 && posRight !== void 0) {
        absW = Math.max(0, width - posLeft - posRight - m.left - m.right);
      } else {
        absW = measureIntrinsic(absChild, ownTextProps, width, explicitH).width;
      }
      absW = applyMinMax(absW, cs.minWidth, cs.maxWidth);
      let absH;
      if (explicitH !== void 0) {
        absH = explicitH;
      } else if (posTop !== void 0 && posBottom !== void 0) {
        absH = Math.max(0, height - posTop - posBottom - m.top - m.bottom);
      } else {
        absH = measureIntrinsic(absChild, ownTextProps, absW, void 0).height;
      }
      absH = applyMinMax(absH, cs.minHeight, cs.maxHeight);
      let absX = x2 + m.left;
      if (posLeft !== void 0) absX = x2 + posLeft + m.left;
      else if (posRight !== void 0) absX = x2 + width - posRight - m.right - absW;
      let absY = y + m.top;
      if (posTop !== void 0) absY = y + posTop + m.top;
      else if (posBottom !== void 0) absY = y + height - posBottom - m.bottom - absH;
      childLayouts.push(layoutBox(absChild, absX, absY, absW, absH, ownTextProps));
    }
    const domOrder = new Map(elementChildren.map((el, i) => [el, i]));
    childLayouts.sort((a, b) => {
      const zA = typeof a.style.zIndex === "number" ? a.style.zIndex : 0;
      const zB = typeof b.style.zIndex === "number" ? b.style.zIndex : 0;
      if (zA !== zB) return zA - zB;
      return (domOrder.get(a.node) ?? 0) - (domOrder.get(b.node) ?? 0);
    });
    return {
      id: nextId(node.tag),
      node,
      x: x2,
      y,
      width,
      height,
      style,
      inheritedTextStyle: ownTextProps,
      children: childLayouts
    };
  }
  return layoutBox(root, 0, 0, slideW, slideH, defaultInherited);
}

// ../electron/services/presentation/slideDsl/imageUtils.ts
var path = __toESM(require("node:path"), 1);
function readImageDimensionsFromBuffer(buf) {
  if (buf.length < 16) return { width: 0, height: 0, format: "unknown" };
  if (buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71 && buf.length >= 24) {
    return {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
      format: "png"
    };
  }
  if (buf[0] === 71 && buf[1] === 73 && buf[2] === 70) {
    return {
      width: buf.readUInt16LE(6),
      height: buf.readUInt16LE(8),
      format: "gif"
    };
  }
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP" && buf.length >= 30) {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8 " && buf.length >= 30) {
      return {
        width: buf.readUInt16LE(26) & 16383,
        height: buf.readUInt16LE(28) & 16383,
        format: "webp"
      };
    }
    if (chunk === "VP8L" && buf.length >= 25) {
      const b0 = buf[21];
      const b1 = buf[22];
      const b22 = buf[23];
      const b3 = buf[24];
      const width = 1 + ((b1 & 63) << 8 | b0);
      const height = 1 + ((b3 & 15) << 10 | b22 << 2 | (b1 & 192) >> 6);
      return { width, height, format: "webp" };
    }
    if (chunk === "VP8X" && buf.length >= 30) {
      const width = 1 + (buf[24] | buf[25] << 8 | buf[26] << 16);
      const height = 1 + (buf[27] | buf[28] << 8 | buf[29] << 16);
      return { width, height, format: "webp" };
    }
  }
  if (buf[0] === 255 && buf[1] === 216) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 255) {
        offset++;
        continue;
      }
      const marker = buf[offset + 1];
      if (marker === 255) {
        offset++;
        continue;
      }
      if (marker === 216 || marker === 217 || marker >= 208 && marker <= 215) {
        offset += 2;
        continue;
      }
      const segLen = buf.readUInt16BE(offset + 2);
      if (segLen < 2) break;
      const isSof = marker >= 192 && marker <= 195 || marker >= 197 && marker <= 199 || marker >= 201 && marker <= 203 || marker >= 205 && marker <= 207;
      if (isSof && offset + 8 < buf.length) {
        const height = buf.readUInt16BE(offset + 5);
        const width = buf.readUInt16BE(offset + 7);
        return { width, height, format: "jpg" };
      }
      offset += 2 + segLen;
    }
    return { width: 0, height: 0, format: "jpg" };
  }
  const headStr = buf.subarray(0, Math.min(512, buf.length)).toString("utf8").trimStart();
  if (headStr.startsWith("<svg") || headStr.includes("<svg")) {
    const vb = headStr.match(/viewBox=["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
    if (vb) {
      return { width: parseFloat(vb[1]) || 100, height: parseFloat(vb[2]) || 100, format: "svg" };
    }
    return { width: 100, height: 100, format: "svg" };
  }
  return { width: 0, height: 0, format: "unknown" };
}
function computeObjectFitPlacement(naturalW, naturalH, boxX, boxY, boxW, boxH, objectFit = "cover") {
  if (naturalW <= 0 || naturalH <= 0 || boxW <= 0 || boxH <= 0 || objectFit === "fill") {
    return { x: boxX, y: boxY, w: boxW, h: boxH, srcRect: { l: 0, t: 0, r: 0, b: 0 } };
  }
  const imgRatio = naturalW / naturalH;
  const boxRatio = boxW / boxH;
  if (objectFit === "contain") {
    if (imgRatio > boxRatio) {
      const fittedH = boxW / imgRatio;
      return {
        x: boxX,
        y: boxY + (boxH - fittedH) / 2,
        w: boxW,
        h: fittedH,
        srcRect: { l: 0, t: 0, r: 0, b: 0 }
      };
    }
    const fittedW = boxH * imgRatio;
    return {
      x: boxX + (boxW - fittedW) / 2,
      y: boxY,
      w: fittedW,
      h: boxH,
      srcRect: { l: 0, t: 0, r: 0, b: 0 }
    };
  }
  if (Math.abs(imgRatio - boxRatio) < 5e-3) {
    return { x: boxX, y: boxY, w: boxW, h: boxH, srcRect: { l: 0, t: 0, r: 0, b: 0 } };
  }
  if (imgRatio > boxRatio) {
    const visibleFraction2 = boxRatio / imgRatio;
    const cropEach2 = Math.round((1 - visibleFraction2) / 2 * 1e5);
    return {
      x: boxX,
      y: boxY,
      w: boxW,
      h: boxH,
      srcRect: { l: cropEach2, t: 0, r: cropEach2, b: 0 }
    };
  }
  const visibleFraction = imgRatio / boxRatio;
  const cropEach = Math.round((1 - visibleFraction) / 2 * 1e5);
  return {
    x: boxX,
    y: boxY,
    w: boxW,
    h: boxH,
    srcRect: { l: 0, t: cropEach, r: 0, b: cropEach }
  };
}
function tryLoadSharp() {
  const candidates = [
    "sharp",
    path.resolve(__dirname, "../../../../node_modules/sharp"),
    path.resolve(__dirname, "../../../../../node_modules/sharp"),
    path.resolve(__dirname, "../../../../app.asar.unpacked/node_modules/sharp"),
    path.resolve(process.cwd(), "node_modules/sharp")
  ];
  for (const modPath of candidates) {
    try {
      const mod = require(modPath);
      const fn = typeof mod === "function" ? mod : mod?.default;
      if (typeof fn === "function") return fn;
    } catch {
    }
  }
  return null;
}
async function rasterizeSvgToPng(svgXml, widthPx, heightPx) {
  const sharp = tryLoadSharp();
  if (!sharp) return null;
  try {
    const scale = 2;
    const w = Math.max(16, Math.round(widthPx * scale));
    const h = Math.max(16, Math.round(heightPx * scale));
    return await sharp(Buffer.from(svgXml, "utf8")).resize(w, h, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  } catch {
    return null;
  }
}

// ../electron/services/presentation/slideDsl/icons.ts
var ICON_PATHS = {
  compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  "map-pin": '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  anchor: '<path d="M12 22V8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/><circle cx="12" cy="5" r="3"/>',
  ship: '<path d="M12 10.189V14"/><path d="M12 2v3"/><path d="M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6"/><path d="M19.38 20A11.6 11.6 0 0 0 21 14l-8.188-3.639a2 2 0 0 0-1.624 0L3 14a11.6 11.6 0 0 0 1.62 6"/><path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  train: '<rect width="16" height="16" x="4" y="3" rx="2"/><path d="M4 11h16"/><path d="M12 3v8"/><path d="m8 19-2 3"/><path d="m18 22-2-3"/><path d="M8 15h.01"/><path d="M16 15h.01"/>',
  sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
  award: '<path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526"/><circle cx="12" cy="8" r="6"/>',
  "shield-check": '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  "trending-up": '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  "bar-chart": '<line x1="12" x2="12" y1="20" y2="10"/><line x1="18" x2="18" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="16"/>',
  "pie-chart": '<path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  cpu: '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/>',
  zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
  waves: '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
  building: '<rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>',
  landmark: '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
  "graduation-cap": '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  "book-open": '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  "check-circle": '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  "arrow-right": '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  coffee: '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  rocket: '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
  lightbulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>'
};
function buildIconSvg(name, color = "#0A3340", strokeWidth = 1.75) {
  const normalized = name.trim().toLowerCase().replace(/^fa-|^lucide-/, "");
  const body = ICON_PATHS[normalized];
  if (!body) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

// ../electron/services/presentation/slideDsl/chartBuilder.ts
var EDITORIAL_PALETTE = [
  "0A3340",
  "1F6F7F",
  "C9A063",
  "4E8D9C",
  "8A6528",
  "9CB6BC"
];
function cleanHex(raw, fallback) {
  const parsed = parseColor(raw);
  return parsed ? parsed.hex6 : fallback.replace(/^#/, "").toUpperCase();
}
function excelColName(colIdx0) {
  let n = colIdx0;
  let s = "";
  while (n >= 0) {
    s = String.fromCharCode(65 + n % 26) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}
function buildMinimalChartXlsx(categories, series) {
  const rowXmls = [];
  const headerCells = [
    `<c r="A1" t="inlineStr"><is><t></t></is></c>`,
    ...series.map((s, idx) => {
      const col = excelColName(idx + 1);
      return `<c r="${col}1" t="inlineStr"><is><t>${escapeXml(s.name)}</t></is></c>`;
    })
  ];
  rowXmls.push(`<row r="1">${headerCells.join("")}</row>`);
  categories.forEach((cat, rIdx) => {
    const rowNum = rIdx + 2;
    const cells = [
      `<c r="A${rowNum}" t="inlineStr"><is><t>${escapeXml(cat)}</t></is></c>`,
      ...series.map((s, sIdx) => {
        const col = excelColName(sIdx + 1);
        const v = Number.isFinite(s.values[rIdx]) ? s.values[rIdx] : 0;
        return `<c r="${col}${rowNum}"><v>${v}</v></c>`;
      })
    ];
    rowXmls.push(`<row r="${rowNum}">${cells.join("")}</row>`);
  });
  const files = {
    "[Content_Types].xml": strToU8(
      `${xmlHeader()}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`
    ),
    "_rels/.rels": strToU8(
      `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
    ),
    "xl/workbook.xml": strToU8(
      `${xmlHeader()}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `${xmlHeader()}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      `${xmlHeader()}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowXmls.join("")}</sheetData></worksheet>`
    )
  };
  return zipSync(files, { level: 6 });
}
function chartTextPr(hexColor, fontPt, fontFamily, bold = false) {
  const sz = Math.round(fontPt * 100);
  const b = bold ? ' b="1"' : "";
  const f = escapeXml(fontFamily);
  return `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}"${b}><a:solidFill><a:srgbClr val="${hexColor}"/></a:solidFill><a:latin typeface="${f}"/><a:ea typeface="${f}"/><a:cs typeface="${f}"/></a:defRPr></a:pPr><a:endParaRPr lang="zh-CN"/></a:p></c:txPr>`;
}
function catRefXml(categories) {
  const count = categories.length;
  const pts = categories.map((cat, i) => `<c:pt idx="${i}"><c:v>${escapeXml(cat)}</c:v></c:pt>`).join("");
  return `<c:cat><c:strRef><c:f>Sheet1!$A$2:$A$${count + 1}</c:f><c:strCache><c:ptCount val="${count}"/>${pts}</c:strCache></c:strRef></c:cat>`;
}
function valRefXml(values, colIdx0, catCount) {
  const col = excelColName(colIdx0 + 1);
  const pts = Array.from({ length: catCount }, (_, i) => {
    const v = Number.isFinite(values[i]) ? values[i] : 0;
    return `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`;
  }).join("");
  return `<c:val><c:numRef><c:f>Sheet1!$${col}$2:$${col}$${catCount + 1}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${catCount}"/>${pts}</c:numCache></c:numRef></c:val>`;
}
function seriesTxXml(name, colIdx0) {
  const col = excelColName(colIdx0 + 1);
  return `<c:tx><c:strRef><c:f>Sheet1!$${col}$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${escapeXml(name)}</c:v></c:pt></c:strCache></c:strRef></c:tx>`;
}
function buildSlideChartXml(spec) {
  const palette = spec.colors && spec.colors.length > 0 ? spec.colors.map((c, i) => cleanHex(c, EDITORIAL_PALETTE[i % EDITORIAL_PALETTE.length])) : EDITORIAL_PALETTE;
  const textColor = cleanHex(spec.textColor, "5F6E70");
  const gridColor = cleanHex(spec.gridColor, "E2DDD3");
  const font = spec.fontFamily || "Microsoft YaHei";
  const catCount = spec.categories.length;
  const pickColor = (s, idx) => s.color ? cleanHex(s.color, palette[idx % palette.length]) : palette[idx % palette.length];
  const isPieOrDoughnut = spec.type === "pie" || spec.type === "doughnut";
  const showLegend = spec.showLegend !== void 0 ? spec.showLegend : isPieOrDoughnut || spec.series.length > 1;
  const dLblPos = isPieOrDoughnut ? "" : spec.grouping === "stacked" || spec.grouping === "percentStacked" ? '<c:dLblPos val="ctr"/>' : '<c:dLblPos val="outEnd"/>';
  const pieLabelBg = isPieOrDoughnut ? '<c:spPr><a:solidFill><a:srgbClr val="FFFFFF"><a:alpha val="86000"/></a:srgbClr></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>' : "";
  const pieShowCat = isPieOrDoughnut && !showLegend ? "1" : "0";
  const dLblsXml = spec.showValues ? `<c:dLbls>${pieLabelBg}${dLblPos}${chartTextPr(isPieOrDoughnut ? "182628" : textColor, 9.5, font, isPieOrDoughnut)}<c:showLegendKey val="0"/><c:showVal val="${isPieOrDoughnut ? "0" : "1"}"/><c:showCatName val="${pieShowCat}"/><c:showSerName val="0"/><c:showPercent val="${isPieOrDoughnut ? "1" : "0"}"/><c:showBubbleSize val="0"/></c:dLbls>` : `<c:dLbls><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`;
  let plotContent = "";
  if (isPieOrDoughnut) {
    const first = spec.series[0];
    const dPts = spec.categories.map(
      (_, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/><c:spPr><a:solidFill><a:srgbClr val="${palette[i % palette.length]}"/></a:solidFill></c:spPr></c:dPt>`
    ).join("");
    const serXml = `<c:ser><c:idx val="0"/><c:order val="0"/>` + seriesTxXml(first.name, 0) + dPts + dLblsXml + catRefXml(spec.categories) + valRefXml(first.values, 0, catCount) + `</c:ser>`;
    if (spec.type === "doughnut") {
      const hole = Math.max(20, Math.min(85, Math.round(spec.holeSize ?? 62)));
      plotContent = `<c:doughnutChart><c:varyColors val="1"/>${serXml}<c:firstSliceAng val="0"/><c:holeSize val="${hole}"/></c:doughnutChart>`;
    } else {
      plotContent = `<c:pieChart><c:varyColors val="1"/>${serXml}<c:firstSliceAng val="0"/></c:pieChart>`;
    }
  } else {
    const axesXml = `<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${spec.barDirection === "bar" || spec.type === "bar" ? "l" : "b"}"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="${gridColor}"/></a:solidFill></a:ln></c:spPr>` + chartTextPr(textColor, 9.5, font) + `<c:crossAx val="222222222"/></c:catAx><c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${spec.barDirection === "bar" || spec.type === "bar" ? "b" : "l"}"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="${gridColor}"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>` + chartTextPr(textColor, 9.5, font) + `<c:crossAx val="111111111"/></c:valAx>`;
    if (spec.type === "line") {
      const ser = spec.series.map((s, i) => {
        const c = pickColor(s, i);
        return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${seriesTxXml(s.name, i)}<c:spPr><a:ln w="25400"><a:solidFill><a:srgbClr val="${c}"/></a:solidFill></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="5"/><c:spPr><a:solidFill><a:srgbClr val="${c}"/></a:solidFill></c:spPr></c:marker>` + dLblsXml + catRefXml(spec.categories) + valRefXml(s.values, i, catCount) + `</c:ser>`;
      }).join("");
      plotContent = `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}<c:axId val="111111111"/><c:axId val="222222222"/></c:lineChart>${axesXml}`;
    } else if (spec.type === "area") {
      const ser = spec.series.map((s, i) => {
        const c = pickColor(s, i);
        return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${seriesTxXml(s.name, i)}<c:spPr><a:solidFill><a:srgbClr val="${c}"><a:alpha val="65000"/></a:srgbClr></a:solidFill><a:ln w="19050"><a:solidFill><a:srgbClr val="${c}"/></a:solidFill></a:ln></c:spPr>` + dLblsXml + catRefXml(spec.categories) + valRefXml(s.values, i, catCount) + `</c:ser>`;
      }).join("");
      plotContent = `<c:areaChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}<c:axId val="111111111"/><c:axId val="222222222"/></c:areaChart>${axesXml}`;
    } else {
      const dir = spec.barDirection ?? (spec.type === "bar" ? "bar" : "col");
      const grouping = spec.grouping ?? "clustered";
      const overlap = grouping === "stacked" || grouping === "percentStacked" ? '<c:overlap val="100"/>' : "";
      const ser = spec.series.map((s, i) => {
        const c = pickColor(s, i);
        return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${seriesTxXml(s.name, i)}<c:spPr><a:solidFill><a:srgbClr val="${c}"/></a:solidFill></c:spPr>` + dLblsXml + catRefXml(spec.categories) + valRefXml(s.values, i, catCount) + `</c:ser>`;
      }).join("");
      plotContent = `<c:barChart><c:barDir val="${dir}"/><c:grouping val="${grouping}"/><c:varyColors val="0"/>${ser}<c:gapWidth val="120"/>${overlap}<c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>${axesXml}`;
    }
  }
  const titleXml = spec.title ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1150" b="1"><a:solidFill><a:srgbClr val="${textColor}"/></a:solidFill><a:latin typeface="${escapeXml(font)}"/><a:ea typeface="${escapeXml(font)}"/></a:defRPr></a:pPr><a:r><a:rPr lang="zh-CN" sz="1150" b="1"><a:solidFill><a:srgbClr val="${textColor}"/></a:solidFill></a:rPr><a:t>${escapeXml(spec.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>` : '<c:autoTitleDeleted val="1"/>';
  const legendXml = showLegend ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${chartTextPr(textColor, 9.5, font)}</c:legend>` : "";
  return `${xmlHeader()}
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:roundedCorners val="0"/>
  <c:chart>
    ${titleXml}
    <c:plotArea>
      <c:layout/>
      ${plotContent}
      <c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>
    </c:plotArea>
    ${legendXml}
    <c:plotVisOnly val="1"/>
  </c:chart>
  <c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>
  <c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData>
</c:chartSpace>`;
}

// ../electron/services/presentation/slideDsl/ooxmlWriter.ts
var EMU_PER_PX = 9525;
var POINTS_PER_PX = 72 / 96;
var REL = {
  officeDocument: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument",
  coreProps: "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties",
  extProps: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties",
  slideMaster: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster",
  slideLayout: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout",
  slide: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide",
  image: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image",
  theme: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme",
  chart: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart",
  package: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/package",
  notesSlide: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide"
};
function pxToEmu(px) {
  return Math.round(px * EMU_PER_PX);
}
function pxToCentiPt(px) {
  return Math.max(100, Math.round(px * POINTS_PER_PX * 100));
}
function clamp012(v) {
  return Math.max(0, Math.min(1, v));
}
function colorInnerXml(c, opacityMult = 1) {
  const a = clamp012(c.a * opacityMult);
  if (a >= 0.999) {
    return `<a:srgbClr val="${c.hex6}"/>`;
  }
  return `<a:srgbClr val="${c.hex6}"><a:alpha val="${Math.round(a * 1e5)}"/></a:srgbClr>`;
}
function normalizeGradientTransparentStops(grad) {
  const stops = grad.stops.map((s) => ({ pos: s.pos, color: { ...s.color } }));
  for (let i = 0; i < stops.length; i++) {
    const cur = stops[i].color;
    if (cur.a === 0 && cur.hex6 === "000000") {
      const prev = i > 0 && stops[i - 1].color.a > 0 ? stops[i - 1].color : null;
      const next = i + 1 < stops.length && stops[i + 1].color.a > 0 ? stops[i + 1].color : null;
      const donor = prev ?? next;
      if (donor) {
        cur.r = donor.r;
        cur.g = donor.g;
        cur.b = donor.b;
        cur.hex6 = donor.hex6;
      }
    }
  }
  return { ...grad, stops };
}
function fillXml(bg, opacityMult = 1) {
  if (bg.kind === "none") return "<a:noFill/>";
  if (bg.kind === "solid") {
    if (bg.color.a * opacityMult <= 1e-3) return "<a:noFill/>";
    return `<a:solidFill>${colorInnerXml(bg.color, opacityMult)}</a:solidFill>`;
  }
  const norm = normalizeGradientTransparentStops(bg);
  const gsXml = norm.stops.map(
    (s) => `<a:gs pos="${Math.max(0, Math.min(1e5, Math.round(s.pos * 1e5)))}">${colorInnerXml(s.color, opacityMult)}</a:gs>`
  ).join("");
  return `<a:gradFill rotWithShape="1"><a:gsLst>${gsXml}</a:gsLst><a:lin ang="${norm.ooxmlAngle}" scaled="1"/></a:gradFill>`;
}
function prstGeomXml(borderRadius, w, h) {
  const r = typeof borderRadius === "number" && borderRadius > 0 ? borderRadius : 0;
  if (r <= 0) return '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
  const shortSide = Math.max(1, Math.min(w, h));
  const adj = Math.max(0, Math.min(5e4, Math.round(r / shortSide * 1e5)));
  return `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${adj}"/></a:avLst></a:prstGeom>`;
}
function resolveFullBorder(node) {
  const s = node.style;
  if (s.border) {
    const parsed = parseBorderShorthand(s.border);
    if (parsed && parsed.style !== "none") {
      return { width: parsed.width, style: parsed.style, color: parsed.color };
    }
  }
  if (typeof s.borderWidth === "number" && s.borderWidth > 0 && s.borderStyle !== "none") {
    const col = parseColor(s.borderColor) ?? { r: 0, g: 0, b: 0, a: 1, hex6: "000000" };
    if (col.a > 0) {
      return {
        width: s.borderWidth,
        style: s.borderStyle === "dashed" || s.borderStyle === "dotted" ? s.borderStyle : "solid",
        color: col
      };
    }
  }
  return null;
}
function lineXml(border, opacityMult = 1) {
  if (!border || border.width <= 0) return "<a:ln><a:noFill/></a:ln>";
  const wEmu = Math.max(6350, Math.round(border.width * EMU_PER_PX));
  const dashXml = border.style === "dashed" ? '<a:prstDash val="dash"/>' : border.style === "dotted" ? '<a:prstDash val="sysDot"/>' : "";
  return `<a:ln w="${wEmu}"><a:solidFill>${colorInnerXml(border.color, opacityMult)}</a:solidFill>${dashXml}</a:ln>`;
}
function createMediaRegistry() {
  const byHash = /* @__PURE__ */ new Map();
  return {
    byHash,
    register(buf, rawExt) {
      const ext = rawExt.toLowerCase().replace(/^\./, "") === "jpeg" ? "jpg" : rawExt.toLowerCase().replace(/^\./, "");
      const hash = crypto.createHash("sha1").update(buf).digest("hex").slice(0, 16);
      const key = `${hash}.${ext}`;
      let entry = byHash.get(key);
      if (!entry) {
        const fileName = `image${byHash.size + 1}_${hash.slice(0, 8)}.${ext}`;
        entry = {
          fileName,
          ext,
          data: buf instanceof Uint8Array ? buf : new Uint8Array(buf)
        };
        byHash.set(key, entry);
      }
      return entry.fileName;
    }
  };
}
function splitRunsIntoParagraphs(runs, textTransform) {
  const paragraphs = [[]];
  const applyTransform = (s) => {
    if (textTransform === "uppercase") return s.toUpperCase();
    if (textTransform === "lowercase") return s.toLowerCase();
    return s;
  };
  for (const run of runs) {
    const parts = run.text.replace(/\r\n?/g, "\n").split("\n");
    for (let i = 0; i < parts.length; i++) {
      const textPart = applyTransform(parts[i]);
      if (textPart.length > 0) {
        paragraphs[paragraphs.length - 1].push({
          ...run,
          text: textPart,
          lineBreakAfter: false
        });
      }
      if (i < parts.length - 1) {
        paragraphs.push([]);
      }
    }
    if (run.lineBreakAfter) {
      paragraphs.push([]);
    }
  }
  if (paragraphs.length > 1 && paragraphs[paragraphs.length - 1].length === 0) {
    paragraphs.pop();
  }
  return paragraphs;
}
function buildTextBodyXml(layout, opacityMult) {
  const mt = layout.measuredText;
  if (!mt || mt.runs.length === 0) {
    return '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="zh-CN"/></a:p></p:txBody>';
  }
  const pad = resolvePadding(layout.style);
  const lIns = pxToEmu(pad.left);
  const rIns = pxToEmu(pad.right);
  const tIns = pxToEmu(pad.top);
  const bIns = pxToEmu(pad.bottom);
  const vAlign = layout.style.verticalAlign;
  const anchor = vAlign === "middle" ? "ctr" : vAlign === "bottom" ? "b" : "t";
  const innerBoxW = Math.max(0, layout.width - pad.left - pad.right);
  const isTightSingleLine = mt.lineCount <= 1 && !mt.plainText.includes("\n") && Math.abs(innerBoxW - mt.width) <= 10;
  const wrapMode = isTightSingleLine ? "none" : "square";
  const alignMap = {
    left: "l",
    center: "ctr",
    right: "r",
    justify: "just"
  };
  const algn = alignMap[layout.inheritedTextStyle.textAlign] ?? "l";
  const lh = layout.inheritedTextStyle.lineHeight;
  let lnSpcXml = "";
  if (typeof lh === "number" && Number.isFinite(lh) && lh > 0) {
    if (lh <= 4) {
      const pct = Math.max(75e3, Math.min(3e5, Math.round(lh / 1.2 * 1e5)));
      lnSpcXml = `<a:lnSpc><a:spcPct val="${pct}"/></a:lnSpc>`;
    } else {
      lnSpcXml = `<a:lnSpc><a:spcPts val="${pxToCentiPt(lh)}"/></a:lnSpc>`;
    }
  }
  const paragraphs = splitRunsIntoParagraphs(mt.runs, layout.style.textTransform);
  const pXmls = paragraphs.map((pRuns) => {
    if (pRuns.length === 0) {
      const sz = pxToCentiPt(layout.inheritedTextStyle.fontSize);
      return `<a:p><a:pPr algn="${algn}">${lnSpcXml}</a:pPr><a:endParaRPr lang="zh-CN" sz="${sz}"/></a:p>`;
    }
    const rXmls = pRuns.map((r) => {
      const sz = pxToCentiPt(r.fontSize);
      const bAttr = r.fontWeight >= 600 ? ' b="1"' : "";
      const iAttr = r.italic ? ' i="1"' : "";
      const uAttr = r.underline ? ' u="sng"' : "";
      const strikeAttr = r.strike ? ' strike="sngStrike"' : "";
      const spcVal = Math.round(r.letterSpacing * POINTS_PER_PX * 100);
      const spcAttr = spcVal !== 0 ? ` spc="${spcVal}"` : "";
      const col = parseColor(r.color) ?? { r: 26, g: 32, b: 44, a: 1, hex6: "1A202C" };
      const preserve = /^\s|\s$/.test(r.text) ? ' xml:space="preserve"' : "";
      return `<a:r><a:rPr lang="zh-CN" altLang="en-US" sz="${sz}"${bAttr}${iAttr}${uAttr}${strikeAttr}${spcAttr} dirty="0"><a:solidFill>${colorInnerXml(col, opacityMult)}</a:solidFill><a:latin typeface="${escapeXml(r.fontFamily)}"/><a:ea typeface="${escapeXml(r.eaFontFamily)}"/><a:cs typeface="${escapeXml(r.fontFamily)}"/></a:rPr><a:t${preserve}>${escapeXml(r.text)}</a:t></a:r>`;
    }).join("");
    return `<a:p><a:pPr algn="${algn}">${lnSpcXml}</a:pPr>${rXmls}</a:p>`;
  });
  return `<p:txBody><a:bodyPr wrap="${wrapMode}" lIns="${lIns}" tIns="${tIns}" rIns="${rIns}" bIns="${bIns}" anchor="${anchor}"><a:noAutofit/></a:bodyPr><a:lstStyle/>` + pXmls.join("") + `</p:txBody>`;
}
function normalizeTableCell(cell) {
  if (typeof cell === "object" && cell !== null && "text" in cell) {
    return cell;
  }
  return { text: cell === void 0 || cell === null ? "" : String(cell) };
}
function buildTableGraphicFrameXml(layout, shapeId) {
  const props = layout.node.props;
  const headers = Array.isArray(props.headers) ? props.headers : [];
  const rows = Array.isArray(props.rows) ? props.rows : [];
  const colCount = Math.max(
    headers.length,
    ...rows.map((r) => Array.isArray(r) ? r.length : 0),
    1
  );
  const rawCols = Array.isArray(props.columns) ? props.columns.map((v) => Number(v)).filter((n) => Number.isFinite(n) && n > 0) : [];
  let colWidthsPx;
  if (rawCols.length === colCount) {
    const sum = rawCols.reduce((a, b) => a + b, 0) || 1;
    colWidthsPx = rawCols.map((w) => w / sum * layout.width);
  } else {
    colWidthsPx = Array.from({ length: colCount }, () => layout.width / colCount);
  }
  const totalRows = (headers.length > 0 ? 1 : 0) + rows.length;
  const rowHeightEmu = pxToEmu(layout.height / Math.max(1, totalRows));
  const headerBg = parseColor(typeof props.headerBackground === "string" ? props.headerBackground : "#0A3340");
  const headerFg = parseColor(typeof props.headerColor === "string" ? props.headerColor : "#FFFFFF");
  const rowBg = parseColor(typeof props.rowBackground === "string" ? props.rowBackground : "#FFFFFF");
  const zebraBg = parseColor(typeof props.zebraBackground === "string" ? props.zebraBackground : "#F7F3EC");
  const borderCol = parseColor(typeof props.borderColor === "string" ? props.borderColor : "#E2DDD3");
  const defaultFg = parseColor(
    (typeof props.color === "string" ? props.color : void 0) ?? layout.style.color ?? "#1E2A2D"
  );
  const defaultFontSize = (typeof props.fontSize === "number" ? props.fontSize : void 0) ?? layout.style.fontSize ?? 13;
  const latinFont = layout.inheritedTextStyle.fontFamily;
  const eaFont = layout.inheritedTextStyle.eaFontFamily;
  const borderLine = `<a:ln w="6350"><a:solidFill>${colorInnerXml(borderCol)}</a:solidFill></a:ln>`;
  const bordersXml = `<a:lnL w="6350"><a:solidFill>${colorInnerXml(borderCol)}</a:solidFill></a:lnL><a:lnR w="6350"><a:solidFill>${colorInnerXml(borderCol)}</a:solidFill></a:lnR><a:lnT w="6350"><a:solidFill>${colorInnerXml(borderCol)}</a:solidFill></a:lnT><a:lnB w="6350"><a:solidFill>${colorInnerXml(borderCol)}</a:solidFill></a:lnB>`;
  const renderRowXml = (cells, isHeader, rowIdx) => {
    const tcXmls = [];
    let skipCount = 0;
    for (let c = 0; c < colCount; c++) {
      if (skipCount > 0) {
        skipCount--;
        tcXmls.push(
          `<a:tc hMerge="1"><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="zh-CN"/></a:p></a:txBody><a:tcPr/></a:tc>`
        );
        continue;
      }
      const cell = normalizeTableCell(cells[c] ?? "");
      const span = cell.colSpan && cell.colSpan > 1 ? Math.min(cell.colSpan, colCount - c) : 1;
      if (span > 1) skipCount = span - 1;
      const algn = cell.align === "center" ? "ctr" : cell.align === "right" ? "r" : "l";
      const fg = cell.color ? parseColor(cell.color) ?? defaultFg : isHeader ? headerFg : defaultFg;
      const bg = cell.background ? parseColor(cell.background) ?? rowBg : isHeader ? headerBg : rowIdx % 2 === 1 ? zebraBg : rowBg;
      const sz = pxToCentiPt(cell.fontSize ?? (isHeader ? defaultFontSize : defaultFontSize));
      const boldAttr = cell.bold ?? isHeader ? ' b="1"' : "";
      const spanAttr = span > 1 ? ` gridSpan="${span}"` : "";
      tcXmls.push(
        `<a:tc${spanAttr}><a:txBody><a:bodyPr anchor="ctr" lIns="76200" rIns="76200" tIns="38100" bIns="38100"/><a:lstStyle/><a:p><a:pPr algn="${algn}"/><a:r><a:rPr lang="zh-CN" sz="${sz}"${boldAttr} dirty="0"><a:solidFill>${colorInnerXml(fg)}</a:solidFill><a:latin typeface="${escapeXml(latinFont)}"/><a:ea typeface="${escapeXml(eaFont)}"/><a:cs typeface="${escapeXml(latinFont)}"/></a:rPr><a:t>${escapeXml(cell.text)}</a:t></a:r></a:p></a:txBody><a:tcPr marL="76200" marR="76200" marT="38100" marB="38100">${bordersXml}<a:solidFill>${colorInnerXml(bg)}</a:solidFill></a:tcPr></a:tc>`
      );
    }
    return `<a:tr h="${rowHeightEmu}">${tcXmls.join("")}</a:tr>`;
  };
  const gridColsXml = colWidthsPx.map((w) => `<a:gridCol w="${pxToEmu(w)}"/>`).join("");
  const headerXml = headers.length > 0 ? renderRowXml(headers, true, 0) : "";
  const bodyXml = rows.map((r, ri) => renderRowXml(Array.isArray(r) ? r : [], false, ri)).join("");
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${shapeId}" name="Table ${shapeId}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${pxToEmu(layout.x)}" y="${pxToEmu(layout.y)}"/><a:ext cx="${pxToEmu(layout.width)}" cy="${pxToEmu(layout.height)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="${headers.length > 0 ? "1" : "0"}" bandRow="0"/><a:tblGrid>${gridColsXml}</a:tblGrid>${headerXml}${bodyXml}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
}
function loadImageBuffer(src, projectDir) {
  const trimmed = src.trim();
  if (trimmed.startsWith("data:")) {
    const m = trimmed.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,([\s\S]+)$/);
    if (!m) return null;
    const sub = m[1].toLowerCase();
    const extHint2 = sub.includes("svg") ? "svg" : sub === "jpeg" ? "jpg" : sub;
    return { buf: Buffer.from(m[2], "base64"), extHint: extHint2 };
  }
  const abs = path2.isAbsolute(trimmed) ? trimmed : path2.resolve(projectDir, trimmed);
  if (!fs.existsSync(abs)) return null;
  const extHint = path2.extname(abs).toLowerCase().replace(/^\./, "") || "png";
  return { buf: fs.readFileSync(abs), extHint };
}
async function compileSingleSlide(page, slideIdx, mediaRegistry) {
  const root = page.layout;
  const projectDir = page.projectDir ?? process.cwd();
  const rels = [
    { id: "rId1", type: REL.slideLayout, target: "../slideLayouts/slideLayout1.xml" }
  ];
  const charts = [];
  let nextRelNum = 2;
  let nextShapeId = 2;
  const allocRel = (type, target) => {
    const existing = rels.find((r) => r.type === type && r.target === target);
    if (existing) return existing.id;
    const id = `rId${nextRelNum++}`;
    rels.push({ id, type, target });
    return id;
  };
  const rawSlideBg = root.style.background ?? root.style.backgroundColor ?? (typeof root.node.props.background === "string" ? root.node.props.background : void 0) ?? "#FFFFFF";
  const slideBgParsed = parseBackground(rawSlideBg);
  const bgXml = slideBgParsed.kind !== "none" ? `<p:bg><p:bgPr>${fillXml(slideBgParsed, 1)}<a:effectLst/></p:bgPr></p:bg>` : `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`;
  const shapesXml = [];
  const emitSideBorderRects = (n, opacityMult) => {
    const sides = [
      {
        raw: n.style.borderTop,
        rect: (bw) => ({ x: n.x, y: n.y, w: n.width, h: bw })
      },
      {
        raw: n.style.borderBottom,
        rect: (bw) => ({ x: n.x, y: Math.max(0, n.y + n.height - bw), w: n.width, h: bw })
      },
      {
        raw: n.style.borderLeft,
        rect: (bw) => ({ x: n.x, y: n.y, w: bw, h: n.height })
      },
      {
        raw: n.style.borderRight,
        rect: (bw) => ({ x: Math.max(0, n.x + n.width - bw), y: n.y, w: bw, h: n.height })
      }
    ];
    for (const side of sides) {
      if (!side.raw) continue;
      const parsed = parseBorderShorthand(side.raw);
      if (!parsed || parsed.style === "none") continue;
      const r = side.rect(parsed.width);
      if (r.w <= 0 || r.h <= 0) continue;
      const sid = nextShapeId++;
      if (parsed.style === "dashed" || parsed.style === "dotted") {
        const isHoriz = r.w >= r.h;
        const cxEmu = isHoriz ? pxToEmu(r.w) : 0;
        const cyEmu = isHoriz ? 0 : pxToEmu(r.h);
        shapesXml.push(
          `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${sid}" name="Border ${sid}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="${pxToEmu(r.x)}" y="${pxToEmu(r.y)}"/><a:ext cx="${cxEmu}" cy="${cyEmu}"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom>${lineXml({ width: parsed.width, style: parsed.style, color: parsed.color }, opacityMult)}</p:spPr></p:cxnSp>`
        );
      } else {
        shapesXml.push(
          `<p:sp><p:nvSpPr><p:cNvPr id="${sid}" name="Rule ${sid}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${pxToEmu(r.x)}" y="${pxToEmu(r.y)}"/><a:ext cx="${pxToEmu(r.w)}" cy="${Math.max(6350, pxToEmu(r.h))}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill>${colorInnerXml(parsed.color, opacityMult)}</a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`
        );
      }
    }
  };
  const emitSvgGraphic = async (svgXml, n, opacityMult) => {
    if (n.width <= 0 || n.height <= 0) return;
    const sid = nextShapeId++;
    const svgBuf = Buffer.from(svgXml, "utf8");
    const svgFile = mediaRegistry.register(svgBuf, "svg");
    const svgRId = allocRel(REL.image, `../media/${svgFile}`);
    const pngBuf = await rasterizeSvgToPng(svgXml, n.width, n.height);
    const alphaXml = opacityMult < 0.999 ? `<a:alphaModFix amt="${Math.round(opacityMult * 1e5)}"/>` : "";
    let blipXml;
    if (pngBuf) {
      const pngFile = mediaRegistry.register(pngBuf, "png");
      const pngRId = allocRel(REL.image, `../media/${pngFile}`);
      blipXml = `<a:blip r:embed="${pngRId}">${alphaXml}<a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="${svgRId}"/></a:ext></a:extLst></a:blip>`;
    } else {
      blipXml = `<a:blip r:embed="${svgRId}">${alphaXml}</a:blip>`;
    }
    shapesXml.push(
      `<p:pic><p:nvPicPr><p:cNvPr id="${sid}" name="Vector ${sid}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill>${blipXml}<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${pxToEmu(n.x)}" y="${pxToEmu(n.y)}"/><a:ext cx="${pxToEmu(n.width)}" cy="${pxToEmu(n.height)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`
    );
  };
  const visit = async (n, inheritedOpacity) => {
    const ownOpacity = typeof n.style.opacity === "number" ? clamp012(n.style.opacity) : 1;
    const effOpacity = inheritedOpacity * ownOpacity;
    const tag = n.node.tag;
    if (tag === "Slide") {
      const ordered = [...n.children].map((c, idx) => ({ c, idx, z: typeof c.style.zIndex === "number" ? c.style.zIndex : 0 })).sort((a, b) => a.z - b.z || a.idx - b.idx);
      for (const item of ordered) {
        await visit(item.c, effOpacity);
      }
      return;
    }
    if (tag === "Box" || tag === "Text") {
      const bg = parseBackground(n.style.background ?? n.style.backgroundColor);
      const fullBorder = resolveFullBorder(n);
      const hasText = Boolean(n.measuredText && n.measuredText.runs.length > 0);
      if ((bg.kind !== "none" || fullBorder !== null || hasText) && (n.width > 0 || n.height > 0)) {
        const sid = nextShapeId++;
        const txBoxAttr = hasText && bg.kind === "none" && !fullBorder ? ' txBox="1"' : "";
        const txBody = hasText ? buildTextBodyXml(n, effOpacity) : "";
        shapesXml.push(
          `<p:sp><p:nvSpPr><p:cNvPr id="${sid}" name="${tag} ${sid}"/><p:cNvSpPr${txBoxAttr}/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${pxToEmu(n.x)}" y="${pxToEmu(n.y)}"/><a:ext cx="${Math.max(0, pxToEmu(n.width))}" cy="${Math.max(0, pxToEmu(n.height))}"/></a:xfrm>${prstGeomXml(n.style.borderRadius, n.width, n.height)}${fillXml(bg, effOpacity)}${lineXml(fullBorder, effOpacity)}</p:spPr>${txBody}</p:sp>`
        );
      }
      emitSideBorderRects(n, effOpacity);
      if (n.children.length > 0) {
        const ordered = [...n.children].map((c, idx) => ({ c, idx, z: typeof c.style.zIndex === "number" ? c.style.zIndex : 0 })).sort((a, b) => a.z - b.z || a.idx - b.idx);
        for (const item of ordered) {
          await visit(item.c, effOpacity);
        }
      }
      return;
    }
    if (tag === "Image") {
      const src = typeof n.node.props.src === "string" ? n.node.props.src : "";
      if (!src || n.width <= 0 || n.height <= 0) return;
      const loaded = loadImageBuffer(src, projectDir);
      if (!loaded) return;
      const dims = readImageDimensionsFromBuffer(loaded.buf);
      if (dims.format === "svg" || loaded.extHint === "svg") {
        await emitSvgGraphic(loaded.buf.toString("utf8"), n, effOpacity);
        return;
      }
      let embedBuf = loaded.buf;
      let ext = dims.format !== "unknown" ? dims.format : loaded.extHint;
      if (ext === "webp") {
        try {
          const sharpFn = tryLoadSharp();
          if (typeof sharpFn === "function") {
            embedBuf = await sharpFn(loaded.buf).jpeg({ quality: 90 }).toBuffer();
            ext = "jpg";
          }
        } catch {
        }
      }
      const fit = n.node.props.objectFit ?? n.style.objectFit ?? "cover";
      const placement = computeObjectFitPlacement(
        dims.width,
        dims.height,
        n.x,
        n.y,
        n.width,
        n.height,
        fit
      );
      const mediaFile = mediaRegistry.register(embedBuf, ext);
      const rId = allocRel(REL.image, `../media/${mediaFile}`);
      const sid = nextShapeId++;
      const sr = placement.srcRect;
      const srcRectXml = sr.l > 0 || sr.t > 0 || sr.r > 0 || sr.b > 0 ? `<a:srcRect l="${sr.l}" t="${sr.t}" r="${sr.r}" b="${sr.b}"/>` : "";
      const alphaXml = effOpacity < 0.999 ? `<a:alphaModFix amt="${Math.round(effOpacity * 1e5)}"/>` : "";
      const fullBorder = resolveFullBorder(n);
      shapesXml.push(
        `<p:pic><p:nvPicPr><p:cNvPr id="${sid}" name="Image ${sid}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rId}">${alphaXml}</a:blip>${srcRectXml}<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${pxToEmu(placement.x)}" y="${pxToEmu(placement.y)}"/><a:ext cx="${pxToEmu(placement.w)}" cy="${pxToEmu(placement.h)}"/></a:xfrm>${prstGeomXml(n.style.borderRadius, placement.w, placement.h)}${fullBorder ? lineXml(fullBorder, effOpacity) : ""}</p:spPr></p:pic>`
      );
      return;
    }
    if (tag === "Icon") {
      const name = typeof n.node.props.name === "string" ? n.node.props.name : "";
      const col = (typeof n.node.props.color === "string" ? n.node.props.color : void 0) ?? n.style.color ?? n.inheritedTextStyle.color ?? "#0A3340";
      const sw = typeof n.node.props.strokeWidth === "number" ? n.node.props.strokeWidth : 1.75;
      const svgXml = buildIconSvg(name, col, sw);
      if (svgXml) {
        await emitSvgGraphic(svgXml, n, effOpacity);
      }
      return;
    }
    if (tag === "SVG" || tag === "svg") {
      if (n.node.rawSvg) {
        await emitSvgGraphic(n.node.rawSvg, n, effOpacity);
      }
      return;
    }
    if (tag === "Chart") {
      const p = n.node.props;
      const rawType = typeof p.type === "string" ? p.type.toLowerCase() : "column";
      const chartType = rawType === "bar" || rawType === "column" || rawType === "line" || rawType === "area" || rawType === "pie" || rawType === "doughnut" ? rawType : "column";
      const categories = Array.isArray(p.categories) ? p.categories.map(String) : Array.isArray(p.labels) ? p.labels.map(String) : [];
      let series = [];
      if (Array.isArray(p.series)) {
        series = p.series.map((s, idx) => ({
          name: typeof s.name === "string" ? s.name : `\u7CFB\u5217 ${idx + 1}`,
          values: Array.isArray(s.values) ? s.values.map((v) => Number(v) || 0) : Array.isArray(s.data) ? s.data.map((v) => Number(v) || 0) : [],
          color: typeof s.color === "string" ? s.color : void 0
        }));
      } else if (Array.isArray(p.values) || Array.isArray(p.data)) {
        const arr = Array.isArray(p.values) ? p.values : p.data;
        series = [
          {
            name: typeof p.title === "string" ? p.title : "\u6570\u503C",
            values: arr.map((v) => Number(v) || 0)
          }
        ];
      }
      if (categories.length === 0 || series.length === 0) return;
      const spec = {
        type: chartType,
        title: typeof p.title === "string" ? p.title : void 0,
        categories,
        series,
        colors: Array.isArray(p.colors) ? p.colors.map(String) : void 0,
        barDirection: p.barDirection === "bar" || p.barDirection === "col" ? p.barDirection : void 0,
        grouping: p.grouping === "clustered" || p.grouping === "stacked" || p.grouping === "percentStacked" ? p.grouping : void 0,
        holeSize: typeof p.holeSize === "number" ? p.holeSize : void 0,
        showLegend: typeof p.showLegend === "boolean" ? p.showLegend : void 0,
        showValues: typeof p.showValues === "boolean" ? p.showValues : void 0,
        textColor: typeof p.textColor === "string" ? p.textColor : n.style.color,
        gridColor: typeof p.gridColor === "string" ? p.gridColor : void 0,
        fontFamily: (typeof p.fontFamily === "string" ? p.fontFamily : void 0) ?? n.inheritedTextStyle.eaFontFamily
      };
      const localIdx = charts.length + 1;
      const chartFileName = `chart${slideIdx + 1}_${localIdx}.xml`;
      const workbookFileName = `chart${slideIdx + 1}_${localIdx}.xlsx`;
      const chartXml = buildSlideChartXml(spec);
      const workbookBytes = buildMinimalChartXlsx(categories, series);
      charts.push({
        chartFileName,
        chartXml,
        workbookFileName,
        workbookBytes
      });
      const rId = allocRel(REL.chart, `../charts/${chartFileName}`);
      const sid = nextShapeId++;
      shapesXml.push(
        `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${sid}" name="Chart ${sid}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${pxToEmu(n.x)}" y="${pxToEmu(n.y)}"/><a:ext cx="${pxToEmu(n.width)}" cy="${pxToEmu(n.height)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="${rId}"/></a:graphicData></a:graphic></p:graphicFrame>`
      );
      return;
    }
    if (tag === "Table") {
      const sid = nextShapeId++;
      shapesXml.push(buildTableGraphicFrameXml(n, sid));
    }
  };
  await visit(root, 1);
  const notesText = page.notes ?? (typeof root.node.props.notes === "string" ? root.node.props.notes : void 0);
  let notesXml;
  if (notesText && notesText.trim().length > 0) {
    allocRel(REL.notesSlide, `../notesSlides/notesSlide${slideIdx + 1}.xml`);
    notesXml = `${xmlHeader()}
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes Placeholder"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="zh-CN" dirty="0"/><a:t>${escapeXml(notesText)}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:notes>`;
  }
  const slideXml = `${xmlHeader()}
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld>${bgXml}<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapesXml.join("")}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  return {
    slideXml,
    rels,
    charts,
    notesXml
  };
}
function buildStaticThemeXml() {
  return `${xmlHeader()}
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="TokenySlideDSL">
  <a:themeElements>
    <a:clrScheme name="TokenyEditorial">
      <a:dk1><a:srgbClr val="1A202C"/></a:dk1>
      <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="0A3340"/></a:dk2>
      <a:lt2><a:srgbClr val="F7F3EC"/></a:lt2>
      <a:accent1><a:srgbClr val="0A3340"/></a:accent1>
      <a:accent2><a:srgbClr val="1F6F7F"/></a:accent2>
      <a:accent3><a:srgbClr val="C9A063"/></a:accent3>
      <a:accent4><a:srgbClr val="4E8D9C"/></a:accent4>
      <a:accent5><a:srgbClr val="8A6528"/></a:accent5>
      <a:accent6><a:srgbClr val="7A8B8E"/></a:accent6>
      <a:hlink><a:srgbClr val="1F6F7F"/></a:hlink>
      <a:folHlink><a:srgbClr val="6B7280"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="TokenyFonts">
      <a:majorFont><a:latin typeface="Arial"/><a:ea typeface="Microsoft YaHei"/><a:cs typeface="Arial"/></a:majorFont>
      <a:minorFont><a:latin typeface="Arial"/><a:ea typeface="Microsoft YaHei"/><a:cs typeface="Arial"/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Office">
      <a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>
      <a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>
      <a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
      <a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>`;
}
function contentTypeForExt(ext) {
  switch (ext) {
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "gif":
      return "image/gif";
    case "webp":
      return "image/webp";
    case "svg":
      return "image/svg+xml";
    default:
      return `image/${ext}`;
  }
}
async function compileLayoutsToPptxBuffer(options) {
  const slideW = options.slideWidth ?? 1280;
  const slideH = options.slideHeight ?? 720;
  const slideWEmu = pxToEmu(slideW);
  const slideHEmu = pxToEmu(slideH);
  const title = options.title ?? "Tokeny Presentation";
  const author = options.author ?? "Tokeny";
  const mediaRegistry = createMediaRegistry();
  const compiledSlides = [];
  for (let i = 0; i < options.pages.length; i++) {
    compiledSlides.push(await compileSingleSlide(options.pages[i], i, mediaRegistry));
  }
  const slideCount = compiledSlides.length;
  const mediaExts = /* @__PURE__ */ new Set();
  for (const entry of mediaRegistry.byHash.values()) {
    mediaExts.add(entry.ext);
  }
  const chartPartNames = [];
  const notesSlideNums = [];
  compiledSlides.forEach((s, i) => {
    for (const ch of s.charts) chartPartNames.push(`/ppt/charts/${ch.chartFileName}`);
    if (s.notesXml) notesSlideNums.push(i + 1);
  });
  const extDefaultsXml = Array.from(mediaExts).map((ext) => `<Default Extension="${ext}" ContentType="${contentTypeForExt(ext)}"/>`).join("");
  const slideOverridesXml = Array.from(
    { length: slideCount },
    (_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
  ).join("");
  const chartOverridesXml = chartPartNames.map(
    (p) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`
  ).join("");
  const notesOverridesXml = notesSlideNums.map(
    (n) => `<Override PartName="/ppt/notesSlides/notesSlide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`
  ).join("");
  const files = {};
  files["[Content_Types].xml"] = strToU8(
    `${xmlHeader()}
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>` + extDefaultsXml + `<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` + slideOverridesXml + chartOverridesXml + notesOverridesXml + `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`
  );
  files["_rels/.rels"] = strToU8(
    relationships([
      { id: "rId1", type: REL.officeDocument, target: "ppt/presentation.xml" },
      { id: "rId2", type: REL.coreProps, target: "docProps/core.xml" },
      { id: "rId3", type: REL.extProps, target: "docProps/app.xml" }
    ])
  );
  const sldIdList = Array.from(
    { length: slideCount },
    (_, i) => `<p:sldId id="${256 + i}" r:id="rId${3 + i}"/>`
  ).join("");
  files["ppt/presentation.xml"] = strToU8(
    `${xmlHeader()}
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${sldIdList}</p:sldIdLst><p:sldSz cx="${slideWEmu}" cy="${slideHEmu}"/><p:notesSz cx="${slideHEmu}" cy="${Math.round(slideWEmu * 9144e3 / 12192e3)}"/><p:defaultTextStyle><a:defPPr><a:defRPr lang="zh-CN"/></a:defPPr></p:defaultTextStyle></p:presentation>`
  );
  const presRels = [
    { id: "rId1", type: REL.slideMaster, target: "slideMasters/slideMaster1.xml" },
    { id: "rId2", type: REL.theme, target: "theme/theme1.xml" },
    ...Array.from({ length: slideCount }, (_, i) => ({
      id: `rId${3 + i}`,
      type: REL.slide,
      target: `slides/slide${i + 1}.xml`
    }))
  ];
  files["ppt/_rels/presentation.xml.rels"] = strToU8(relationships(presRels));
  files["ppt/slideMasters/slideMaster1.xml"] = strToU8(
    `${xmlHeader()}
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`
  );
  files["ppt/slideMasters/_rels/slideMaster1.xml.rels"] = strToU8(
    relationships([
      { id: "rId1", type: REL.slideLayout, target: "../slideLayouts/slideLayout1.xml" },
      { id: "rId2", type: REL.theme, target: "../theme/theme1.xml" }
    ])
  );
  files["ppt/slideLayouts/slideLayout1.xml"] = strToU8(
    `${xmlHeader()}
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`
  );
  files["ppt/slideLayouts/_rels/slideLayout1.xml.rels"] = strToU8(
    relationships([
      { id: "rId1", type: REL.slideMaster, target: "../slideMasters/slideMaster1.xml" }
    ])
  );
  files["ppt/theme/theme1.xml"] = strToU8(buildStaticThemeXml());
  for (let i = 0; i < compiledSlides.length; i++) {
    const s = compiledSlides[i];
    files[`ppt/slides/slide${i + 1}.xml`] = strToU8(s.slideXml);
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = strToU8(relationships(s.rels));
    for (const ch of s.charts) {
      files[`ppt/charts/${ch.chartFileName}`] = strToU8(ch.chartXml);
      files[`ppt/embeddings/${ch.workbookFileName}`] = ch.workbookBytes;
      files[`ppt/charts/_rels/${ch.chartFileName}.rels`] = strToU8(
        relationships([
          { id: "rId1", type: REL.package, target: `../embeddings/${ch.workbookFileName}` }
        ])
      );
    }
    if (s.notesXml) {
      files[`ppt/notesSlides/notesSlide${i + 1}.xml`] = strToU8(s.notesXml);
      files[`ppt/notesSlides/_rels/notesSlide${i + 1}.xml.rels`] = strToU8(
        relationships([
          { id: "rId1", type: REL.slide, target: `../slides/slide${i + 1}.xml` }
        ])
      );
    }
  }
  for (const media of mediaRegistry.byHash.values()) {
    files[`ppt/media/${media.fileName}`] = media.data;
  }
  const now = (/* @__PURE__ */ new Date()).toISOString().replace(/\.\d+Z$/, "Z");
  files["docProps/core.xml"] = strToU8(
    `${xmlHeader()}
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escapeXml(title)}</dc:title><dc:creator>${escapeXml(author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`
  );
  files["docProps/app.xml"] = strToU8(
    `${xmlHeader()}
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Tokeny SlideDSL</Application><Slides>${slideCount}</Slides></Properties>`
  );
  const zipped = zipSync(files, { level: 6 });
  return Buffer.from(zipped.buffer, zipped.byteOffset, zipped.byteLength);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  compileLayoutsToPptxBuffer,
  computeSlideLayout,
  strFromU8,
  strToU8,
  unzipSync,
  zipSync
});
