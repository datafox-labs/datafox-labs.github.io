#!/usr/bin/env node
// Image maintenance for the site. Run with `npm run images` (or `npm run images -- --dry-run`).
//
// 1. Social preview images: builds 1200x630 JPEGs (the size and format every
//    link-preview service supports) in src/assets/images/og/ from the sources
//    listed in OG_IMAGES below. Add an entry when a page needs a new preview.
// 2. Lossless compression: recompresses every PNG/WebP/JPEG under
//    src/assets/images without changing a single pixel, and strips metadata.
//    A file is only replaced when the result is smaller.
//
// Options:
//   --dry-run   report what would change, write nothing
//   --skip-og   only run the lossless compression step

import { readdir, readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const IMAGES = path.join(ROOT, "src/assets/images");
const OG_DIR = path.join(IMAGES, "og");
const DRY = process.argv.includes("--dry-run");
const SKIP_OG = process.argv.includes("--skip-og");

// Preview image name (og/<name>.jpg) -> source image under src/assets/images,
// or [source, crop position] when the default "attention" crop cuts off
// something important (positions: "top", "bottom", "left", "right", "centre", ...).
// App pages use og/<app slug>.jpg, so keep these in step with _data/apps.json.
const OG_IMAGES = {
  default: "og-image.webp",
  about: ["about_us.webp", "top"],
  "messaging-for-viber": "messaging-for-viber.webp",
  "messaging-for-telegram": "messaging-for-telegram.webp",
  "csat-opt-out": "csat-opt-out.webp",
  "ticket-deleter": "ticket-deleter.webp",
};
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const OG_QUALITY = 82; // visually lossless for illustrations; keeps files small

const run = promisify(execFile);
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

async function buildOgImages() {
  console.log(`\nSocial preview images (${OG_WIDTH}x${OG_HEIGHT} JPEG) -> ${path.relative(ROOT, OG_DIR)}`);
  if (!DRY) await mkdir(OG_DIR, { recursive: true });
  for (const [name, entry] of Object.entries(OG_IMAGES)) {
    const [src, position = "attention"] = [].concat(entry);
    const input = path.join(IMAGES, src);
    const output = path.join(OG_DIR, `${name}.jpg`);
    const buf = await sharp(input)
      .resize(OG_WIDTH, OG_HEIGHT, { fit: "cover", position })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: OG_QUALITY, mozjpeg: true, progressive: true })
      .toBuffer();
    if (!DRY) await writeFile(output, buf);
    console.log(`  ${name}.jpg  ${kb(buf.length)}  (from ${src})`);
  }
}

// Lossless re-encode. Returns the smaller buffer, or null if nothing smaller was found.
async function losslessVersion(file, original) {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".png") {
    return sharp(original).png({ compressionLevel: 9, effort: 10, adaptiveFiltering: true, palette: false }).toBuffer();
  }
  if (ext === ".webp") {
    // Only a lossless source can be re-encoded losslessly; re-encoding a lossy
    // WebP as lossless would make it larger, so those are left as they are.
    const { isLossless } = await webpInfo(original);
    return isLossless ? sharp(original).webp({ lossless: true, effort: 6 }).toBuffer() : null;
  }
  if (ext === ".jpg" || ext === ".jpeg") {
    // jpegtran optimises Huffman tables losslessly; skipped if it isn't installed.
    try {
      const { stdout } = await run("jpegtran", ["-copy", "none", "-optimize", "-progressive", file], {
        encoding: "buffer", maxBuffer: 64 * 1024 * 1024,
      });
      return stdout;
    } catch {
      return null;
    }
  }
  return null;
}

// A WebP is lossless when its first chunk after the header is VP8L (simple format)
// or, for the extended format, when a VP8L chunk appears before any VP8 chunk.
async function webpInfo(buf) {
  const s = buf.toString("latin1");
  const l = s.indexOf("VP8L"), v = s.indexOf("VP8 ");
  return { isLossless: l !== -1 && (v === -1 || l < v) };
}

async function compressAll() {
  console.log(`\nLossless compression of ${path.relative(ROOT, IMAGES)}${DRY ? " (dry run)" : ""}`);
  let before = 0, after = 0, changed = 0;
  for await (const file of walk(IMAGES)) {
    if (!/\.(png|webp|jpe?g)$/i.test(file)) continue;
    const original = await readFile(file);
    let smaller = null;
    try {
      smaller = await losslessVersion(file, original);
    } catch (err) {
      console.warn(`  ! ${path.relative(IMAGES, file)}: ${err.message}`);
    }
    before += original.length;
    if (smaller && smaller.length < original.length) {
      after += smaller.length;
      changed++;
      if (!DRY) await writeFile(file, smaller);
      console.log(`  ${path.relative(IMAGES, file)}  ${kb(original.length)} -> ${kb(smaller.length)}`);
    } else {
      after += original.length;
    }
  }
  const saved = before - after;
  console.log(`  ${changed} file(s) smaller; saved ${kb(saved)} (${before ? ((saved / before) * 100).toFixed(1) : 0}%)`);
}

await stat(IMAGES);
if (!SKIP_OG) await buildOgImages();
await compressAll();
