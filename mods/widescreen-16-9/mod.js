// Мод нативного 16:9 (640×360) для «Газилы 03» (mods/widescreen-16-9/mod.js)
// Работает как с модом оптимизации, так и без него, а также с классическими меню и ZVX UI.
window.GazilaMods.register('widescreen-16-9', {
  W: 640,
  H: 360,
  CX: 320,
  OX: 140,       // (640 - 360) / 2
  MAX_CAM_X: 384, // 1024 - 640

  _patchMethod(owner, name, replacements) {
    const fn = owner && owner[name];
    if (typeof fn !== 'function') return false;
    let src = fn.toString().trim();
    if (src.startsWith('static ')) src = src.slice(7).trim();
    for (const [needle, repl] of replacements) {
      if (src.indexOf(needle) === -1) {
        console.warn('[Widescreen 03] Паттерн не найден в ' + name);
        return false;
      }
      src = src.split(needle).join(repl);
    }
    owner[name] = src.startsWith('function')
      ? new Function('return (' + src + ')')()
      : new Function('return ({ ' + src + ' }).' + name)();
    return true;
  },

  onInit() {
    const W = this.W, H = this.H, CX = this.CX, OX = this.OX, MAX_CAM_X = this.MAX_CAM_X;
    window.GAZ03_VIEW = { w: W, h: H, cx: CX, ox: OX, maxCamX: MAX_CAM_X, isWide: true };

    // 1. Resize main game canvas & Graphics to 640×360 (exact 16:9)
    const canvas = document.getElementById('game-canvas');
    if (canvas) {
      canvas.width = W;
      canvas.height = H;
    }
    if (window.J2ME && J2ME.Scheduler && J2ME.Scheduler.graphics) {
      const gr = J2ME.Scheduler.graphics;
      gr.w = W; gr.h = H;
      gr._cx = 0; gr._cy = 0; gr._cw = W; gr._ch = H;
      gr.ctx.imageSmoothingEnabled = false;
    }
    const resBadge = document.querySelector('.badge-res');
    if (resBadge) resBadge.textContent = `${W}×${H} · 16:9`;

    // 2. Update c viewport constants (f6a = 640, c = 320)
    if (window.c) {
      c.f_a_I = W;
      c.f_c_I = CX;
    }

    // 3. Camera bounds for 640×360 viewport (1024 - 640 = 384)
    if (window.n) {
      n.m_a__II_V = function(px, py) {
        let nx = (px | 0) - CX;
        let ny = (py | 0) - 180;
        if (nx < 0) nx = 0;
        if (ny < 0) ny = 0;
        if (nx > MAX_CAM_X) nx = MAX_CAM_X;
        if (ny > 1688) ny = 1688;
        n.f_a_I = nx;
        n.f_b_I = ny;
      };
      this._patchMethod(n, 'm_a__IIII_Z', [
        ['S.push(n.f_a_I); S.push(360);', 'S.push(n.f_a_I); S.push(' + W + ');']
      ]);
      // Vanilla n.a / n.b (only when optimization mod is OFF)
      if (!n.prototype.m_a__Ljavax_microedition_lcdui_Graphics__V.toString().includes('GAZ03_VIEW')) {
        this._patchMethod(n.prototype, 'm_a__Ljavax_microedition_lcdui_Graphics__V', [
          ['case 64: S.push(L[8]); S.push(360);', 'case 64: S.push(L[8]); S.push(' + W + ');'],
          ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);'],
          ['S.push(11);', 'S.push(20);']
        ]);
        this._patchMethod(n.prototype, 'm_b__Ljavax_microedition_lcdui_Graphics__V', [
          ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);']
        ]);
      }
      this._patchMethod(n, 'm_a__Ljavax_microedition_lcdui_Graphics_IIII_V', [
        ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);']
      ]);
    }

    // 4. Entity culling & rendering (supports both vanilla and optimization mod)
    if (window.b && !b.m_b___V.toString().includes('GAZ03_VIEW')) {
      this._patchMethod(b, 'm_b___V', [
        ['S.push(n.f_a_I); S.push(32); {const _b=S.pop(),_a=S.pop();S.push((_a+_b)|0);} S.push(360);',
         'S.push(n.f_a_I); S.push(32); {const _b=S.pop(),_a=S.pop();S.push((_a+_b)|0);} S.push(' + W + ');']
      ]);
      this._patchMethod(b, 'm_a__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);']
      ]);
    }
    if (window.g) {
      if (!b.m_b___V.toString().includes('GAZ03_VIEW')) {
        this._patchMethod(g.prototype, 'm_b__Ljavax_microedition_lcdui_Graphics__V', [
          ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);']
        ]);
        this._patchMethod(g.prototype, 'm_c__Ljavax_microedition_lcdui_Graphics__V', [
          ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);']
        ]);
      }
      // Blood splatters clip
      this._patchMethod(g, 'm_d__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);']
      ]);
    }
    if (window.m) {
      if (!m.prototype.m_b__Ljavax_microedition_lcdui_Graphics__V.toString().includes('GAZ03_VIEW')) {
        this._patchMethod(m.prototype, 'm_b__Ljavax_microedition_lcdui_Graphics__V', [
          ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);'],
          ['S.push(376);', 'S.push(' + (W + 16) + ');']
        ]);
      }
      // Dead pedestrians on road
      this._patchMethod(m.prototype, 'm_d__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);'],
        ['S.push(L[2]); S.push(376);', 'S.push(L[2]); S.push(' + (W + 16) + ');']
      ]);
    }
    if (window.l && !b.m_b___V.toString().includes('GAZ03_VIEW')) {
      this._patchMethod(l.prototype, 'm_b__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);']
      ]);
      this._patchMethod(l.prototype, 'm_d__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);']
      ]);
    }
    if (window.d && !d.prototype.m_a__Ljavax_microedition_lcdui_Graphics_III_V.toString().includes('_optCv')) {
      this._patchMethod(d.prototype, 'm_a__Ljavax_microedition_lcdui_Graphics_III_V', [
        ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);']
      ]);
    }

    // 5. Gameplay HUD, banners, call arrow & results screen
    if (window.c) {
      // Bottom-left HUD clip -> full 640x360
      this._patchMethod(c.prototype, 'm_b__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);']
      ]);
      // Top sliding banner -> full 640 width
      this._patchMethod(c, 'm_f__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(0); S.push(0); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + ');'],
        ['S.push(0); S.push(c.f_w_I); S.push(360);', 'S.push(0); S.push(c.f_w_I); S.push(' + W + ');']
      ]);
      // Target directional arrow -> clamps horizontally to 0 .. 640 - t (keeps vertical 0 .. 360 - u)
      this._patchMethod(c, 'm_a__Ljavax_microedition_lcdui_Graphics_Z_V', [
        ['S.push(360); S.push(c.f_t_I);', 'S.push(' + W + '); S.push(c.f_t_I);']
      ]);
      // Results screen clip -> full 640x360 (already centered around c.f_c_I = 320!)
      this._patchMethod(c, 'm_a__Ljavax_microedition_lcdui_Graphics_I_V', [
        ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);']
      ]);
      // Police fine popup -> centered in 640x360
      const origCE = c.m_e__Ljavax_microedition_lcdui_Graphics__V;
      c.m_e__Ljavax_microedition_lcdui_Graphics__V = function(gObj) {
        gObj.setClip(0, 0, W, H);
        gObj.ctx.save();
        gObj.ctx.translate(OX, 0);
        c.f_c_I = 180;
        origCE.call(c, gObj);
        c.f_c_I = CX;
        gObj.endFrame();
        gObj.ctx.restore();
        gObj.setClip(0, 0, W, H);
      };
    }

    // 6. Gameplay softkeys, tutorial banners, countdown & centered classic menus
    if (window.k) {
      this._patchMethod(k, 'm_B__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(360);', 'S.push(' + W + ');'],
        ['S.push(180);', 'S.push(' + CX + ');']
      ]);
      this._patchMethod(k.prototype, 'm_C__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);'],
        ['S.push(0); S.push(8); S.push(360);', 'S.push(0); S.push(8); S.push(' + W + ');'],
        ['S.push(360); S.push(1);', 'S.push(' + W + '); S.push(1);'],
        ['S.push(180);', 'S.push(' + CX + ');'],
        ['S.push(360); S.push(L[2]);', 'S.push(' + W + '); S.push(L[2]);']
      ]);
      this._patchMethod(k, 'm_a__Ljavax_microedition_lcdui_Graphics__V', [
        ['case 0: S.push(L[0]); S.push(0); S.push(0); S.push(360);', 'case 0: S.push(L[0]); S.push(0); S.push(0); S.push(' + W + ');'],
        ['case 97: S.push(360);', 'case 97: S.push(' + W + ');']
      ]);
      this._patchMethod(k.prototype, 'm_paint__Ljavax_microedition_lcdui_Graphics__V', [
        ['S.push(0); S.push(0); S.push(360); S.push(360);', 'S.push(0); S.push(0); S.push(' + W + '); S.push(360);']
      ]);

      const origKPaint = k.prototype.paint;
      k.prototype.paint = function(gObj) {
        const isPlay = (k.f_V_I === 3 || k.f_V_I === 13);
        if (isPlay) {
          gObj.w = W; gObj.h = H;
          c.f_a_I = W; c.f_c_I = CX;
          if (k.f_W_I === 0) {
            gObj.setClip(0, 0, W, H);
            gObj.ctx.fillStyle = '#330000';
            gObj.ctx.fillRect(0, 0, W, H);
            gObj.ctx.save();
            gObj.ctx.translate(OX, 0);
            origKPaint.call(this, gObj);
            gObj.endFrame();
            gObj.ctx.restore();
            return;
          }
          origKPaint.call(this, gObj);
        } else {
          // Classic menus: clean dark crimson backdrop + centered 360×360 UI
          gObj.w = W; gObj.h = H;
          gObj.setClip(0, 0, W, H);
          gObj.ctx.fillStyle = '#330000';
          gObj.ctx.fillRect(0, 0, W, H);
          gObj.w = 360;
          gObj.ctx.save();
          gObj.ctx.translate(OX, 0);
          origKPaint.call(this, gObj);
          gObj.endFrame();
          gObj.ctx.restore();
          gObj.w = W;
        }
      };
    }

    console.log('[Widescreen 03] Активен нативный 16:9 (640×360)');
  },

  onTick() {
    if (window.c && c.f_a_I !== this.W) {
      c.f_a_I = this.W;
      c.f_c_I = this.CX;
    }
  }
});
