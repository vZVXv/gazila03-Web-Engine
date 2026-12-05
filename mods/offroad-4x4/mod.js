// Мод внедорожной проходимости для «Газилы 03» (mods/offroad-4x4/mod.js)
// Отключает оригинальный штраф скорости (60%), сброс нитро и снятие бонуса ускорения при съезде с асфальта.
window.GazilaMods.register('offroad-4x4', {
  onInit() {
    if (window.n && typeof n.m_a__II_Z === 'function') {
      // n.m_a__II_Z используется движком (и модом pc-controls) исключительно для проверки асфальта под авто игрока
      n.m_a__II_Z = function() {
        return 1;
      };
      console.log('[Offroad 4x4] Штраф скорости вне дороги отключён');
    }
  },
  onPaint(gObj) {
    if (!gObj || !gObj.ctx || !window.k || (k.f_V_I !== 3 && k.f_V_I !== 13) || k.f_W_I === 0) return;
    const W = (window.GAZ03_VIEW && window.GAZ03_VIEW.w) || 360;
    const ctx = gObj.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(34, 197, 94, 0.85)';
    ctx.fillRect(W - 44, 24, 41, 12);
    ctx.fillStyle = '#052e16';
    ctx.font = 'bold 8px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('4x4 ON', W - 24, 30);
    ctx.restore();
  }
});
