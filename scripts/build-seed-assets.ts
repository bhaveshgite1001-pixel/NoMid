import fs from 'node:fs/promises';
import path from 'node:path';
import { processDishImage } from '../src/lib/images/server-process';
import { BENGALURU_SEED_DISHES } from '../src/data/bengaluru-seed';

const ARTIFACT_DIR =
  '/Users/tusharpatil/.gemini/antigravity/brain/37d579a8-1db5-4cf9-a9ea-5d54b6feb02b';

const PUBLIC_ROOT = path.resolve(process.cwd(), 'public/dishes');
const FULL_DIR = path.join(PUBLIC_ROOT, 'full');
const THUMB_DIR = path.join(PUBLIC_ROOT, 'thumb');
const OG_DIR = path.join(PUBLIC_ROOT, 'og');

// Maps logical dish photo keys -> filename prefixes in ARTIFACT_DIR (with best-match fallbacks)
const KEY_TO_PREFIX: Record<string, string[]> = {
  dosa: ['benne_masala_dosa'],
  idli: ['thatte_idli', 'ghee_podi_idli', 'podi_idli', 'bengaluru_chow_chow_bath'],
  'chow-bath': ['bengaluru_chow_chow_bath', 'chow_chow'],
  coffee: ['filter_coffee'],
  bbb: ['bisi_bele_bath'],
  vada: ['medu_vada'],
  buns: ['mangalore_buns'],
  biryani: ['donne_biryani'],
  puliyogare: ['puliyogare'],
  holige: ['kayi_holige', 'holige'],
  'akki-rotti': ['akki_rotti', 'benne_masala_dosa'],
  'masala-puri': ['masala_puri'],
  'egg-puff': ['egg_puff'],
  'mysore-pak': ['mysore_pak', 'kayi_holige'],
  kebab: ['seekh_kebab', 'kebab', 'donne_biryani'],
  nippat: ['nippat', 'khara_bun', 'masala_puri'],
};

async function main() {
  await fs.mkdir(FULL_DIR, { recursive: true });
  await fs.mkdir(THUMB_DIR, { recursive: true });
  await fs.mkdir(OG_DIR, { recursive: true });

  const files = (await fs.readdir(ARTIFACT_DIR)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
  const blurhashMap: Record<string, string> = {};

  for (const [key, prefixes] of Object.entries(KEY_TO_PREFIX)) {
    let match: string | undefined;
    for (const prefix of prefixes) {
      match = files.find((f) => f.toLowerCase().includes(prefix));
      if (match) break;
    }
    if (!match) {
      console.warn(`[skip] No artifact image found yet for key "${key}"`);
      continue;
    }

    const raw = await fs.readFile(path.join(ARTIFACT_DIR, match));
    const processed = await processDishImage(raw);

    await fs.writeFile(path.join(FULL_DIR, `${key}.webp`), processed.fullWebp);
    await fs.writeFile(path.join(THUMB_DIR, `${key}.webp`), processed.thumbWebp);
    await fs.writeFile(path.join(OG_DIR, `${key}.jpg`), processed.ogJpeg);

    blurhashMap[key] = processed.blurhash;

    console.log(
      `[ok] ${key.padEnd(14)} full=${(processed.fullWebp.length / 1024).toFixed(1)}KB  thumb=${(
        processed.thumbWebp.length / 1024
      ).toFixed(1)}KB  og=${(processed.ogJpeg.length / 1024).toFixed(1)}KB  blur=${processed.blurhash}`
    );
  }

  await fs.writeFile(
    path.resolve(process.cwd(), 'src/data/generated-blurhashes.json'),
    JSON.stringify(blurhashMap, null, 2) + '\n'
  );

  // Also emit Supabase starter_city.sql using exact PRD schema
  const sqlLines = [
    '-- NoMid: Curated Bengaluru starter seed (42 iconic single-dish spots)',
    '-- Replace /dishes/... URLs with your Supabase Storage public URLs after uploading public/dishes/.',
    '',
  ];

  for (const dish of BENGALURU_SEED_DISHES) {
    const esc = (s: string | null) => (s === null ? 'NULL' : `'${s.replace(/'/g, "''")}'`);
    sqlLines.push(
      `INSERT INTO dishes (slug, dish_name, place_name, area, city, dietary, description, best_time, location, lat, lng, photo_url, thumb_url, og_image_url, blurhash, credit_handle, status)` +
        ` VALUES (${esc(dish.slug)}, ${esc(dish.dish_name)}, ${esc(dish.place_name)}, ${esc(dish.area)}, ${esc(dish.city)}, '${dish.dietary}', ${esc(dish.description)}, ${esc(dish.best_time)}, ST_SetSRID(ST_MakePoint(${dish.lng}, ${dish.lat}), 4326)::geography, ${dish.lat}, ${dish.lng}, ${esc(dish.photo_url)}, ${esc(dish.thumb_url)}, ${esc(dish.og_image_url)}, ${esc(dish.blurhash)}, ${esc(dish.credit_handle)}, 'approved')` +
        ` ON CONFLICT (slug) DO NOTHING;`
    );
  }

  await fs.mkdir(path.resolve(process.cwd(), 'supabase/seed'), { recursive: true });
  await fs.writeFile(
    path.resolve(process.cwd(), 'supabase/seed/starter_city.sql'),
    sqlLines.join('\n') + '\n'
  );

  console.log(`\nGenerated ${Object.keys(blurhashMap).length} image sets and supabase/seed/starter_city.sql`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
