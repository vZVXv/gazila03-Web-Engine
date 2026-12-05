// Мод нормального ПК-управления машиной для «Газилы 03» (mods/pc-controls/mod.js)
// 1. Устраняет двойную инверсию угловой скорости в g.d() — при сдаче назад поворот влево поворачивает машину влево!
// 2. Разделяет руль (A/D) и газ/тормоз (W/S) — можно одновременно рулить, тормозить, газовать и сдавать назад.
// 3. Убирает телефонный «неуправляемый круиз»: отпустил W — плавный накат, держишь S — тормоз до 0, затем задний ход.
// 4. Делает перекладку и возврат руля отзывчивыми на ПК (только для машины игрока, не трогает ИИ).
window.GazilaMods.register('pc-controls', {
  _patchMethod(owner, name, replacements) {
    const fn = owner && owner[name];
    if (typeof fn !== 'function') return false;
    let src = fn.toString().trim();
    if (src.startsWith('static ')) src = src.slice(7).trim();
    for (const [needle, repl] of replacements) {
      if (src.indexOf(needle) === -1) {
        console.warn('[PC Controls 03] Паттерн не найден в ' + name);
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
    let applied = 0;

    // ------------------------------------------------------------------
    // 1. FIX REVERSE STEERING DOUBLE-NEGATION IN g.d()
    //    В оригинале g.b() инвертировал ax при f_c_Z == 1, а g.d()
    //    инвертировал ax обратно перед записью в ap — из-за этого
    //    при сдаче назад и повороте влево корма ехала вправо!
    // ------------------------------------------------------------------
    if (this._patchMethod(g.prototype, 'm_d___V', [
      [
        'case 7: S.push(L[0]); S.push(L[0]); S.push(S.pop().f_ax_I); S.push((-S.pop())|0); {const _v=S.pop(),_o=S.pop();_o.f_ax_I=_v;} S.push(L[0]); S.push(S.pop().f_au_I); if((S.pop()|0)>=0){pc=32;continue;} pc=23;break;',
        'case 7: S.push(L[0]); S.push(S.pop().f_au_I); if((S.pop()|0)>=0){pc=32;continue;} pc=23;break;'
      ]
    ])) applied++;

    // ------------------------------------------------------------------
    // 2. RESPONSIVE PC STEERING WHEEL (g.c(int)) — PLAYER ONLY
    // ------------------------------------------------------------------
    if (window.g && typeof g.prototype.m_c__I_I === 'function') {
      const origSteer = g.prototype.m_c__I_I;
      g.prototype.m_c__I_I = function(dt) {
        if (this.f_o_I !== 0) return origSteer.call(this, dt);

        const q = this.f_Q_I;
        const maxO = this.f_P_I;
        let o = this.f_O_I;

        if (this.f_R_I === 1) {
          // Turning left (faster counter-steer if currently turned right)
          const step = Math.round(q * (o > 0 ? 3.2 : 1.6) * dt);
          o -= step;
          if (o < -maxO) o = -maxO;
        } else if (this.f_R_I === 2) {
          // Turning right (faster counter-steer if currently turned left)
          const step = Math.round(q * (o < 0 ? 3.2 : 1.6) * dt);
          o += step;
          if (o > maxO) o = maxO;
        } else if (o !== 0) {
          // Crisp auto-centering on key release
          const step = Math.round(q * 5.0 * dt);
          if (o < 0) { o += step; if (o > 0) o = 0; }
          else { o -= step; if (o < 0) o = 0; }
        }

        this.f_O_I = o | 0;
        if (this.f_O_I === 0) return 0;
        return J2ME.idiv(h.m_a__II_I(this.f_am_I, h.m_b__I_I(this.f_O_I)), 16);
      };
      applied++;
    }

    // ------------------------------------------------------------------
    // 3. SMOOTH COASTING WITHOUT BRAKE LIGHTS OR ZEROING f_G_I (g.b(int))
    // ------------------------------------------------------------------
    if (window.g && typeof g.prototype.m_b__I_V === 'function') {
      const origGB = g.prototype.m_b__I_V;
      g.prototype.m_b__I_V = function(dt) {
        if (this.f_o_I === 0 && this._pcCoast && !this.f_e_Z) {
          const savedN = this.f_N_I;
          this.f_a_Z = 1;
          this.f_N_I = Math.max(4, (savedN * 45 / 100) | 0);
          origGB.call(this, dt);
          this.f_a_Z = 0;
          this.f_N_I = savedN;
          return;
        }
        origGB.call(this, dt);
      };
      applied++;
    }

    // ------------------------------------------------------------------
    // 4. INDEPENDENT SIMULTANEOUS PC INPUTS (c.a(dt, R, P, Q))
    //    Не конфликтует с bugfixes и optimization при любом порядке модов!
    // ------------------------------------------------------------------
    if (window.c && typeof c.prototype.m_a__IIII_V === 'function') {
      const origCA = c.prototype.m_a__IIII_V;
      c.prototype.m_a__IIII_V = function(dt, held, pressed, released) {
        const car = c.f_a_Lg_;
        const stepDt = dt > 93 ? 93 : (dt > 0 ? dt : 0);

        if (car && k.f_K_I === 0) {
          if (c.f_a_Z) {
            // Stopped by traffic police — freeze controls cleanly
            car.f_R_I = 0;
            car._pcCoast = false;
            car._pcRevDelay = 0;
          } else {
            const left = (held & 2052) !== 0;
            const right = (held & 8200) !== 0;
            const up = (held & 513) !== 0;
            const down = (held & 32770) !== 0;

            // (A) Independent steering — works simultaneously with gas/brake/reverse!
            if (left && !right) car.f_R_I = 1;
            else if (right && !left) car.f_R_I = 2;
            else car.f_R_I = 0;

            // (B) Natural PC Gas / Brake / Reverse
            if (up && !down) {
              car._pcCoast = false;
              car._pcRevDelay = 0;
              car._pcBrakeSfx = false;
              if (car.f_c_Z) {
                // Moving in reverse -> brake to 0, then shift into forward
                if (car.f_am_I > 0) {
                  car.f_a_Z = 1;
                  car.f_b_Z = 0;
                } else {
                  car.f_c_Z = 0;
                  car.f_a_Z = 0;
                  car.f_G_I = car.f_J_I;
                }
              } else {
                car.f_a_Z = 0;
                car.f_G_I = car.f_J_I;
                // On asphalt: allow full speed / nitro just like vanilla holding Up
                car.f_b_Z = n.m_a__II_Z(car.f_b_I >> 16, car.f_c_I >> 16) ? 1 : 0;
              }
            } else if (down && !up) {
              car._pcCoast = false;
              car.f_b_Z = 0;
              if (!car.f_c_Z && car.f_am_I > 0) {
                // Moving forward -> firm brake with brake lights
                car.f_a_Z = 1;
                car._pcRevDelay = 0;
                if (!car._pcBrakeSfx) {
                  car._pcBrakeSfx = true;
                  if (window.i) i.m_a__I_V(5);
                }
              } else if (!car.f_c_Z && car.f_am_I === 0) {
                // Stopped -> brief 140ms hold buffer before engaging reverse (easier patient pickup!)
                car.f_a_Z = 1;
                car._pcRevDelay = (car._pcRevDelay || 0) + stepDt;
                if (car._pcRevDelay >= 140) {
                  car.f_c_Z = 1;
                  car.f_a_Z = 0;
                  car.f_G_I = Math.max(1, ((car.f_K_I * 65) / 100) | 0);
                }
              } else {
                // Active reversing at controllable speed (65% of max)
                car.f_c_Z = 1;
                car.f_a_Z = 0;
                car.f_G_I = Math.max(1, ((car.f_K_I * 65) / 100) | 0);
              }
            } else {
              // Neither W nor S held -> smooth coasting to stop (or firm stop from reverse)
              car.f_b_Z = 0;
              car._pcRevDelay = 0;
              car._pcBrakeSfx = false;
              if (car.f_c_Z) {
                if (car.f_am_I > 0) {
                  car.f_a_Z = 1;
                  car._pcCoast = false;
                } else {
                  car.f_c_Z = 0;
                  car.f_a_Z = 0;
                  car.f_G_I = car.f_J_I;
                  car._pcCoast = false;
                }
              } else {
                car.f_a_Z = 0;
                car.f_G_I = car.f_J_I;
                car._pcCoast = car.f_am_I > 0;
              }
            }
          }
          // Pass held=0 and released=0 so vanilla else-if input block doesn't overwrite our controls;
          // keep `pressed` intact for Pause (32), banner skip (4240) and police fine payment (4240).
          return origCA.call(this, dt, 0, pressed, 0);
        }

        if (car) {
          car.f_R_I = 0;
          car._pcCoast = false;
        }
        return origCA.call(this, dt, 0, pressed, 0);
      };
      applied++;
    }

    console.log('[PC Controls 03] Успешно применено улучшений управления: ' + applied + '/4');
  }
});
