import { defaultMascot, mascotIds } from '../shared/avatars.js';
import { AppError } from './domain.js';

const maxBytes = 512 * 1024;
const maxEdge = 512;
export const avatarRequestLimit = Math.ceil(maxBytes / 3) * 4 + 256;

export function avatarData(id, row) {
  return {
    mascot: row?.mascot || defaultMascot(id),
    photoUrl: row?.mime ? '/api/avatars/' + encodeURIComponent(id) + '?v=' + row.revision : null,
  };
}

function pngSize(bytes) {
  const header = Buffer.from('89504e470d0a1a0a', 'hex');
  if (
    bytes.length < 45 ||
    !bytes.subarray(0, 8).equals(header) ||
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString('ascii', 12, 16) !== 'IHDR'
  )
    return;
  let hasImage = false;
  for (let at = 33; at + 12 <= bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    const kind = bytes.toString('ascii', at + 4, at + 8);
    at += length + 12;
    if (at > bytes.length || kind === 'acTL') return;
    if (kind === 'IDAT' && length) hasImage = true;
    if (kind === 'IEND')
      return hasImage && !length && at === bytes.length
        ? [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
        : undefined;
  }
}

function jpegSize(bytes) {
  if (
    bytes.length < 16 ||
    bytes.readUInt16BE() !== 0xffd8 ||
    bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
  )
    return;
  let size;
  for (let at = 2; at + 4 <= bytes.length; ) {
    if (bytes[at++] !== 0xff) return;
    while (bytes[at] === 0xff) at++;
    if (at + 3 > bytes.length) return;
    const marker = bytes[at++];
    const length = bytes.readUInt16BE(at);
    if (length < 2 || at + length > bytes.length) return;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (size || ![0xc0, 0xc1, 0xc2].includes(marker) || length < 8) return;
      size = [bytes.readUInt16BE(at + 5), bytes.readUInt16BE(at + 3)];
    }
    if (marker === 0xda) return size;
    at += length;
  }
}

function webpSize(bytes) {
  if (
    bytes.length < 25 ||
    bytes.toString('ascii', 0, 4) !== 'RIFF' ||
    bytes.readUInt32LE(4) !== bytes.length - 8 ||
    bytes.toString('ascii', 8, 12) !== 'WEBP'
  )
    return;
  let frame;
  let canvas;
  let at = 12;
  while (at + 8 <= bytes.length) {
    const kind = bytes.toString('ascii', at, at + 4);
    const length = bytes.readUInt32LE(at + 4);
    const data = at + 8;
    at = data + length + (length % 2);
    if (at > bytes.length || kind === 'ANIM' || kind === 'ANMF') return;
    if (kind === 'VP8X') {
      if (length !== 10 || canvas || frame || bytes[data] & 2) return;
      canvas = [bytes.readUIntLE(data + 4, 3) + 1, bytes.readUIntLE(data + 7, 3) + 1];
    }
    if (kind === 'VP8L') {
      if (frame || length < 5 || bytes[data] !== 0x2f) return;
      const bits = bytes.readUInt32LE(data + 1);
      frame = [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
    if (kind === 'VP8 ') {
      if (
        frame ||
        length < 10 ||
        bytes[data] & 1 ||
        bytes.subarray(data + 3, data + 6).toString('hex') !== '9d012a'
      )
        return;
      frame = [bytes.readUInt16LE(data + 6) & 0x3fff, bytes.readUInt16LE(data + 8) & 0x3fff];
    }
  }
  if (at === bytes.length && frame && (!canvas || frame.every((edge, i) => edge === canvas[i])))
    return frame;
}

function parsePhoto(value) {
  if (typeof value !== 'string') throw new AppError('Pilih foto JPG, PNG, atau WebP.');
  const match = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (match?.[0] !== value) throw new AppError('Pilih foto JPG, PNG, atau WebP.');
  const [, mime, format, encoded] = match;
  const photo = Buffer.from(encoded, 'base64');
  if (photo.length > maxBytes) throw new AppError('Ukuran foto maksimal 512 KB.', 413);
  if (photo.toString('base64') !== encoded) throw new AppError('Format foto tidak valid.');
  const size = { jpeg: jpegSize, png: pngSize, webp: webpSize }[format](photo);
  if (!size || size.some((edge) => edge < 1 || edge > maxEdge))
    throw new AppError('Foto tidak valid atau melebihi 512 × 512 piksel.');
  return { mime, photo };
}

export function saveAvatar(db, id, input) {
  const keys = Object.keys(input);
  if (keys.length !== 1 || !['mascot', 'photo'].includes(keys[0]))
    throw new AppError('Pilih satu maskot atau satu foto profil.');
  let avatar;
  if (keys[0] === 'mascot') {
    if (!mascotIds.includes(input.mascot)) throw new AppError('Maskot tidak tersedia.');
    avatar = { mascot: input.mascot, mime: null, photo: null };
  } else {
    avatar = { mascot: defaultMascot(id), ...parsePhoto(input.photo) };
  }
  const row = db
    .prepare(
      `INSERT INTO user_avatars (user_id,mascot,mime,photo) VALUES (?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET
        mascot=CASE WHEN excluded.mime IS NULL THEN excluded.mascot ELSE user_avatars.mascot END,
        mime=excluded.mime,
        photo=excluded.photo,
        revision=user_avatars.revision+1
      RETURNING mascot,mime,revision`,
    )
    .get(id, avatar.mascot, avatar.mime, avatar.photo);
  return avatarData(id, row);
}
