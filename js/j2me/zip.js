// Zero-dependency ZIP/JAR Key Extractor & Verifier for Revival 2
window.JarReader = (function () {
  async function inflateRaw(compressed) {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compressed);
    writer.close();
    const chunks = [];
    const reader = ds.readable.getReader();
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) { out.set(c, offset); offset += c.byteLength; }
    return out;
  }

  function fallbackHashHex(bytes) {
    let h1 = 0x811c9dc5n, h2 = 0xcbf29ce484222325n;
    const prime = 0x100000001b3n;
    const step = Math.max(1, Math.floor(bytes.length / 65536));
    for (let i = 0; i < bytes.length; i += step) {
      h2 = BigInt.asUintN(64, (h2 ^ BigInt(bytes[i])) * prime);
      h1 = BigInt.asUintN(64, (h1 ^ BigInt(bytes[bytes.length - 1 - i])) * prime);
    }
    return h2.toString(16).padStart(16, '0') + h1.toString(16).padStart(16, '0');
  }

  async function computeKeyFingerprint(arrayBuffer) {
    try {
      if (window.crypto && window.crypto.subtle) {
        const digest = await window.crypto.subtle.digest('SHA-256', arrayBuffer);
        return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) {}
    return fallbackHashHex(new Uint8Array(arrayBuffer));
  }

  async function extract(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    let eocdPos = -1;
    const minPos = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minPos; i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocdPos = i; break; }
    }
    if (eocdPos < 0) throw new Error('Файл не является корректным JAR-архивом.');

    const totalEntries = view.getUint16(eocdPos + 10, true);
    const cdOffset = view.getUint32(eocdPos + 16, true);
    const decoder = new TextDecoder('utf-8');
    const files = new Map();
    const classEntries = new Set();

    let pos = cdOffset;
    for (let i = 0; i < totalEntries; i++) {
      if (view.getUint32(pos, true) !== 0x02014b50) break;
      const method = view.getUint16(pos + 10, true);
      const compSize = view.getUint32(pos + 20, true);
      const nameLen = view.getUint16(pos + 28, true);
      const extraLen = view.getUint16(pos + 30, true);
      const commentLen = view.getUint16(pos + 32, true);
      const localHeaderOffset = view.getUint32(pos + 42, true);
      const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
      pos += 46 + nameLen + extraLen + commentLen;

      const cleanName = name.replace(/^\/+/, '');
      if (cleanName.endsWith('/')) continue;
      if (cleanName.endsWith('.class')) { classEntries.add(cleanName); continue; }
      if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue;
      const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
      const rawSlice = bytes.subarray(dataStart, dataStart + compSize);
      const data = method === 0 ? new Uint8Array(rawSlice) : method === 8 ? await inflateRaw(rawSlice) : null;
      if (data) files.set(cleanName, data);
    }
    const fingerprint = await computeKeyFingerprint(arrayBuffer);
    return { files, classEntries, fingerprint, byteLength: bytes.length };
  }

  function verifyGazila03Key(extracted) {
    const { files, classEntries, fingerprint, byteLength } = extracted;
    const lowerMap = new Map();
    for (const [k, v] of files.entries()) lowerMap.set(k.toLowerCase(), v);

    const reqClasses = ['GMidlet.class','a.class','b.class','c.class','d.class','e.class','f.class','g.class','h.class','i.class','j.class','k.class','l.class','m.class','n.class'];
    const missingClasses = reqClasses.filter((c) => !classEntries.has(c));
    if (missingClasses.length > 0) {
      throw new Error(`Ключ отклонён: отсутствуют классы Газилы 03 (${missingClasses.join(', ')}).`);
    }

    const mfBytes = lowerMap.get('meta-inf/manifest.mf');
    if (!mfBytes) throw new Error('Ключ отклонён: отсутствует META-INF/MANIFEST.MF.');
    const mfText = new TextDecoder('utf-8').decode(mfBytes);
    const nameMatch = mfText.match(/^MIDlet-Name\s*:\s*(.+)$/mi);

    if (!lowerMap.has('lng')) throw new Error('Ключ повреждён: отсутствует файл локализации /lng.');

    const packSpecs = [['d0', 98457], ['d1', 12880], ['d2', 38212], ['d3', 3216]];
    for (const [pname, expectedLen] of packSpecs) {
      const pBytes = lowerMap.get(pname);
      if (!pBytes) throw new Error(`Ключ повреждён: отсутствует контейнер текстур /${pname}.`);
      if (pBytes.length !== expectedLen) {
        throw new Error(`Несовместимая сборка: /${pname} имеет размер ${pBytes.length} Б вместо ${expectedLen} Б (нужна версия 360×640).`);
      }
    }

    const missingLvls = [];
    for (let i = 0; i <= 8; i++) {
      if (!lowerMap.has('l' + i)) missingLvls.push('l' + i);
    }
    if (missingLvls.length > 0) {
      throw new Error(`Ключ повреждён: отсутствуют карты уровней (${missingLvls.join(', ')}).`);
    }

    let midiCount = 0;
    for (let i = 0; i <= 7; i++) {
      if (lowerMap.has('s' + i + '.mid')) midiCount++;
    }

    return {
      valid: true,
      midletName: nameMatch ? nameMatch[1].trim() : 'Газила 03 (360×640)',
      fingerprint,
      shortKey: fingerprint.slice(0, 8).toUpperCase() + '…' + fingerprint.slice(-6).toUpperCase(),
      fileCount: files.size,
      byteLength,
      midiCount
    };
  }

  return { extract, verifyGazila03Key };
})();
