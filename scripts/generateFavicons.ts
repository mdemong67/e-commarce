import fs from 'fs';
import path from 'path';

async function generateFavicons() {
  const sourcePath = path.join(process.cwd(), 'public', 'favicon.png');
  const publicDir = path.join(process.cwd(), 'public');

  if (!fs.existsSync(sourcePath)) {
    console.warn('⚠️ Source favicon not found at:', sourcePath);
    return;
  }

  let sharp: any;
  let pngToIco: any;

  try {
    const sharpModule = await import('sharp');
    sharp = sharpModule.default || sharpModule;
    const icoModule = await import('png-to-ico');
    pngToIco = icoModule.default || icoModule;
  } catch {
    console.log('ℹ️ Favicon generator: sharp or png-to-ico is not installed. Using pre-generated static favicons from public/.');
    return;
  }

  console.log('🔄 Generating Google-compliant Favicons and App Icons...');

  const sizes = [
    { name: 'favicon-16x16.png', size: 16 },
    { name: 'favicon-32x32.png', size: 32 },
    { name: 'favicon-48x48.png', size: 48 },
    { name: 'favicon-96x96.png', size: 96 },
    { name: 'favicon-144x144.png', size: 144 },
    { name: 'favicon-192x192.png', size: 192 },
    { name: 'favicon-512x512.png', size: 512 },
    { name: 'apple-touch-icon.png', size: 180 },
  ];

  for (const item of sizes) {
    const outputPath = path.join(publicDir, item.name);
    await sharp(sourcePath)
      .resize(item.size, item.size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toFile(outputPath);
    console.log(`✅ Generated: ${item.name} (${item.size}x${item.size})`);
  }

  // Generate multi-size favicon.ico (16, 32, 48)
  try {
    const icoBuf = await pngToIco([
      path.join(publicDir, 'favicon-16x16.png'),
      path.join(publicDir, 'favicon-32x32.png'),
      path.join(publicDir, 'favicon-48x48.png'),
    ]);
    fs.writeFileSync(path.join(publicDir, 'favicon.ico'), icoBuf);
    console.log('✅ Generated: favicon.ico (multi-size: 16x16, 32x32, 48x48)');
  } catch (icoErr) {
    console.warn('⚠️ Fallback for favicon.ico:', icoErr);
  }

  console.log('🎉 All Favicons successfully generated according to Google Search specifications!');
}

generateFavicons().catch((err) => {
  console.warn('⚠️ Favicon generation skipped:', err?.message || err);
});
