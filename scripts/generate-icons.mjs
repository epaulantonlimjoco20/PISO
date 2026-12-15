import { readFile, writeFile, mkdir } from 'node:fs/promises';
import sharp from 'sharp';
const icon = await readFile('public/icon.svg', 'utf8');
const maskable = icon.replace('rx="16"', 'rx="0"');
await mkdir('public/icons', { recursive: true });
for (const [name, size, svg] of [['piso-192',192,icon],['piso-512',512,icon],['piso-maskable-512',512,maskable],['apple-touch-icon',180,maskable]]) {
  await writeFile(`public/icons/${name}.png`, await sharp(Buffer.from(svg)).resize(size,size).png().toBuffer());
}
console.log('Created 192px, 512px, maskable, and Apple icons from the existing PISO vector.');
