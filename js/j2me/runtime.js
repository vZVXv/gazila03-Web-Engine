// J2ME MIDP 2.0 + Nokia UI (FullCanvas, DirectGraphics) Runtime for Gazila
window.J2ME = (function () {
  const utf8Dec = new TextDecoder('utf-8', { fatal: true });
  let cp1251Dec;
  try { cp1251Dec = new TextDecoder('windows-1251'); } catch (e) { cp1251Dec = new TextDecoder('latin1'); }

  function idiv(a, b) { return b === 0 ? 0 : (Math.trunc(a / b) | 0); }

  function makeArray(dims, leafCtor, trailingEmpty) {
    const len = dims[0] | 0;
    if (dims.length === 1) {
      return (trailingEmpty > 0 || !leafCtor) ? new Array(len).fill(null) : new leafCtor(len);
    }
    const arr = new Array(len);
    const rest = dims.slice(1);
    for (let i = 0; i < len; i++) arr[i] = makeArray(rest, leafCtor, trailingEmpty);
    return arr;
  }

  function bytesToString(bArr, off = 0, len = null) {
    if (!bArr) return '';
    const n = len == null ? (bArr.length - off) : len;
    const u8 = new Uint8Array(n);
    for (let i = 0; i < n; i++) u8[i] = bArr[off + i] & 0xff;
    try { return utf8Dec.decode(u8); } catch (e) { return cp1251Dec.decode(u8); }
  }

  function charsToString(cArr, off = 0, len = null) {
    if (!cArr) return '';
    const n = len == null ? (cArr.length - off) : len;
    let s = '';
    for (let i = 0; i < n; i++) s += String.fromCharCode(cArr[off + i] & 0xffff);
    return s;
  }

  function stringToChars(str) {
    const s = String(str || '');
    const out = new Uint16Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  // Fast deterministic 64-bit FNV-1a hash for byte slices (works on Int8Array or Uint8Array)
  function hashSlice(arr, off, len) {
    let h1 = 0x811c9dc5 >>> 0;
    let h2 = 0x9e3779b9 >>> 0;
    for (let i = 0; i < len; i++) {
      const b = arr[off + i] & 0xff;
      h1 = Math.imul(h1 ^ b, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ ((b + i) & 0xff), 0x85ebca6b) >>> 0;
    }
    return len + ':' + h1.toString(16) + ':' + h2.toString(16);
  }

  // ---- Typed Exceptions ----
  class Exception extends Error { constructor(m) { super(m || 'Exception'); } }
  class IOException extends Exception {}
  class EOFException extends IOException {}
  class NullPointerException extends Exception {}

  function matchExc(ex, typeName) {
    if (typeName == null) return true;
    if (typeName === 'java/lang/Exception' || typeName === 'java/lang/Throwable') return true;
    if (typeName === 'java/io/IOException') return ex instanceof IOException;
    if (typeName === 'java/lang/NullPointerException') return (ex instanceof NullPointerException) || (ex instanceof TypeError);
    return true;
  }

  function parseIntStrict(str) {
    const v = parseInt(String(str || '').trim(), 10);
    if (Number.isNaN(v)) throw new Exception('NumberFormatException');
    return v | 0;
  }

  function jEq(a, b) { return a === b; }

  class StringBuffer {
    constructor(init = '') { this._s = String(init || ''); }
    toString() { return this._s; }
  }

  class Vector {
    constructor() { this._a = []; }
    addElement(x) { this._a.push(x); }
    elementAt(i) { return this._a[i]; }
    removeAllElements() { this._a.length = 0; }
    size() { return this._a.length; }
  }

  class Random {
    constructor(seed) {
      this._seed = 0n;
      const bi = BigInt.asIntN(64, BigInt(seed !== undefined ? seed : Date.now()));
      this._seed = (bi ^ 0x5DEECE66Dn) & ((1n << 48n) - 1n);
    }
    nextInt() {
      this._seed = (this._seed * 0x5DEECE66Dn + 0xBn) & ((1n << 48n) - 1n);
      return Number(this._seed >> 16n) | 0;
    }
  }

  const Runtime = { freeMemory() { return 6553600n; } };
  const ClassRef = {};

  // ---- Streams ----
  class ByteArrayInputStream {
    constructor(bytes) { this.$init(bytes); }
    $init(bytes) {
      if (bytes == null) { this.buf = new Uint8Array(0); this.pos = 0; }
      else if (bytes instanceof ByteArrayInputStream) { this.buf = bytes.buf; this.pos = bytes.pos; }
      else { this.buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength); this.pos = 0; }
    }
    skip(n) { const s = Math.max(0, Math.min(n | 0, this.buf.length - this.pos)); this.pos += s; return s; }
    read(bArr, off, len) {
      if (arguments.length === 0) {
        if (this.pos >= this.buf.length) return -1;
        return this.buf[this.pos++];
      }
      if (arguments.length === 1) { off = 0; len = bArr.length; }
      if (this.pos >= this.buf.length) return -1;
      const avail = Math.min(len, this.buf.length - this.pos);
      for (let i = 0; i < avail; i++) bArr[off + i] = (this.buf[this.pos++] << 24) >> 24;
      return avail;
    }
    close() {}
  }

  class DataInputStream extends ByteArrayInputStream {
    constructor(s) { super(s); }
    _readU8() {
      if (this.pos >= this.buf.length) throw new EOFException('EOF');
      return this.buf[this.pos++];
    }
    readByte() { return (this._readU8() << 24) >> 24; }
    readBoolean() { return this._readU8() !== 0; }
    readUnsignedShort() { const b0 = this._readU8(), b1 = this._readU8(); return ((b0 << 8) | b1) & 0xffff; }
    readInt() {
      const b0 = this._readU8(), b1 = this._readU8(), b2 = this._readU8(), b3 = this._readU8();
      return ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) | 0;
    }
    readUTF() {
      const len = this.readUnsignedShort();
      if (this.pos + len > this.buf.length) throw new EOFException('EOF');
      const slice = this.buf.subarray(this.pos, this.pos + len);
      this.pos += len;
      try { return utf8Dec.decode(slice); } catch (e) {
        let out = '', i = 0;
        while (i < slice.length) {
          const c = slice[i++];
          if ((c & 0x80) === 0) out += String.fromCharCode(c);
          else if ((c & 0xe0) === 0xc0 && i < slice.length) out += String.fromCharCode(((c & 0x1f) << 6) | (slice[i++] & 0x3f));
          else if ((c & 0xf0) === 0xe0 && i + 1 < slice.length) out += String.fromCharCode(((c & 0x0f) << 12) | ((slice[i++] & 0x3f) << 6) | (slice[i++] & 0x3f));
        }
        return out;
      }
    }
  }

  class ByteArrayOutputStream {
    constructor() { this._bytes = []; }
    write(b) {
      if (b && b.length !== undefined) {
        for (let i = 0; i < b.length; i++) this._bytes.push(b[i] & 0xff);
      } else { this._bytes.push(b & 0xff); }
    }
    toByteArray() {
      const arr = new Int8Array(this._bytes.length);
      for (let i = 0; i < this._bytes.length; i++) arr[i] = (this._bytes[i] << 24) >> 24;
      return arr;
    }
    close() {}
  }

  class DataOutputStream {
    constructor(baos) { this.out = baos; }
    writeByte(v) { this.out.write(v & 0xff); }
    writeBoolean(v) { this.out.write(v ? 1 : 0); }
    writeInt(v) {
      this.out.write((v >>> 24) & 0xff); this.out.write((v >>> 16) & 0xff);
      this.out.write((v >>> 8) & 0xff); this.out.write(v & 0xff);
    }
    writeUTF(str) {
      const bytes = new TextEncoder().encode(String(str || ''));
      this.out.write((bytes.length >>> 8) & 0xff);
      this.out.write(bytes.length & 0xff);
      for (let i = 0; i < bytes.length; i++) this.out.write(bytes[i]);
    }
    close() {}
  }

  // ---- PNG Scanner for Concatenated Texture Packs d0..d3 ----
  function scanEmbeddedPngs(uint8) {
    const slices = [];
    const n = uint8.length;
    let p = 0;
    while (p + 8 <= n) {
      // Check 8-byte PNG signature: 89 50 4E 47 0D 0A 1A 0A
      if (uint8[p] === 0x89 && uint8[p + 1] === 0x50 && uint8[p + 2] === 0x4E && uint8[p + 3] === 0x47 &&
          uint8[p + 4] === 0x0D && uint8[p + 5] === 0x0A && uint8[p + 6] === 0x1A && uint8[p + 7] === 0x0A) {
        const start = p;
        let q = p + 8;
        let ok = false;
        while (q + 12 <= n) {
          const chunkLen = ((uint8[q] << 24) | (uint8[q + 1] << 16) | (uint8[q + 2] << 8) | uint8[q + 3]) >>> 0;
          const t0 = uint8[q + 4], t1 = uint8[q + 5], t2 = uint8[q + 6], t3 = uint8[q + 7];
          q += 8 + chunkLen + 4;
          if (q > n) break;
          // IEND = 0x49 0x45 0x4E 0x44
          if (t0 === 0x49 && t1 === 0x45 && t2 === 0x4E && t3 === 0x44) {
            ok = true;
            break;
          }
        }
        if (ok) {
          slices.push({ off: start, len: q - start, bytes: uint8.subarray(start, q) });
          p = q;
          continue;
        }
      }
      p++;
    }
    return slices;
  }

  function decodePngBytes(uint8) {
    return new Promise((resolve) => {
      const blob = new Blob([uint8], { type: 'image/png' });
      const url = URL.createObjectURL(blob);
      const img = new window.Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }

  // ---- VFS ----
  const VFS = {
    files: new Map(),
    sliceImages: new Map(),
    spriteOverrides: new Map(),
    midiCache: new Map(),
    manifest: {},
    decodedPngCount: 0,
    reset() {
      this.files.clear();
      this.sliceImages.clear();
      this.spriteOverrides.clear();
      this.midiCache.clear();
      this.manifest = {};
      this.decodedPngCount = 0;
    },
    async setSpriteOverride(key, uint8) {
      const img = await decodePngBytes(uint8);
      if (img && img.naturalWidth) {
        this.spriteOverrides.set(key, new JImage(img, img.naturalWidth, img.naturalHeight));
        return true;
      }
      return false;
    },
    getSpriteOverride(pack, off, len) {
      return this.spriteOverrides.get(pack + ':' + off + ':' + len) || null;
    },
    normalize(p) { return String(p || '').replace(/^\/+/, '').toLowerCase(); },
    async loadFromMap(rawMap, onProgress) {
      this.reset();
      const entries = Array.from(rawMap.entries());
      const pngTasks = [];

      for (const [name, data] of entries) {
        const norm = this.normalize(name);
        this.files.set(norm, data);

        if (norm === 'meta-inf/manifest.mf') {
          for (const line of bytesToString(data).split(/\r?\n/)) {
            const idx = line.indexOf(':');
            if (idx > 0) this.manifest[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
          }
        } else if (norm.endsWith('.mid')) {
          const parsed = window.MidiSynth.parseMidi(data);
          if (parsed) this.midiCache.set(norm, parsed);
        } else if (/^d[0-3]$/.test(norm)) {
          // Scan & pre-decode ALL embedded PNGs inside d0..d3!
          const embedded = scanEmbeddedPngs(data);
          for (const sl of embedded) {
            const key = hashSlice(sl.bytes, 0, sl.bytes.length);
            pngTasks.push(decodePngBytes(sl.bytes).then((img) => {
              if (img && img.naturalWidth) {
                this.sliceImages.set(key, img);
                this.decodedPngCount++;
              }
            }));
          }
        } else if (norm.endsWith('.png')) {
          const key = hashSlice(data, 0, data.length);
          pngTasks.push(decodePngBytes(data).then((img) => {
            if (img && img.naturalWidth) {
              this.sliceImages.set(key, img);
              this.decodedPngCount++;
            }
          }));
        }
      }

      await Promise.all(pngTasks);
      if (onProgress) onProgress(this.decodedPngCount);
    },
    getResourceAsStream(path) {
      const b = this.files.get(this.normalize(path));
      return b ? new ByteArrayInputStream(b) : null;
    }
  };

  // ---- RecordStore ----
  const RMS_PREFIX = 'gaz03_rms_';
  class RecordStore {
    constructor(name) { this.name = name; }
    static openRecordStore(name, create) {
      const key = RMS_PREFIX + name;
      const exists = localStorage.getItem(key) !== null;
      if (!exists && !create) throw new Exception('RecordStoreNotFoundException');
      if (!exists) localStorage.setItem(key, JSON.stringify({ nextId: 1, recs: {} }));
      return new RecordStore(name);
    }
    static deleteRecordStore(name) { localStorage.removeItem(RMS_PREFIX + name); }
    _load() {
      try { return JSON.parse(localStorage.getItem(RMS_PREFIX + this.name) || '{"nextId":1,"recs":{}}'); }
      catch (e) { return { nextId: 1, recs: {} }; }
    }
    _save(obj) { localStorage.setItem(RMS_PREFIX + this.name, JSON.stringify(obj)); }
    getNumRecords() { return Object.keys(this._load().recs).length; }
    addRecord(bArr, off, len) {
      const st = this._load();
      const id = st.nextId++;
      const slice = [];
      if (bArr && len > 0) for (let i = 0; i < len; i++) slice.push(bArr[off + i] & 0xff);
      st.recs[id] = slice;
      this._save(st);
      return id;
    }
    setRecord(id, bArr, off, len) {
      const st = this._load();
      const slice = [];
      if (bArr && len > 0) for (let i = 0; i < len; i++) slice.push(bArr[off + i] & 0xff);
      st.recs[id] = slice;
      this._save(st);
    }
    getRecord(id) {
      const st = this._load();
      const rec = st.recs[id];
      if (!rec) throw new Exception('InvalidRecordIDException');
      const out = new Int8Array(rec.length);
      for (let i = 0; i < rec.length; i++) out[i] = (rec[i] << 24) >> 24;
      return out;
    }
    closeRecordStore() {}
  }

  // ---- LCDUI Font, Image, Graphics, Nokia DirectGraphics ----
  class Font {
    constructor(face, style, size) {
      const px = size === 16 ? 15 : size === 8 ? 11 : 13;
      const bold = (style & 1) ? 'bold ' : '';
      this.css = `${bold}${px}px Tahoma, Arial, sans-serif`;
      this.height = px + 3;
    }
    static getFont(face, style, size) { return new Font(face, style, size); }
    getHeight() { return this.height; }
  }

  class JImage {
    constructor(src, w, h) {
      this.source = src;
      this.width = w;
      this.height = h;
      this._rotCache = null;
    }
    static createImage(bArr, off, len) {
      if (!bArr || len <= 0) throw new IOException('Empty image data');
      const key = hashSlice(bArr, off, len);
      const cached = VFS.sliceImages.get(key);
      if (cached) {
        return new JImage(cached, cached.naturalWidth || cached.width, cached.naturalHeight || cached.height);
      }
      // Fallback: parse PNG IHDR synchronously + async load
      const u8 = new Uint8Array(len);
      for (let i = 0; i < len; i++) u8[i] = bArr[off + i] & 0xff;
      let w = 1, h = 1;
      if (len >= 24 && u8[0] === 0x89 && u8[1] === 0x50) {
        w = ((u8[16] << 24) | (u8[17] << 16) | (u8[18] << 8) | u8[19]) >>> 0;
        h = ((u8[20] << 24) | (u8[21] << 16) | (u8[22] << 8) | u8[23]) >>> 0;
      }
      const img = new window.Image();
      const blob = new Blob([u8], { type: 'image/png' });
      const url = URL.createObjectURL(blob);
      img.onload = () => URL.revokeObjectURL(url);
      img.src = url;
      return new JImage(img, w, h);
    }
    getRotated(manip) {
      if (!this._rotCache) this._rotCache = new Map();
      let cached = this._rotCache.get(manip);
      if (cached) return cached;
      const w = this.width, h = this.height;
      const swap = (manip === 90 || manip === 270);
      const cv = document.createElement('canvas');
      cv.width = swap ? h : w;
      cv.height = swap ? w : h;
      const c2 = cv.getContext('2d');
      c2.imageSmoothingEnabled = false;
      // Nokia UI DirectGraphics spec:
      // 90 = 90° CCW (-pi/2), 180 = 180° (pi), 270 = 270° CCW = 90° CW (+pi/2)
      c2.save();
      if (manip === 90) {
        c2.translate(0, w);
        c2.rotate(-Math.PI / 2);
      } else if (manip === 180) {
        c2.translate(w, h);
        c2.rotate(Math.PI);
      } else if (manip === 270) {
        c2.translate(h, 0);
        c2.rotate(Math.PI / 2);
      }
      c2.drawImage(this.source, 0, 0);
      c2.restore();
      cached = { canvas: cv, width: cv.width, height: cv.height };
      this._rotCache.set(manip, cached);
      return cached;
    }
    getWidth() { return this.width; }
    getHeight() { return this.height; }
  }

  class Graphics {
    constructor(ctx, w, h) {
      this.ctx = ctx; this.w = w; this.h = h;
      this._color = -1; this._cssColor = '#000000';
      this._font = new Font(0, 0, 0);
      this._clipped = false;
      this._cx = 0; this._cy = 0; this._cw = w; this._ch = h;
      this.ctx.imageSmoothingEnabled = false;
      this.setColor(0);
    }
    _resetClip() {
      if (this._clipped) {
        this.ctx.restore();
        this._clipped = false;
        this._cx = 0; this._cy = 0; this._cw = this.w; this._ch = this.h;
        this.ctx.imageSmoothingEnabled = false;
        this.ctx.fillStyle = this._cssColor;
        this.ctx.strokeStyle = this._cssColor;
      }
    }
    getClipX() { return this._cx; }
    getClipY() { return this._cy; }
    getClipWidth() { return this._cw; }
    getClipHeight() { return this._ch; }
    setClip(x, y, w, h) {
      const ix = x | 0, iy = y | 0, iw = Math.max(0, w | 0), ih = Math.max(0, h | 0);
      if (ix <= 0 && iy <= 0 && ix + iw >= this.w && iy + ih >= this.h) {
        this._resetClip();
        this._cx = ix; this._cy = iy; this._cw = iw; this._ch = ih;
        return;
      }
      if (this._clipped && ix === this._cx && iy === this._cy && iw === this._cw && ih === this._ch) return;
      this._resetClip();
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.rect(ix, iy, iw, ih);
      this.ctx.clip();
      this.ctx.imageSmoothingEnabled = false;
      this.ctx.fillStyle = this._cssColor;
      this.ctx.strokeStyle = this._cssColor;
      this._clipped = true;
      this._cx = ix; this._cy = iy; this._cw = iw; this._ch = ih;
    }
    clipRect(x, y, w, h) {
      const nx = Math.max(this._cx, x | 0);
      const ny = Math.max(this._cy, y | 0);
      const nx2 = Math.min(this._cx + this._cw, (x | 0) + Math.max(0, w | 0));
      const ny2 = Math.min(this._cy + this._ch, (y | 0) + Math.max(0, h | 0));
      this.setClip(nx, ny, Math.max(0, nx2 - nx), Math.max(0, ny2 - ny));
    }
    setFont(f) { if (f) this._font = f; }
    setColor(rgb) {
      const c = rgb & 0xffffff;
      if (c === this._color) return;
      this._color = c;
      this._cssColor = '#' + c.toString(16).padStart(6, '0');
      this.ctx.fillStyle = this._cssColor;
      this.ctx.strokeStyle = this._cssColor;
    }
    fillRect(x, y, w, h) { this.ctx.fillStyle = this._cssColor; this.ctx.fillRect(x | 0, y | 0, w | 0, h | 0); }
    drawRect(x, y, w, h) {
      this.ctx.strokeStyle = this._cssColor; this.ctx.lineWidth = 1;
      this.ctx.strokeRect((x | 0) + 0.5, (y | 0) + 0.5, w | 0, h | 0);
    }
    _roundRectPath(x, y, w, h, rx, ry) {
      const r = Math.max(0, Math.min(rx / 2, ry / 2, w / 2, h / 2));
      this.ctx.beginPath();
      this.ctx.moveTo(x + r, y);
      this.ctx.lineTo(x + w - r, y);
      this.ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      this.ctx.lineTo(x + w, y + h - r);
      this.ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      this.ctx.lineTo(x + r, y + h);
      this.ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      this.ctx.lineTo(x, y + r);
      this.ctx.quadraticCurveTo(x, y, x + r, y);
      this.ctx.closePath();
    }
    fillRoundRect(x, y, w, h, aw, ah) {
      this.ctx.fillStyle = this._cssColor;
      this._roundRectPath(x | 0, y | 0, w | 0, h | 0, aw | 0, ah | 0);
      this.ctx.fill();
    }
    drawRoundRect(x, y, w, h, aw, ah) {
      this.ctx.strokeStyle = this._cssColor; this.ctx.lineWidth = 1;
      this._roundRectPath((x | 0) + 0.5, (y | 0) + 0.5, w | 0, h | 0, aw | 0, ah | 0);
      this.ctx.stroke();
    }
    drawLine(x1, y1, x2, y2) {
      this.ctx.strokeStyle = this._cssColor; this.ctx.lineWidth = 1;
      this.ctx.beginPath();
      this.ctx.moveTo((x1 | 0) + 0.5, (y1 | 0) + 0.5);
      this.ctx.lineTo((x2 | 0) + 0.5, (y2 | 0) + 0.5);
      this.ctx.stroke();
    }
    drawImage(img, x, y, anchor) {
      if (!img || !img.source) return;
      let dx = x | 0, dy = y | 0;
      if (anchor & 1) dx -= (img.width >> 1);
      else if (anchor & 8) dx -= img.width;
      if (anchor & 2) dy -= (img.height >> 1);
      else if (anchor & 32) dy -= img.height;
      this.ctx.imageSmoothingEnabled = false;
      this.ctx.drawImage(img.source, dx, dy);
    }
    drawString(str, x, y, anchor) {
      if (str == null) return;
      this.ctx.fillStyle = this._cssColor;
      this.ctx.font = this._font ? this._font.css : '11px Tahoma, Arial, sans-serif';
      this.ctx.textAlign = (anchor & 1) ? 'center' : (anchor & 8) ? 'right' : 'left';
      if (anchor & 32) this.ctx.textBaseline = 'bottom';
      else if (anchor & 2) this.ctx.textBaseline = 'middle';
      else this.ctx.textBaseline = 'top';
      this.ctx.fillText(String(str), x | 0, y | 0);
    }
    endFrame() { this._resetClip(); }
  }

  // Nokia UI DirectUtils / DirectGraphics
  class DirectGraphics {
    constructor(g) { this._g = g; }
    drawImage(img, x, y, anchor, manipulation) {
      if (!img || !img.source) return;
      if (!manipulation || manipulation === 0) {
        this._g.drawImage(img, x, y, anchor);
        return;
      }
      const rot = img.getRotated(manipulation);
      let dx = x | 0, dy = y | 0;
      if (anchor & 1) dx -= (rot.width >> 1);
      else if (anchor & 8) dx -= rot.width;
      if (anchor & 2) dy -= (rot.height >> 1);
      else if (anchor & 32) dy -= rot.height;
      this._g.ctx.imageSmoothingEnabled = false;
      this._g.ctx.drawImage(rot.canvas, dx, dy);
    }
  }
  const DirectUtils = {
    getDirectGraphics(g) { return new DirectGraphics(g); }
  };

  // ---- Scheduler (Configurable Target FPS: 18 / 30 / 60 / 120 / Monitor Hz + Telemetry) ----
  const Scheduler = {
    canvasEl: null, graphics: null, currentCanvas: null, mainRunnable: null,
    speedMultiplier: 1.0, targetFps: 18, showFpsHud: false,
    fps: 0, avgFrameMs: 0,
    running: false, rafId: 0, lastTs: 0, accum: 0, simCarry: 0,
    _fpsCount: 0, _fpsTs: 0, _msAccum: 0, _msCount: 0,
    attachCanvas(el) {
      this.canvasEl = el;
      this.graphics = new Graphics(el.getContext('2d', { alpha: false }), el.width, el.height);
    },
    setTargetFps(fps) {
      const v = Number(fps);
      this.targetFps = (v === 0 || (v >= 10 && v <= 240)) ? v : 60;
      this.accum = 0;
      this.simCarry = 0;
    },
    stopAll() {
      this.running = false;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = 0; this.mainRunnable = null; this.currentCanvas = null;
    },
    startLoop() {
      if (this.running) return;
      this.running = true;
      this.lastTs = performance.now();
      this._fpsTs = this.lastTs;
      this._fpsCount = 0;
      this._msAccum = 0;
      this._msCount = 0;
      this.accum = 0;
      this.simCarry = 0;

      const runStep = (simDt) => {
        const t0 = performance.now();
        try { if (this.mainRunnable) this.mainRunnable.step(simDt); }
        catch (err) { console.error('[Gazila Error]', err); if (window.onGameError) window.onGameError(err); }
        const elapsed = performance.now() - t0;
        this._msAccum += elapsed;
        this._msCount++;
        this._fpsCount++;
      };

      const frame = (ts) => {
        if (!this.running) return;
        this.rafId = requestAnimationFrame(frame);
        let dt = ts - this.lastTs; this.lastTs = ts;
        if (dt > 180) dt = 180;
        if (dt < 0) dt = 0;

        if (this.targetFps === 0) {
          // Auto / Monitor Hz mode (minimum 8ms physics quantum for fixed-point shift safety)
          this.simCarry += dt * this.speedMultiplier;
          if (this.simCarry >= 8) {
            const intDt = Math.min(110, Math.floor(this.simCarry));
            this.simCarry -= intDt;
            runStep(intDt);
          }
        } else {
          const baseStep = 1000 / this.targetFps; // e.g. 55.5ms @ 18fps, 16.67ms @ 60fps, 8.33ms @ 120fps
          const wallStep = baseStep / this.speedMultiplier;
          this.accum += dt;
          let steps = 0;
          const maxSteps = this.targetFps >= 90 ? 5 : 3;
          while (this.accum >= wallStep && steps < maxSteps) {
            this.accum -= wallStep;
            steps++;
            this.simCarry += baseStep;
            const intDt = Math.max(8, Math.floor(this.simCarry));
            this.simCarry -= intDt;
            runStep(intDt);
          }
          if (this.accum > wallStep * maxSteps) this.accum = 0;
        }

        if (ts - this._fpsTs >= 500) {
          const span = (ts - this._fpsTs) / 1000;
          this.fps = Math.round(this._fpsCount / span);
          this.avgFrameMs = this._msCount > 0 ? +(this._msAccum / this._msCount).toFixed(2) : 0;
          this._fpsCount = 0;
          this._msAccum = 0;
          this._msCount = 0;
          this._fpsTs = ts;
          if (typeof window.onFpsUpdate === 'function') {
            window.onFpsUpdate(this.fps, this.avgFrameMs);
          }
        }
      };
      this.rafId = requestAnimationFrame(frame);
    }
  };

  class Canvas {
    repaint() {
      if (Scheduler.graphics && typeof this.paint === 'function') {
        this.paint(Scheduler.graphics);
        Scheduler.graphics.endFrame();
      }
    }
    serviceRepaints() {}
  }

  class Display {
    static getDisplay() { return new Display(); }
    setCurrent(cv) { if (cv instanceof Canvas) Scheduler.currentCanvas = cv; }
  }

  class MIDlet {
    getAppProperty(k) { return VFS.manifest[k] || null; }
    notifyDestroyed() { Scheduler.stopAll(); if (window.onGameExit) window.onGameExit(); }
  }

  class Thread {
    constructor(r) { this._r = r || this; }
    start() {
      if (this._r && typeof this._r.step === 'function') {
        Scheduler.mainRunnable = this._r;
        Scheduler.startLoop();
      }
    }
  }

  return {
    idiv, makeArray, bytesToString, charsToString, stringToChars, equals: jEq,
    parseInt: parseIntStrict, matchExc, ClassRef, Runtime,
    Exception, IOException, EOFException, NullPointerException,
    StringBuffer, Vector, Random,
    ByteArrayInputStream, ByteArrayOutputStream, DataInputStream, DataOutputStream,
    VFS, RecordStore, Font, Image: JImage, Graphics, DirectUtils, DirectGraphics,
    Canvas, Display, MIDlet, Thread, Scheduler
  };
})();
