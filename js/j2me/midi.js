// Lightweight zero-dependency Standard MIDI File (SMF 0/1) Web Audio Synthesizer
window.MidiSynth = (function () {
  let ctx = null;
  let masterGain = null;
  let noiseBuffer = null;
  let masterVolume = 0.7;
  let muted = false;

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : masterVolume;
      masterGain.connect(ctx.destination);

      // Prebuild white noise buffer for percussion (channel 9)
      const len = ctx.sampleRate * 0.5;
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function setMasterVolume(v) {
    masterVolume = Math.max(0, Math.min(1, v));
    if (masterGain && ctx) {
      masterGain.gain.setValueAtTime(muted ? 0 : masterVolume, ctx.currentTime);
    }
  }

  function setMuted(m) {
    muted = !!m;
    if (masterGain && ctx) {
      masterGain.gain.setValueAtTime(muted ? 0 : masterVolume, ctx.currentTime);
    }
  }

  function readVLQ(data, posObj) {
    let val = 0;
    while (posObj.p < data.length) {
      const b = data[posObj.p++];
      val = (val << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return val;
  }

  function parseMidi(uint8) {
    const view = new DataView(uint8.buffer, uint8.byteOffset, uint8.byteLength);
    if (uint8.length < 14 || view.getUint32(0) !== 0x4d546864) return null; // MThd
    const headerLen = view.getUint32(4);
    const numTracks = view.getUint16(10);
    const division = view.getUint16(12);
    const ticksPerBeat = (division & 0x8000) ? 480 : (division || 480);

    let offset = 8 + headerLen;
    const rawEvents = [];

    for (let t = 0; t < numTracks && offset + 8 <= uint8.length; t++) {
      if (view.getUint32(offset) !== 0x4d54726b) break; // MTrk
      const trackLen = view.getUint32(offset + 4);
      const end = Math.min(uint8.length, offset + 8 + trackLen);
      const posObj = { p: offset + 8 };
      let tick = 0;
      let runningStatus = 0;

      while (posObj.p < end) {
        const delta = readVLQ(uint8, posObj);
        tick += delta;
        if (posObj.p >= end) break;
        let status = uint8[posObj.p];
        if (status < 0x80) {
          status = runningStatus;
        } else {
          posObj.p++;
          if (status < 0xf0) runningStatus = status;
        }

        if (status === 0xff) {
          const metaType = uint8[posObj.p++];
          const len = readVLQ(uint8, posObj);
          if (metaType === 0x51 && len === 3 && posObj.p + 3 <= end) {
            const tempo = (uint8[posObj.p] << 16) | (uint8[posObj.p + 1] << 8) | uint8[posObj.p + 2];
            rawEvents.push({ tick, type: 'tempo', tempo });
          }
          posObj.p += len;
        } else if (status === 0xf0 || status === 0xf7) {
          const len = readVLQ(uint8, posObj);
          posObj.p += len;
        } else {
          const cmd = status & 0xf0;
          const ch = status & 0x0f;
          if (cmd === 0xc0 || cmd === 0xd0) {
            const d1 = uint8[posObj.p++];
            if (cmd === 0xc0) rawEvents.push({ tick, type: 'prog', ch, prog: d1 });
          } else {
            const d1 = uint8[posObj.p++];
            const d2 = uint8[posObj.p++];
            if (cmd === 0x90 && d2 > 0) {
              rawEvents.push({ tick, type: 'on', ch, note: d1, vel: d2 });
            } else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) {
              rawEvents.push({ tick, type: 'off', ch, note: d1 });
            } else if (cmd === 0xb0 && d1 === 7) {
              rawEvents.push({ tick, type: 'vol', ch, vol: d2 });
            }
          }
        }
      }
      offset = end;
    }

    rawEvents.sort((a, b) => a.tick - b.tick);

    // Convert ticks to seconds and pair note-on / note-off
    let tempo = 500000; // 120 BPM
    let lastTick = 0;
    let curTime = 0;
    const programs = new Uint8Array(16);
    const chVol = new Float32Array(16).fill(1.0);
    const active = new Map();
    const notes = [];

    for (const ev of rawEvents) {
      if (ev.tick > lastTick) {
        curTime += ((ev.tick - lastTick) * tempo) / (ticksPerBeat * 1000000);
        lastTick = ev.tick;
      }
      if (ev.type === 'tempo') {
        tempo = ev.tempo;
      } else if (ev.type === 'prog') {
        programs[ev.ch] = ev.prog;
      } else if (ev.type === 'vol') {
        chVol[ev.ch] = ev.vol / 127;
      } else if (ev.type === 'on') {
        const key = (ev.ch << 8) | ev.note;
        if (active.has(key)) {
          const prev = active.get(key);
          prev.dur = Math.max(0.03, curTime - prev.time);
        }
        const n = {
          time: curTime,
          dur: 0.25,
          ch: ev.ch,
          note: ev.note,
          vel: (ev.vel / 127) * chVol[ev.ch],
          prog: programs[ev.ch]
        };
        notes.push(n);
        active.set(key, n);
      } else if (ev.type === 'off') {
        const key = (ev.ch << 8) | ev.note;
        if (active.has(key)) {
          const prev = active.get(key);
          prev.dur = Math.max(0.03, curTime - prev.time);
          active.delete(key);
        }
      }
    }
    return { notes, duration: curTime + 0.3 };
  }

  const PATCHES = [
    { wave: 'triangle', attack: 0.008, decay: 0.25, sustain: 0.4, filter: 3200 },
    { wave: 'sine',     attack: 0.005, decay: 0.18, sustain: 0.25, filter: 4500 },
    { wave: 'sawtooth', attack: 0.015, decay: 0.1,  sustain: 0.7, filter: 1800 },
    { wave: 'sawtooth', attack: 0.006, decay: 0.22, sustain: 0.35, filter: 2200 },
    { wave: 'triangle', attack: 0.005, decay: 0.15, sustain: 0.65, filter: 900 },
    { wave: 'sawtooth', attack: 0.06,  decay: 0.2,  sustain: 0.65, filter: 1600 },
    { wave: 'sawtooth', attack: 0.02,  decay: 0.15, sustain: 0.6, filter: 2400 },
    { wave: 'square',   attack: 0.01,  decay: 0.12, sustain: 0.5, filter: 2000 },
    { wave: 'sawtooth', attack: 0.005, decay: 0.15, sustain: 0.4, filter: 2800 }
  ];

  function patchForProgram(prog) {
    if (prog <= 7) return PATCHES[0];
    if (prog <= 15) return PATCHES[1];
    if (prog <= 23) return PATCHES[2];
    if (prog <= 31) return PATCHES[3];
    if (prog <= 39) return PATCHES[4];
    if (prog <= 55) return PATCHES[5];
    if (prog <= 79) return PATCHES[6];
    if (prog <= 95) return PATCHES[7];
    return PATCHES[8];
  }

  class MidiTrackPlayer {
    constructor(parsed) {
      this.parsed = parsed;
      this.activeSources = new Set();
      this.trackGain = null;
      this.timerId = 0;
      this.playing = false;
    }

    play(volumeScale = 1.0, loop = 1) {
      this.stop();
      const ac = ensureContext();
      if (!ac || !this.parsed || this.parsed.notes.length === 0) return;

      this.playing = true;
      const startTime = ac.currentTime + 0.02;
      const trackGain = ac.createGain();
      trackGain.gain.value = Math.max(0.05, Math.min(1.0, volumeScale)) * 0.28;
      trackGain.connect(masterGain);
      this.trackGain = trackGain;

      const notes = this.parsed.notes;
      let idx = 0;

      const scheduleChunk = () => {
        if (!this.playing) return;
        const now = ac.currentTime;
        const horizon = now + 1.0;
        while (idx < notes.length) {
          const n = notes[idx];
          const t0 = startTime + n.time;
          if (t0 > horizon) break;
          idx++;
          if (t0 + n.dur < now - 0.05) continue;
          const dur = Math.min(n.dur, 3.0);

          if (n.ch === 9) {
            this._playDrum(ac, trackGain, Math.max(now, t0), n.note, n.vel);
          } else {
            const freq = 440 * Math.pow(2, (n.note - 69) / 12);
            const p = patchForProgram(n.prog);
            const osc = ac.createOscillator();
            const filt = ac.createBiquadFilter();
            const env = ac.createGain();

            const tStart = Math.max(now, t0);
            const tEnd = tStart + dur;
            osc.type = p.wave;
            osc.frequency.setValueAtTime(freq, tStart);
            filt.type = 'lowpass';
            filt.frequency.setValueAtTime(p.filter, tStart);

            const peak = Math.max(0.01, n.vel * 0.45);
            env.gain.setValueAtTime(0.0001, tStart);
            env.gain.linearRampToValueAtTime(peak, tStart + Math.min(p.attack, dur * 0.4));
            env.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * p.sustain), tStart + Math.min(dur, p.attack + p.decay));
            env.gain.setValueAtTime(Math.max(0.0001, peak * p.sustain), tEnd);
            env.gain.exponentialRampToValueAtTime(0.0001, tEnd + 0.04);

            osc.connect(filt);
            filt.connect(env);
            env.connect(trackGain);
            this.activeSources.add(osc);
            osc.onended = () => {
              this.activeSources.delete(osc);
              try { osc.disconnect(); filt.disconnect(); env.disconnect(); } catch (e) {}
            };
            osc.start(tStart);
            osc.stop(tEnd + 0.05);
          }
        }
        if (idx < notes.length && this.playing) {
          this.timerId = setTimeout(scheduleChunk, 350);
        } else if (this.playing && loop < 0) {
          const remainMs = Math.max(250, (startTime + this.parsed.duration - ac.currentTime) * 1000);
          this.timerId = setTimeout(() => {
            if (this.playing) this.play(volumeScale, loop);
          }, remainMs);
        } else if (this.playing) {
          const remainMs = Math.max(200, (startTime + this.parsed.duration - ac.currentTime) * 1000);
          this.timerId = setTimeout(() => { this.playing = false; }, remainMs);
        }
      };

      scheduleChunk();
    }

    _playDrum(ac, dest, t0, note, vel) {
      const gainVal = Math.max(0.02, vel * 0.6);
      if (note === 35 || note === 36) {
        const osc = ac.createOscillator();
        const env = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(140, t0);
        osc.frequency.exponentialRampToValueAtTime(42, t0 + 0.11);
        env.gain.setValueAtTime(gainVal, t0);
        env.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
        osc.connect(env);
        env.connect(dest);
        this.activeSources.add(osc);
        osc.onended = () => {
          this.activeSources.delete(osc);
          try { osc.disconnect(); env.disconnect(); } catch (e) {}
        };
        osc.start(t0);
        osc.stop(t0 + 0.15);
      } else {
        const src = ac.createBufferSource();
        src.buffer = noiseBuffer;
        const filt = ac.createBiquadFilter();
        const env = ac.createGain();
        const isHat = (note === 42 || note === 44 || note === 46);
        filt.type = isHat ? 'highpass' : 'bandpass';
        filt.frequency.setValueAtTime(isHat ? 6000 : 1200, t0);
        const dur = isHat ? 0.06 : 0.16;
        env.gain.setValueAtTime(gainVal * (isHat ? 0.45 : 0.75), t0);
        env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        src.connect(filt);
        filt.connect(env);
        env.connect(dest);
        this.activeSources.add(src);
        src.onended = () => {
          this.activeSources.delete(src);
          try { src.disconnect(); filt.disconnect(); env.disconnect(); } catch (e) {}
        };
        src.start(t0);
        src.stop(t0 + dur + 0.02);
      }
    }

    stop() {
      this.playing = false;
      if (this.timerId) {
        clearTimeout(this.timerId);
        this.timerId = 0;
      }
      for (const src of this.activeSources) {
        src.onended = null;
        try { src.stop(); } catch (e) {}
        try { src.disconnect(); } catch (e) {}
      }
      this.activeSources.clear();
      if (this.trackGain) {
        try { this.trackGain.disconnect(); } catch (e) {}
        this.trackGain = null;
      }
    }
  }

  return { ensureContext, setMasterVolume, setMuted, parseMidi, MidiTrackPlayer };
})();
