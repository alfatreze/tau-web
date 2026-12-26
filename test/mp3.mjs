/* a tiny real MP3: an ID3 tag and silent MPEG-1 layer 3 frames */
export function mp3(title, artist = 'Ada', album = 'Copper', seed = 0) {
  const f = (id, t) => { const b = Buffer.from('\0' + t, 'latin1'), h = Buffer.alloc(10); h.write(id); h.writeUInt32BE(b.length, 4); return Buffer.concat([h, b]); }, body = Buffer.concat([f('TIT2', title), f('TPE1', artist), f('TALB', album)]), h = Buffer.from([73, 68, 51, 3, 0, 0, 0, 0, body.length >> 7, body.length & 127]);
  const frame = Buffer.alloc(417); frame.set([0xff, 0xfb, 0x90, 0x64]); frame[416] = seed; return Buffer.concat([h, body, ...Array(40).fill(frame)]);
}
