// Мод оптимизации рендера, физики и высоких FPS для «Газилы 03» (mods/optimization/mod.js)
window.GazilaMods.register('optimization', {
  _bakedMap: null,
  _bakedKey: '',
  _rotGlobalCache: null,

  _patchMethod(owner, name, replacements) {
    const fn = owner && owner[name];
    if (typeof fn !== 'function') return false;
    let src = fn.toString().trim();
    if (src.startsWith('static ')) src = src.slice(7).trim();
    for (const [needle, repl] of replacements) {
      if (src.indexOf(needle) === -1) {
        console.warn('[Optimization 03] Паттерн не найден в ' + name);
        return false;
      }
      src = src.replace(needle, repl);
    }
    owner[name] = src.startsWith('function')
      ? new Function('return (' + src + ')')()
      : new Function('return ({ ' + src + ' }).' + name)();
    return true;
  },

  onInit() {
    const self = this;
    if (!self._rotGlobalCache) self._rotGlobalCache = new WeakMap();
    let applied = 0;

    // ------------------------------------------------------------------
    // 1. ZERO-GC NATIVE FIXED-POINT MATH (class h in Gazila 03)
    // ------------------------------------------------------------------
    if (window.h) {
      const INV65536 = 1 / 65536;
      const fmul = (a, b) => {
        const p = a * b;
        if (p < 4.5e15 && p > -4.5e15) return Math.floor(p * INV65536) | 0;
        return Number((BigInt(a | 0) * BigInt(b | 0)) >> 16n) | 0;
      };
      const fdiv = (a, b) => {
        if (b === 0) return 0;
        if (a < 134217728 && a > -134217728) return Math.floor((a * 65536) / b) | 0;
        return Number(((BigInt(a | 0) << 32n) / BigInt(b | 0)) >> 16n) | 0;
      };

      h.m_a__II_I = fmul;
      h.m_b__II_I = fdiv;

      h.m_a__I_I = function(val) {
        let r = (val + 65536) >> 1;
        for (let idx = 0; idx < 8; idx++) r = (r + fdiv(val, r)) >> 1;
        return r | 0;
      };

      h.m_b__I_I = function(ang) {
        if (ang === 0 || ang === 205887) return 0;
        let sign = 1;
        if (ang > 102943 && ang <= 205887) { ang = 205887 - ang; }
        else if (ang > 205887 && ang <= 308830) { ang -= 205887; sign = -1; }
        else if (ang > 308830) { ang = 411774 - ang; sign = -1; }
        const a2 = fmul(ang, ang);
        return Math.imul(sign, fmul(fmul(fmul(498, a2) - 10882, a2) + 65536, ang));
      };

      h.m_c__I_I = function(ang) {
        if (ang === 102943) return 0;
        let sign = 1;
        if (ang > 102943 && ang <= 205887) { ang = 205887 - ang; sign = -1; }
        else if (ang > 205887 && ang <= 308830) { ang -= 205887; sign = -1; }
        else if (ang > 308830) { ang = 411774 - ang; }
        const a2 = fmul(ang, ang);
        return Math.imul(fmul(fmul(2328, a2) - 32551, a2) + 65536, sign);
      };

      h.m_d__I_I = function(x) {
        const x2 = fmul(x, x);
        return fmul(fmul(fmul(fmul(fmul(1365, x2) - 5579, x2) + 11805, x2) - 21646, x2) + 65527, x);
      };

      h.m_a__AAIII_Z = function(poly, px, py) {
        for (let idx = 0; idx < 4; idx++) {
          const p0 = poly[idx], p1 = poly[(idx + 1) & 3];
          if ((fmul(p0[0] - px, p1[1] - py) - fmul(p0[1] - py, p1[0] - px)) < 0) return 0;
        }
        return 1;
      };

      h.m_a__IIIIIIII_Z = function(x1, y1, x2, y2, x3, y3, x4, y4) {
        const dVal = fmul(y4 - y3, x2 - x1) - fmul(x4 - x3, y2 - y1);
        if (dVal === 0) return 0;
        const a2 = fmul(x4 - x3, y1 - y3) - fmul(y4 - y3, x1 - x3);
        const absD = dVal < 0 ? -dVal : dVal;
        if ((a2 < 0 ? -a2 : a2) > absD) return 0;
        if ((a2 > 0 && dVal < 0) || (a2 < 0 && dVal > 0)) return 0;
        const a3 = fmul(x2 - x1, y1 - y3) - fmul(y2 - y1, x1 - x3);
        if ((a3 < 0 ? -a3 : a3) > absD) return 0;
        if ((a3 > 0 && dVal < 0) || (a3 < 0 && dVal > 0)) return 0;
        const t = fdiv(a2, dVal);
        h.f_b_I = (x1 + fmul(t, x2 - x1)) | 0;
        h.f_c_I = (y1 + fmul(t, y2 - y1)) | 0;
        return 1;
      };
      applied++;
    }

    // ------------------------------------------------------------------
    // 2. PERSISTENT GLOBAL ROTATION CACHE (JImage.prototype.getRotated)
    // ------------------------------------------------------------------
    if (window.J2ME && J2ME.Image && J2ME.Image.prototype) {
      const origGetRot = J2ME.Image.prototype.getRotated;
      J2ME.Image.prototype.getRotated = function(manip) {
        if (this.source && typeof this.source === 'object') {
          let mMap = self._rotGlobalCache.get(this.source);
          if (!mMap) { mMap = new Map(); self._rotGlobalCache.set(this.source, mMap); }
          const hit = mMap.get(manip);
          if (hit) return hit;
          const built = origGetRot.call(this, manip);
          mMap.set(manip, built);
          return built;
        }
        return origGetRot.call(this, manip);
      };
      applied++;
    }

    // ------------------------------------------------------------------
    // 3. BAKED FULL-LEVEL TILEMAP CANVAS + FAST TREES (class n)
    //    16-column tile sheet n.f_a_ALjavax_microedition_lcdui_Image_[1]
    // ------------------------------------------------------------------
    if (window.n) {
      const origNA = n.m_a___V;
      n.m_a___V = function() {
        self._bakedMap = null;
        self._bakedKey = '';
        origNA.call(n);
      };

      const bakeLevelMap = () => {
        const map = n.f_f_AB;
        const sheet = n.f_a_ALjavax_microedition_lcdui_Image_[1];
        if (!map || !sheet || !sheet.source) return null;
        const cv = document.createElement('canvas');
        cv.width = 1024;
        cv.height = 2048;
        const ctx = cv.getContext('2d', { alpha: false });
        ctx.imageSmoothingEnabled = false;
        const src = sheet.source;
        for (let ty = 0; ty < 64; ty++) {
          const rowOff = ty << 5;
          const dy = ty << 5;
          for (let tx = 0; tx < 32; tx++) {
            const tile = (map[rowOff + tx] & 255) - 1;
            if (tile < 0) continue;
            ctx.drawImage(src, (tile & 15) << 5, (tile >> 4) << 5, 32, 32, tx << 5, dy, 32, 32);
          }
        }
        return cv;
      };

      n.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        const VW = (window.GAZ03_VIEW && window.GAZ03_VIEW.w) || 360;
        const VH = (window.GAZ03_VIEW && window.GAZ03_VIEW.h) || 360;
        const key = (c.f_z_I | 0) + ':' + (this.f_i_I | 0) + ':' + (n.f_f_AB ? n.f_f_AB[0] : 0);
        if (!self._bakedMap || self._bakedKey !== key) {
          self._bakedMap = bakeLevelMap();
          self._bakedKey = key;
        }
        const cx = n.f_a_I | 0, cy = n.f_b_I | 0;
        gObj.setClip(0, 0, VW, VH);
        const ctx = gObj.ctx;
        ctx.imageSmoothingEnabled = false;
        if (self._bakedMap) {
          ctx.drawImage(self._bakedMap, cx, cy, VW, VH, 0, 0, VW, VH);
        }
        // Fast bonus icons without per-icon setClip/clipRect
        const types = n.f_i_AI;
        const iconImg = n.f_a_Ljavax_microedition_lcdui_Image_;
        if (types && iconImg && iconImg.source) {
          const bx = n.f_g_AI, by = n.f_h_AI;
          const dw = n.f_e_I, dh = n.f_f_I, ox = n.f_g_I, oy = n.f_h_I;
          const minX = cx >> 5, minY = cy >> 5;
          const maxX = minX + (VW >> 5) + 2, maxY = minY + (VH >> 5) + 2;
          const src = iconImg.source;
          for (let idx = 0; idx < types.length; idx++) {
            const tp = types[idx];
            if (tp !== 0 && bx[idx] >= minX && bx[idx] <= maxX && by[idx] >= minY && by[idx] <= maxY) {
              ctx.drawImage(src, (tp - 1) * dw, 0, dw, dh, ((bx[idx] << 5) - cx) + ox, ((by[idx] << 5) - cy) + oy, dw, dh);
            }
          }
        }
      };

      // Culled fast tree tops
      n.prototype.m_b__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        const treeImg = n.f_b_ALjavax_microedition_lcdui_Image_[this.f_i_I];
        if (!treeImg || !treeImg.source) return;
        const VW = (window.GAZ03_VIEW && window.GAZ03_VIEW.w) || 360;
        const VH = (window.GAZ03_VIEW && window.GAZ03_VIEW.h) || 360;
        const cx = n.f_a_I | 0, cy = n.f_b_I | 0;
        const cnt = n.f_c_I;
        const tx = n.f_a_AI, ty = n.f_b_AI;
        const hw = treeImg.width >> 1, hh = treeImg.height >> 1;
        const src = treeImg.source;
        const ctx = gObj.ctx;
        gObj.setClip(0, 0, VW, VH);
        ctx.imageSmoothingEnabled = false;
        for (let idx = 0; idx < cnt; idx++) {
          const dx = (tx[idx] - cx) - hw;
          const dy = (ty[idx] - cy) - hh;
          if (dx + treeImg.width >= 0 && dx <= VW && dy + treeImg.height >= 0 && dy <= VH) {
            ctx.drawImage(src, dx, dy);
          }
        }
      };
      applied++;
    }

    // ------------------------------------------------------------------
    // 4. PER-STRING CANVAS CACHE FOR BITMAP FONT (class d in Gazila 03)
    // ------------------------------------------------------------------
    if (window.d) {
      const origReset = d.prototype.m_a___V;
      d.prototype.m_a___V = function() {
        this._optCv = null;
        origReset.call(this);
      };

      d.prototype.m_a__Ljavax_microedition_lcdui_Graphics_III_V = function(gObj, x, y, anchor) {
        if (this.f_a_Ljava_lang_String_ == null || !this.f_d_AI) return;
        const fontIdx = this.f_a_I;
        const fh = d.f_c_AI[fontIdx];
        const fw = this.f_b_I;
        if (fw <= 0 || fh <= 0) return;

        let dx = x | 0, dy = y | 0;
        if (anchor & 32) dy -= fh;
        if (anchor & 1) dx -= (fw >> 1);
        else if (anchor & 8) dx -= fw;

        if (!this._optCv) {
          const sheets = d.f_a_AALjavax_microedition_lcdui_Image_[fontIdx];
          const widths = d.f_a_AAAS[fontIdx];
          const spW = d.f_b_AI[fontIdx];
          const gap = d.f_a_AI[fontIdx];
          const glyphs = this.f_d_AI;
          let allReady = true;
          const cv = document.createElement('canvas');
          cv.width = fw;
          cv.height = fh;
          const c2 = cv.getContext('2d');
          c2.imageSmoothingEnabled = false;
          let px = 0;
          for (let idx = 0; idx < glyphs.length; idx++) {
            const gCode = glyphs[idx];
            if ((gCode & -65536) < 0) {
              px += spW;
            } else {
              const shIdx = (gCode & 268369920) >> 24;
              const chIdx = gCode & 65535;
              const img = sheets[shIdx];
              const sx = widths[shIdx][chIdx];
              const sw = widths[shIdx][chIdx + 1] - sx;
              if (img && img.source && sw > 0) {
                c2.drawImage(img.source, sx, 0, sw, fh, px, 0, sw, fh);
              } else if (!img || !img.source) {
                allReady = false;
              }
              px += sw + gap;
            }
          }
          if (allReady) this._optCv = cv;
          const wasClip = gObj._clipped;
          const cx = gObj._cx, cy = gObj._cy, cw = gObj._cw, ch = gObj._ch;
          if (wasClip) gObj.setClip(0, 0, gObj.w, gObj.h);
          gObj.ctx.imageSmoothingEnabled = false;
          gObj.ctx.drawImage(cv, dx, dy);
          if (wasClip) gObj.setClip(cx, cy, cw, ch);
          return;
        }
        const wasClip = gObj._clipped;
        const cx = gObj._cx, cy = gObj._cy, cw = gObj._cw, ch = gObj._ch;
        if (wasClip) gObj.setClip(0, 0, gObj.w, gObj.h);
        gObj.ctx.imageSmoothingEnabled = false;
        gObj.ctx.drawImage(this._optCv, dx, dy);
        if (wasClip) gObj.setClip(cx, cy, cw, ch);
      };
      applied++;
    }

    // ------------------------------------------------------------------
    // 5. FAST NATIVE ENTITY CULLING & ZERO-CLIP SPRITE BLITS (b, g, m, l)
    // ------------------------------------------------------------------
    if (window.b && window.g && window.m && window.l) {
      b.m_b___V = function() {
        const VW = (window.GAZ03_VIEW && window.GAZ03_VIEW.w) || 360;
        const VH = (window.GAZ03_VIEW && window.GAZ03_VIEW.h) || 360;
        const arr = b.f_a_ALb_;
        const cntAll = b.f_a_I;
        for (let idx = 1; idx < cntAll; idx++) {
          const cur = arr[idx];
          const curY = cur.f_c_I;
          let jIdx = idx - 1;
          while (jIdx >= 0 && arr[jIdx].f_c_I > curY) {
            arr[jIdx + 1] = arr[jIdx];
            jIdx--;
          }
          arr[jIdx + 1] = cur;
        }
        const minX = n.f_a_I - 32, maxX = n.f_a_I + VW + 32;
        const minY = n.f_b_I - 32, maxY = n.f_b_I + VH + 32;
        const vis = b.f_b_ALb_;
        let cnt = 0;
        for (let idx = 0; idx < cntAll; idx++) {
          const item = arr[idx];
          const py = item.f_c_I >> 16;
          if (py >= minY) {
            if (py > maxY) break;
            const px = item.f_b_I >> 16;
            if (px >= minX && px <= maxX) vis[cnt++] = item;
          }
        }
        b.f_d_I = cnt;
      };

      b.m_a__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        const VW = (window.GAZ03_VIEW && window.GAZ03_VIEW.w) || 360;
        const VH = (window.GAZ03_VIEW && window.GAZ03_VIEW.h) || 360;
        const vis = b.f_b_ALb_;
        const cnt = b.f_d_I;

        gObj.setClip(0, 0, VW, VH);
        for (let idx = 0; idx < cnt; idx++) {
          if (gObj._cx !== 0 || gObj._cy !== 0 || gObj._cw !== VW || gObj._ch !== VH) {
            gObj.setClip(0, 0, VW, VH);
          }
          vis[idx].m_c__Ljavax_microedition_lcdui_Graphics__V(gObj);
        }

        gObj.setClip(0, 0, VW, VH);
        for (let idx = 0; idx < cnt; idx++) {
          if (gObj._cx !== 0 || gObj._cy !== 0 || gObj._cw !== VW || gObj._ch !== VH) {
            gObj.setClip(0, 0, VW, VH);
          }
          vis[idx].m_b__Ljavax_microedition_lcdui_Graphics__V(gObj);
        }
        gObj.setClip(0, 0, VW, VH);
      };

      const drawCarFrameFast = (gObj, img, frameRect, rotAngle, cx, cy) => {
        if (!img || !img.source) return;
        const ox = frameRect[0], fw = frameRect[2], fh = frameRect[3];
        const swap = (rotAngle === 90 || rotAngle === 270);
        const dw = swap ? fh : fw;
        const dh = swap ? fw : fh;
        const dx = cx - (dw >> 1);
        const dy = cy - (dh >> 1);
        const ctx = gObj.ctx;
        ctx.imageSmoothingEnabled = false;
        if (rotAngle === -999) {
          ctx.drawImage(img.source, ox, 0, fw, fh, dx, dy, fw, fh);
        } else {
          const rot = img.getRotated(rotAngle);
          let sx = 0, sy = 0;
          if (rotAngle === 180) { sx = img.width - ox - fw; sy = 0; }
          else if (rotAngle === 270) { sx = 0; sy = ox; }
          else if (rotAngle === 90) { sx = 0; sy = img.width - ox - fw; }
          ctx.drawImage(rot.canvas, sx, sy, dw, dh, dx, dy, dw, dh);
        }
      };

      // Brake lights (zero setClip!)
      g.prototype.m_e__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        const img = g.f_d_Ljavax_microedition_lcdui_Image_;
        if (!img || !img.source) return;
        const w = img.width;
        if (w <= 0 || w * 2 > img.height) return;
        const ang = this.f_d_I === 0
          ? Math.imul(J2ME.idiv((this.f_an_I + 6433) | 0, 11438), 11438)
          : Math.imul(J2ME.idiv((this.f_an_I + 12867) | 0, 25735), 25735);
        const s = h.m_b__I_I(ang), co = h.m_c__I_I(ang);
        const iA = h.m_a__II_I((-this.f_ag_I + 65536) | 0, co);
        const iA2 = h.m_a__II_I((this.f_af_I - 65536) | 0, s);
        const iA3 = h.m_a__II_I((-this.f_ag_I + 65536) | 0, s);
        const i3 = -h.m_a__II_I((this.f_af_I - 65536) | 0, co);
        const hw = w >> 1;
        const x1 = (((this.f_b_I + iA + iA2) >> 16) - n.f_a_I) - hw;
        const y1 = (((this.f_c_I + iA3 + i3) >> 16) - n.f_b_I) - hw;
        const x2 = (((this.f_b_I + iA - iA2) >> 16) - n.f_a_I) - hw;
        const y2 = (((this.f_c_I + iA3 - i3) >> 16) - n.f_b_I) - hw;
        const ctx = gObj.ctx;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img.source, 0, w, w, w, x1, y1, w, w);
        ctx.drawImage(img.source, 0, w, w, w, x2, y2, w, w);
      };

      // Flashing sirens (zero setClip + safe OOB guard when aF == 0!)
      g.prototype.m_f__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        const blueImg = g.f_c_Ljavax_microedition_lcdui_Image_;
        const redImg = g.f_d_Ljavax_microedition_lcdui_Image_;
        if (!blueImg || !blueImg.source || !redImg || !redImg.source) return;
        const ang = this.f_d_I === 0
          ? Math.imul(J2ME.idiv((this.f_an_I + 6433) | 0, 11438), 11438)
          : Math.imul(J2ME.idiv((this.f_an_I + 12867) | 0, 25735), 25735);
        const s = h.m_b__I_I(ang), co = h.m_c__I_I(ang);
        let iA = h.m_a__II_I(this.f_ag_I, co);
        let iA2 = h.m_a__II_I(this.f_af_I, s);
        let iA3 = h.m_a__II_I(this.f_ag_I, s);
        let i7 = -h.m_a__II_I(this.f_af_I, co);
        if (this.f_d_I === 0) {
          iA = J2ME.idiv(iA, 3); iA3 = J2ME.idiv(iA3, 3);
          iA2 = J2ME.idiv(iA2, 2); i7 = J2ME.idiv(i7, 2);
        } else {
          iA = J2ME.idiv(iA, -10); iA3 = J2ME.idiv(iA3, -10);
          iA2 = J2ME.idiv(iA2, 2); i7 = J2ME.idiv(i7, 2);
        }
        const hw = redImg.width >> 1;
        const w = blueImg.width;
        const x1 = (((this.f_b_I + iA + iA2) >> 16) - n.f_a_I) - hw;
        const y1 = (((this.f_c_I + iA3 + i7) >> 16) - n.f_b_I) - hw;
        const ctx = gObj.ctx;
        ctx.imageSmoothingEnabled = false;
        const sy1 = w * g.f_aF_I;
        if (sy1 >= 0 && sy1 + w <= blueImg.height) {
          ctx.drawImage(blueImg.source, 0, sy1, w, w, x1, y1, w, w);
        }
        if (this.f_d_I === 0 || this.f_d_I === 8) {
          const x2 = (((this.f_b_I + iA - iA2) >> 16) - n.f_a_I) - hw;
          const y2 = (((this.f_c_I + iA3 - i7) >> 16) - n.f_b_I) - hw;
          const img2 = this.f_d_I === 8 ? redImg : blueImg;
          const sy2 = w * (4 - g.f_aF_I);
          if (sy2 >= 0 && sy2 + w <= img2.height) {
            ctx.drawImage(img2.source, 0, sy2, w, w, x2, y2, w, w);
          }
        }
      };

      // Car body
      g.prototype.m_b__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        this.f_W_I = -1;
        const type = this.f_d_I;
        drawCarFrameFast(
          gObj,
          g.f_a_ALjavax_microedition_lcdui_Image_[type],
          g.f_a_AAAI[type][this.f_aa_I],
          this.f_ab_I,
          (this.f_b_I >> 16) - n.f_a_I,
          (this.f_c_I >> 16) - n.f_b_I
        );
        if (this.f_h_Z) this.m_f__Ljavax_microedition_lcdui_Graphics__V(gObj);
        if (this.f_a_Z) this.m_e__Ljavax_microedition_lcdui_Graphics__V(gObj);
      };

      // Car shadow (types: 0->0, 9->2, 10/11->3, else->1; offset +4,+4)
      g.prototype.m_c__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        const type = this.f_d_I;
        const shIdx = type === 0 ? 0 : (type === 9 ? 2 : ((type === 10 || type === 11) ? 3 : 1));
        drawCarFrameFast(
          gObj,
          g.f_b_ALjavax_microedition_lcdui_Image_[shIdx],
          g.f_b_AAAI[shIdx][this.f_aa_I],
          this.f_ab_I,
          ((this.f_b_I >> 16) - n.f_a_I) + 4,
          ((this.f_c_I >> 16) - n.f_b_I) + 4
        );
      };

      // Pedestrians (with safe width clamp — zero OOB even if bugfixes is off)
      m.prototype.m_b__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        const VW = (window.GAZ03_VIEW && window.GAZ03_VIEW.w) || 360;
        const dx = ((this.f_b_I - (this.f_d_I >> 1)) >> 16) - n.f_a_I;
        if (dx < -16 || dx > VW + 16) return;
        const img = this.f_b_Ljavax_microedition_lcdui_Image_;
        if (!img || !img.source) return;
        const fw = this.f_d_I >> 16;
        const fh = img.height;
        const dy = ((this.f_c_I >> 16) - n.f_b_I) - fh + 4;
        const sx = Math.max(0, m.f_a_AAI[this.f_o_I][this.f_l_I]);
        const sw = Math.min(fw, img.width - sx);
        if (sw <= 0) return;
        gObj.ctx.imageSmoothingEnabled = false;
        gObj.ctx.drawImage(img.source, sx, 0, sw, fh, dx, dy, sw, fh);
      };

      // Traffic lights & 2 road props (class l — zero setClip!)
      l.prototype.m_b__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        if (this.f_a_Z) return;
        const ctx = gObj.ctx;
        ctx.imageSmoothingEnabled = false;
        if (this.f_d_I === 0) {
          const img = l.f_a_ALjavax_microedition_lcdui_Image_[0];
          if (!img || !img.source) return;
          const w = img.width, hImg = img.height;
          const dx = ((this.f_b_I >> 16) - n.f_a_I) - 7;
          const dy = (((this.f_c_I >> 16) - n.f_b_I) + 13) - 15;
          ctx.drawImage(img.source, 0, Math.max(0, hImg - 15), w, 15, dx, dy, w, 15);
          const phase = l.f_a_AI[l.f_e_I] | 0;
          const sy = phase * 16;
          if (sy + 16 <= hImg) ctx.drawImage(img.source, 0, sy, w, 16, dx, dy - 16, w, 16);
          return;
        }
        if (!this.f_b_Z) return;
        if (this.f_d_I === 1) {
          const img = l.f_a_ALjavax_microedition_lcdui_Image_[1];
          if (!img || !img.source) return;
          const dx = ((this.f_b_I >> 16) - n.f_a_I) - 6;
          const dy = ((this.f_c_I >> 16) - n.f_b_I) + 10 - img.height;
          ctx.drawImage(img.source, dx, dy);
        } else if (this.f_d_I === 2) {
          const img = l.f_a_ALjavax_microedition_lcdui_Image_[2];
          if (!img || !img.source) return;
          const dx = ((this.f_b_I >> 16) - n.f_a_I) - (img.width >> 1);
          const dy = ((this.f_c_I >> 16) - n.f_b_I) + (img.height >> 1) - img.height;
          ctx.drawImage(img.source, dx, dy);
        }
      };

      // Broken traffic lights & road props (l.d)
      l.prototype.m_d__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        if (!this.f_a_Z) return;
        const ctx = gObj.ctx;
        ctx.imageSmoothingEnabled = false;
        if (this.f_d_I === 0) {
          const img = l.f_b_ALjavax_microedition_lcdui_Image_[0];
          if (!img || !img.source) return;
          const cx = ((this.f_b_I >> 16) - n.f_a_I) - 12;
          const cy = (((this.f_c_I >> 16) - n.f_b_I) + 12) - img.height;
          ctx.drawImage(img.source, cx - (img.width >> 1), cy - (img.height >> 1));
        } else if (this.f_b_Z) {
          if (this.f_d_I === 1) {
            const img = l.f_b_ALjavax_microedition_lcdui_Image_[1];
            if (!img || !img.source) return;
            const cx = ((this.f_b_I >> 16) - n.f_a_I) - 6;
            const cy = ((this.f_c_I >> 16) - n.f_b_I) + 10 - img.height;
            ctx.drawImage(img.source, cx - (img.width >> 1), cy - (img.height >> 1));
          } else if (this.f_d_I === 2) {
            const img = l.f_b_ALjavax_microedition_lcdui_Image_[2];
            if (!img || !img.source) return;
            const cx = ((this.f_b_I >> 16) - n.f_a_I) - (img.width >> 1);
            const cy = ((this.f_c_I >> 16) - n.f_b_I) + (img.height >> 1) - img.height;
            ctx.drawImage(img.source, cx - (img.width >> 1), cy - (img.height >> 1));
          }
        }
      };

      applied++;
    }

    // ------------------------------------------------------------------
    // 6. FPS-INDEPENDENT CAMERA SPRING (c.prototype.m_a__IIII_V)
    //    (dt * dt) >> 1 -> dt * 28 — одинаковая плавность на 18/30/60/120 FPS
    // ------------------------------------------------------------------
    if (this._patchMethod(c.prototype, 'm_a__IIII_V', [
      [
        'case 1650: S.push(L[7]); S.push(L[7]); {const _b=S.pop(),_a=S.pop();S.push(Math.imul(_a,_b));} S.push(1); {const _b=S.pop(),_a=S.pop();S.push(_a>>_b);} L[12]=S.pop();',
        'case 1650: L[12]=Math.imul(L[7],28);'
      ]
    ])) applied++;

    console.log('[Optimization 03] Успешно применено оптимизаций: ' + applied + '/6');
  }
});
