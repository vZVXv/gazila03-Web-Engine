// Мод стартового капитала и подмены строки загрузки для «Газилы 03» (mods/rich-start/mod.js)
window.GazilaMods.register('rich-start', {
  _granted: false,
  _grant() {
    if (!window.k || !k.f_g_AI) return;
    if (k.f_g_AI[0] < 50000) {
      const diff = (50000 - k.f_g_AI[0]) | 0;
      k.m_c__I_V(diff);
      k.m_h___V();
    }
    this._granted = true;
  },
  onInit() {
    this._granted = false;
    const self = this;
    // Перехватываем k.g() (loadParams), чтобы при старте уровня баланс не откатился к 0
    if (window.k && typeof k.m_g___V === 'function' && !k._richStartWrapped) {
      k._richStartWrapped = true;
      const origLoad = k.m_g___V;
      k.m_g___V = function() {
        origLoad.call(k);
        if (!self._granted) self._grant();
      };
    }
    if (window.k && k.f_g_AI && k.f_g_AI[0] < 50000) {
      this._grant();
    }
  },
  onTick() {
    if (!this._granted && window.k && k.f_V_I >= 2 && k.f_g_AI) {
      this._grant();
    }
  }
});
