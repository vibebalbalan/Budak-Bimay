const maxFileSize = 24 * 1024 * 1024;
const maxPhotoSize = 512 * 1024;
const acceptedTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Foto tidak bisa dibuka. Coba pilih foto lain.'));
    image.src = url;
  });
}

export async function prepareAvatarPhoto(file) {
  const supported = file.type
    ? acceptedTypes.has(file.type)
    : /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
  if (!supported) throw new Error('Pilih foto JPG, PNG, WebP, HEIC, atau HEIF.');
  if (file.size > maxFileSize) throw new Error('Ukuran foto maksimal 24 MB.');

  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const crop = Math.min(image.naturalHeight, image.naturalWidth);
    const size = Math.min(crop, 512);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!size || !context) throw new Error('Foto tidak bisa diproses di browser ini.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, size, size);
    context.drawImage(
      image,
      (image.naturalWidth - crop) / 2,
      (image.naturalHeight - crop) / 2,
      crop,
      crop,
      0,
      0,
      size,
      size,
    );
    for (const quality of [0.88, 0.75, 0.6]) {
      const photo = canvas.toDataURL('image/jpeg', quality);
      const payloadLength = photo.length - 'data:image/jpeg;base64,'.length;
      if (photo.startsWith('data:image/jpeg;base64,') && payloadLength * 0.75 <= maxPhotoSize) {
        return photo;
      }
    }
    throw new Error('Foto tidak bisa diperkecil. Coba pilih foto lain.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
