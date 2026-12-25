const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

async function main() {
  const iconSvg = fs.readFileSync(path.join(__dirname, 'public/icon.svg'));
  const maskableSvg = fs.readFileSync(path.join(__dirname, 'public/icon-maskable.svg'));

  // 1. Render PWA & Apple icons
  await sharp(iconSvg).resize(512, 512).png().toFile(path.join(__dirname, 'public/pwa-512x512.png'));
  await sharp(iconSvg).resize(192, 192).png().toFile(path.join(__dirname, 'public/pwa-192x192.png'));
  await sharp(iconSvg).resize(180, 180).png().toFile(path.join(__dirname, 'public/apple-touch-icon.png'));
  await sharp(maskableSvg).resize(512, 512).png().toFile(path.join(__dirname, 'public/pwa-maskable-512x512.png'));
  console.log('Rendered web PNG icons successfully.');

  // 2. Render Windows ICO frames (16, 20, 24, 32, 40, 48, 64, 128, 256)
  const icoSizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
  const pngBuffers = [];
  for (const sz of icoSizes) {
    const buf = await sharp(iconSvg).resize(sz, sz).png().toBuffer();
    pngBuffers.push({ size: sz, buffer: buf });
    console.log(`Rendered ICO frame ${sz}x${sz}: ${buf.length} bytes`);
  }

  // Build .ico container file
  const count = pngBuffers.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 1); // ICO type
  header.writeUInt16LE(count, 4); // Number of images

  let offset = 6 + 16 * count;
  const entries = [];
  for (const item of pngBuffers) {
    const entry = Buffer.alloc(16);
    const w = item.size >= 256 ? 0 : item.size;
    const h = item.size >= 256 ? 0 : item.size;
    entry.writeUInt8(w, 0);
    entry.writeUInt8(h, 1);
    entry.writeUInt8(0, 2); // Color palette
    entry.writeUInt8(0, 3); // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(item.buffer.length, 8); // Size of image data
    entry.writeUInt32LE(offset, 12); // Offset of image data
    entries.push(entry);
    offset += item.buffer.length;
  }

  const icoBuffer = Buffer.concat([header, Buffer.concat(entries), Buffer.concat(pngBuffers.map(i => i.buffer))]);
  fs.writeFileSync(path.join(__dirname, 'windows/WebBooks.ico'), icoBuffer);
  console.log('Windows WebBooks.ico generated successfully, size:', icoBuffer.length, 'bytes');
}

main().catch(err => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
