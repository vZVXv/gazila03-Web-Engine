// Геймплейный мод «Турбо-Газель» для «Газилы 03» (mods/turbo-gazel/mod.js)
window.GazilaMods.register('turbo-gazel', {
  onInit() {
    // Увеличиваем таймеры прохождения всех районов на 50%
    if (window.c && c.f_a_AAJ) {
      for (let dIdx = 0; dIdx < c.f_a_AAJ.length; dIdx++) {
        for (let lIdx = 0; lIdx < c.f_a_AAJ[dIdx].length; lIdx++) {
          c.f_a_AAJ[dIdx][lIdx] = (c.f_a_AAJ[dIdx][lIdx] * 3n) / 2n;
        }
      }
    }
    console.log('[Turbo-Gazel 03] Активен (+50% времени и усиленная динамика скорой)');
  },
  onTick() {
    const car = window.c && c.f_a_Lg_;
    if (car && !car._turboPatched) {
      car._turboPatched = true;
      car.f_G_I = Math.round(car.f_G_I * 1.25); // базовая скорость +25%
      car.f_H_I = Math.round(car.f_H_I * 1.35); // нитро-скорость +35%
      car.f_J_I = car.f_G_I;
      car.f_K_I = car.f_G_I;
      car.f_M_I = Math.round(car.f_M_I * 1.45); // ускорение +45%
      car.f_L_I = Math.round(car.f_L_I * 1.20); // управляемость +20%
    }
  },
  onPaint(gObj) {
    if (!gObj || !gObj.ctx || !window.k || (k.f_V_I !== 3 && k.f_V_I !== 13) || k.f_W_I === 0) return;
    const W = (window.GAZ03_VIEW && window.GAZ03_VIEW.w) || 360;
    const ctx = gObj.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(245, 158, 11, 0.88)';
    ctx.fillRect(W - 58, 10, 55, 12);
    ctx.fillStyle = '#090d14';
    ctx.font = 'bold 8.5px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TURBO ON', W - 31, 16);
    ctx.restore();
  }
});
