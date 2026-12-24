const limit = 4 * 1024 * 1024;
const required = ['meter.json', 'meter.bin', 'README.md', 'LICENSE'];

// Inspect the standard ZIP directory without extracting or executing any data.
export async function checkMeterArchive(file) {
  if (!/\.tmeter$/i.test(file.name)) throw new Error('Choose a .tmeter package.');
  if (file.size > limit) throw new Error('A .tmeter package must fit within 4 MiB.');
  const zip = new DataView(await file.arrayBuffer());
  const u16 = offset => zip.getUint16(offset, true);
  const u32 = offset => zip.getUint32(offset, true);
  const invalid = () => new Error('The package does not have a supported ZIP directory.');

  let end = zip.byteLength - 22;
  const earliest = Math.max(0, end - 65535);
  while (end >= earliest && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== zip.byteLength)) end--;
  if (end < earliest || u16(end + 4) || u16(end + 6) || u16(end + 8) !== u16(end + 10)) throw invalid();

  let offset = u32(end + 16);
  if (offset + u32(end + 12) !== end) throw invalid();
  const names = new Set();
  const decoder = new TextDecoder();
  let declared = 0;
  const count = u16(end + 10);
  for (let entry = 0; entry < count; entry++) {
    if (offset + 46 > end || u32(offset) !== 0x02014b50 || u16(offset + 34)) throw invalid();
    const nameLength = u16(offset + 28);
    const next = offset + 46 + nameLength + u16(offset + 30) + u16(offset + 32);
    if (next > end || (u16(offset + 8) & 1)) throw invalid();
    const name = decoder.decode(new Uint8Array(zip.buffer, offset + 46, nameLength));
    const path = name.endsWith('/') ? name.slice(0, -1) : name;
    if (/[\\\x00]/.test(path) || /^[a-z]:/i.test(path) || path.split('/').some(part => !part || part === '..')) {
      throw new Error('Every entry must use a safe relative path.');
    }
    if (names.has(name)) throw new Error('The package contains duplicate entries.');
    names.add(name);
    declared += u32(offset + 24);
    if (declared > limit) throw new Error('The contents of a .tmeter package must fit within 4 MiB.');
    offset = next;
  }
  if (offset !== end) throw invalid();
  const missing = required.filter(name => !names.has(name));
  if (missing.length) throw new Error(`Missing package files: ${missing.join(', ')}.`);
}
