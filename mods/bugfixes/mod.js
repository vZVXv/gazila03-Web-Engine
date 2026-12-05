// Отдельный мод багфиксов оригинальной «Газилы 03» (mods/bugfixes/mod.js)
window.GazilaMods.register('bugfixes', {
  _patchMethod(owner, name, replacements) {
    const fn = owner && owner[name];
    if (typeof fn !== 'function') return false;
    let src = fn.toString().trim();
    if (src.startsWith('static ')) src = src.slice(7).trim();
    for (const [needle, repl] of replacements) {
      if (src.indexOf(needle) === -1) {
        console.warn('[Bugfixes 03] Паттерн не найден в ' + name + ':', needle.slice(0, 60));
        return false;
      }
      src = src.replace(needle, repl);
    }
    const compiled = src.startsWith('function')
      ? new Function('return (' + src + ')')()
      : new Function('return ({ ' + src + ' }).' + name)();
    owner[name] = compiled;
    return true;
  },

  onInit() {
    let applied = 0;

    // 1. k.e(int): выход за границы iArr[iAbs + i7] без % length + защита слота игрока [0]
    if (this._patchMethod(k.prototype, 'm_e__I_V', [
      [
        'case 1259: S.push(L[4]); S.push(L[5]); {const _b=S.pop(),_a=S.pop();S.push((_a+_b)|0);} if((S.pop()|0)===0){pc=1285;continue;} pc=1267;break;',
        'case 1259: if((((L[4]+L[5])|0)%k.f_g_AI.length)===0){pc=1285;continue;} pc=1267;break;'
      ],
      [
        'case 1291: S.push(L[2]); S.push(L[4]); S.push(L[5]); {const _b=S.pop(),_a=S.pop();S.push((_a+_b)|0);}',
        'case 1291: S.push(L[2]); S.push((((L[4]+L[5])|0)%k.f_g_AI.length));'
      ]
    ])) applied++;

    // 2. k.a(String, int, int): кэш ширины символов (c2 >> 16 всегда 0 -> c2 >>> 8)
    if (this._patchMethod(k, 'm_a__Ljava_lang_String_II_ALjava_lang_String_', [
      [
        'L[12]=S.pop(); S.push(16); {const _b=S.pop(),_a=S.pop();S.push(_a>>_b);} L[13]=S.pop();',
        'L[12]=S.pop(); S.push(8); {const _b=S.pop(),_a=S.pop();S.push(_a>>>_b);} L[13]=S.pop();'
      ]
    ])) applied++;

    // 3. k.E(): переключатель звука в паузе сразу применяет состояние к аудиоплееру i
    if (this._patchMethod(k.prototype, 'm_E___V', [
      [
        'case 283: k.f_k_Z=S.pop();',
        'case 283: k.f_k_Z=S.pop(); if(k.f_k_Z){i.m_b___V();}else{i.m_d___V();i.m_c___V();}'
      ]
    ])) applied++;

    // 4. g.c(): сброс флага переполнения буфера следов крови g.q при смене района
    if (window.g && typeof g.m_c___V === 'function') {
      const origGC = g.m_c___V;
      g.m_c___V = function() {
        origGC.call(g);
        g.f_q_Z = 0;
      };
      applied++;
    }

    // 5. g.n() + g.b(int, int): мировые координаты наезда и поиск колеса без int32-переполнения
    if (this._patchMethod(g.prototype, 'm_n___V', [
      [
        'S.push(L[0]); S.push(L[4]); S.push(S.pop().f_g_I); S.push(16); {const _b=S.pop(),_a=S.pop();S.push(_a>>_b);} S.push(n.f_a_I); {const _b=S.pop(),_a=S.pop();S.push((_a-_b)|0);} S.push(L[4]); S.push(S.pop().f_h_I); S.push(16); {const _b=S.pop(),_a=S.pop();S.push(_a>>_b);} S.push(n.f_a_I); {const _b=S.pop(),_a=S.pop();S.push((_a-_b)|0);} S.push(m.f_b_ALjavax_microedition_lcdui_Image_); S.push(L[4]); S.push(S.pop().f_o_I); {const _i=S.pop(),_a=S.pop();S.push(_a[_i]);} {const _o=S.pop();S.push(_o.getHeight());} S.push(4); {const _b=S.pop(),_a=S.pop();S.push(J2ME.idiv(_a,_b));} {const _b=S.pop(),_a=S.pop();S.push((_a+_b)|0);} {const a1=S.pop();const a0=S.pop();const _o=S.pop();g.prototype.m_b__II_V.call(_o,a0,a1);}',
        'g.prototype.m_b__II_V.call(L[0], L[4].f_b_I, L[4].f_c_I);'
      ]
    ])) {
      g.prototype.m_b__II_V = function(p0, p1) {
        this.f_k_I = 0;
        let best = Infinity;
        for (let idx = 0; idx < 4; idx++) {
          const dx = (this.f_e_AAI[idx][0] - p0) / 65536;
          const dy = (this.f_e_AAI[idx][1] - p1) / 65536;
          const d2 = dx * dx + dy * dy;
          if (d2 < best) {
            best = d2;
            this.f_k_I = idx;
          }
        }
        this.f_i_Z = 1;
        this.f_l_I = 737280;
        this.f_m_I = 2000;
        if (this === c.f_a_Lg_) {
          this.f_n_I = (this.f_n_I + 1) | 0;
          const lbl = d.$new();
          d.prototype.init__Ljava_lang_String_I_V.call(lbl, 'x' + this.f_n_I, 1);
          c.f_a_Ld_ = lbl;
          c.f_y_I = lbl.m_b___I();
        }
      };
      applied++;
    }

    // 6. c.a(int, int, int, int): лимит подшагов и защита от i11 == 0 в цикле коллизий
    if (this._patchMethod(c.prototype, 'm_a__IIII_V', [
      [
        'let pc=0,_pc=0;',
        'let pc=0,_pc=0,_subSteps=0;'
      ],
      [
        'case 456: S.push(L[1]); if((S.pop()|0)<=0){pc=881;continue;} pc=460;break;',
        'case 456: if((L[1]|0)<=0 || ++_subSteps>16){pc=881;continue;} pc=460;break;'
      ],
      [
        'case 849: S.push(L[1]); S.push(L[10]); {const _b=S.pop(),_a=S.pop();S.push((_a-_b)|0);} L[1]=S.pop();',
        'case 849: L[1]=(L[1]-Math.max(1,L[10]|0))|0;'
      ]
    ])) applied++;

    // 7. m.f192a: устранение дрожания (-1 -> 0) и выхода последнего кадра за край PNG (149->148, 143->142)
    if (window.m && m.f_a_AAI) {
      const maxW = [132, 148, 148, 142, 120];
      for (let idx = 1; idx <= 3; idx++) {
        const row = m.f_a_AAI[idx];
        if (!row) continue;
        if (row[0] === -1) row[0] = 0;
        const last = row.length - 1;
        if (row[last] > maxW[idx]) row[last] = maxW[idx];
      }
      applied++;
    }

    // 8. g.a(g): ограничение скорости второй машины по gVar.G вместо this.G
    if (this._patchMethod(g.prototype, 'm_a__Lg__V', [
      [
        'S.push(L[1]); S.push(S.pop().f_au_I); S.push(L[0]); S.push(S.pop().f_G_I); {const _b=S.pop(),_a=S.pop();if((_a|0)<=(_b|0)){pc=1115;continue;}} pc=1107;break;',
        'S.push(L[1]); S.push(S.pop().f_au_I); S.push(L[1]); S.push(S.pop().f_G_I); {const _b=S.pop(),_a=S.pop();if((_a|0)<=(_b|0)){pc=1115;continue;}} pc=1107;break;'
      ],
      [
        'case 1107: S.push(L[1]); S.push(L[0]); S.push(S.pop().f_G_I); {const _v=S.pop(),_o=S.pop();_o.f_au_I=_v;} pc=1115;break;',
        'case 1107: S.push(L[1]); S.push(L[1]); S.push(S.pop().f_G_I); {const _v=S.pop(),_o=S.pop();_o.f_au_I=_v;} pc=1115;break;'
      ]
    ])) applied++;

    // 9. k.B(): подгрузка иконок меню k.o() (стрелок справки) при входе в «Помощь» после Автошколы
    if (window.k && typeof k.prototype.m_B___V === 'function') {
      const origKB = k.prototype.m_B___V;
      k.prototype.m_B___V = function() {
        if (k.f_W_I === 0) k.m_o___V();
        return origKB.call(this);
      };
      applied++;
    }

    console.log('[Bugfixes 03] Успешно применено исправлений: ' + applied + '/9');
  }
});
