// Builds the site for GitHub Pages into _site/: only what the app needs, and every
// script, stylesheet and font URL gets ?v=<hash of the files>. GitHub Pages caches
// for 10 minutes, so without it a visit right after a deploy could mix old and new
// modules. Same files, same hash: rebuilding without changes changes nothing.
//
//   node scripts/build-pages.mjs [outDir]

import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// What gets published. design/, tests/ and scripts/ stay out, and so do the
// prototype-only fonts.
export const FILES = [
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  'css/styles.css',
  'fonts/recursive-latin-full-normal.woff2',
  'fonts/LICENSE-recursive.txt',
];
export const DIRS = ['js', 'icons'];

// Every relative import or re-export in a module: from './x.js' → from './x.js?v=...'
export function versionImports(source, v) {
  return source.replace(/(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"?]+\.js)\2/g, `$1$2$3?v=${v}$2`);
}

// url(...) to local files in CSS (not data: or http)
export function versionCss(source, v) {
  return source.replace(/url\((['"]?)(?!data:|https?:|\/\/)([^'")?]+)\1\)/g, `url($1$2?v=${v}$1)`);
}

// href/src to local css, js and fonts in the page
export function versionHtml(source, v) {
  return source.replace(/\b(href|src)="((?:css|js|fonts)\/[^"?]+)"/g, `$1="$2?v=${v}"`);
}

// The page tells the app it's the live site: only here does the service worker start, and visits get counted.
export function markBuilt(html) {
  return html.replace(/<html\b([^>]*)>/, '<html$1 data-live="on">');
}

// What the service worker saves for offline: every file the page asks for, as it asks for it.
// The share image is only for link previews, so it isn't saved.
export const NOT_OFFLINE = ['index.html', 'sw.js', 'icons/share.png'];
export function swAssets(names, v) {
  return names
    .filter((n) => !NOT_OFFLINE.includes(n) && !n.endsWith('.txt'))
    .map((n) => (/^(css|js|fonts)\//.test(n) ? `${n}?v=${v}` : n))
    .sort();
}

export function fillServiceWorker(source, v, assets) {
  return source
    .replace("const VERSION = 'dev';", `const VERSION = '${v}';`)
    .replace('const ASSETS = [];', `const ASSETS = ${JSON.stringify(assets)};`);
}

export function hashOf(contents) {
  const h = createHash('sha256');
  for (const [name, data] of [...contents].sort(([a], [b]) => (a < b ? -1 : 1))) h.update(name).update('\0').update(data);
  return h.digest('hex').slice(0, 10);
}

async function listDir(root, dir) {
  const out = [];
  for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await listDir(root, path));
    else if (!entry.name.startsWith('.')) out.push(path);
  }
  return out;
}

export async function build(root, outDir) {
  const names = [...FILES, ...(await Promise.all(DIRS.map((d) => listDir(root, d)))).flat()];
  const contents = new Map(await Promise.all(names.map(async (n) => [n, await readFile(join(root, n))])));
  const v = hashOf(contents);

  await rm(outDir, { recursive: true, force: true });
  for (const [name, data] of contents) {
    const target = join(outDir, name);
    await mkdir(dirname(target), { recursive: true });
    if (name === 'sw.js') await writeFile(target, fillServiceWorker(data.toString(), v, swAssets(names, v)));
    else if (name.endsWith('.html')) await writeFile(target, markBuilt(versionHtml(data.toString(), v)));
    else if (name.endsWith('.css')) await writeFile(target, versionCss(data.toString(), v));
    else if (name.endsWith('.js')) await writeFile(target, versionImports(data.toString(), v));
    else await cp(join(root, name), target);
  }
  return { version: v, files: names.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const out = resolve(root, process.argv[2] ?? '_site');
  const { version, files } = await build(root, out);
  console.log(`built ${files} files into ${relative(process.cwd(), out) || '.'} (v=${version})`);
}
