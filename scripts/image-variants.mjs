// Downloads, full-size links and draft assets keep using the originals.
import sharp from 'sharp';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export async function imageVariants(portfolio, output) {
  const covers = new Set(portfolio.sections.flatMap(s => s.entries.flatMap(e => e.image.map(i => i.media))));
  const photos = new Set();
  function findPhotos(blocks) {
    for (const block of blocks) {
      if (block.layout === 'photos') block.images.forEach(i => photos.add(i.media));
      if (block.blocks) findPhotos(block.blocks);
    }
  }
  for (const entry of portfolio.sections.find(s => s.id === 'passions')?.entries || []) {
    for (const role of entry.roles) findPhotos(role.blocks);
  }
  const dir = 'assets/previews';
  await fs.mkdir(path.join(output, dir), {recursive:true});
  const result = new Map();
  // Limit concurrent decodes when building galleries on a laptop.
  const pending = portfolio.media.filter(m => m.src.endsWith('.webp'));
  async function worker() {
    while (pending.length) {
      const media = pending.pop();
      const widths = covers.has(media.id) ? [240,480,720] : [400,800];
      if (photos.has(media.id)) widths.unshift(160);
      const source = path.join(output,media.src);
      const {size} = await fs.stat(source);
      const candidates = [];
      for (const width of widths) {
        if (width >= media.width * .9) continue;
        const bytes = await sharp(source).resize({width}).webp({quality:86}).toBuffer();
        if (bytes.length >= size) continue;
        const hash = createHash('sha256').update(bytes).digest('hex').slice(0,20);
        const src = dir + '/' + hash + '.webp';
        await fs.writeFile(path.join(output,src), bytes);
        candidates.push(src + ' ' + width + 'w');
      }
      if (candidates.length) {
        candidates.push(media.src + ' ' + media.width + 'w');
        result.set(media.id, candidates.join(', '));
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return result;
}
