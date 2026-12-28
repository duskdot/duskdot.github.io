import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, versionImports, versionCss, versionHtml, markBuilt } from '../scripts/build-pages.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('relative imports get the version, packages and URLs do not', () => {
  const src = `import { a } from './a.js';\nimport * as s from "../s.js";\nexport { b } from './b.js';\nimport './side.js';\nconst m = import('./lazy.js');\nimport x from 'node:fs';\n// words from './nowhere' stay`;
  assert.equal(versionImports(src, 'v1'), `import { a } from './a.js?v=v1';\nimport * as s from "../s.js?v=v1";\nexport { b } from './b.js?v=v1';\nimport './side.js?v=v1';\nconst m = import('./lazy.js?v=v1');\nimport x from 'node:fs';\n// words from './nowhere' stay`);
  assert.equal(versionImports(`from './a.js?v=old'`, 'v1'), `from './a.js?v=old'`);
});

test('css font urls and page links get the version', () => {
  assert.equal(versionCss('src: url(../fonts/r.woff2) format("woff2"); background: url("data:image/svg+xml,x")', 'v1'),
    'src: url(../fonts/r.woff2?v=v1) format("woff2"); background: url("data:image/svg+xml,x")');
  assert.equal(versionHtml('<link rel="stylesheet" href="css/styles.css"><script type="module" src="js/app.js"></script><link rel="icon" href="data:x">', 'v1'),
    '<link rel="stylesheet" href="css/styles.css?v=v1"><script type="module" src="js/app.js?v=v1"></script><link rel="icon" href="data:x">');
});

test('only the built page turns on the service worker', () => {
  assert.equal(markBuilt('<!DOCTYPE html>\n<html lang="en">\n<head>'), '<!DOCTYPE html>\n<html lang="en" data-live="on">\n<head>');
});

test('the real build: only the app, every module on one version, same files same version', async () => {
  const out = await mkdtemp(join(tmpdir(), 'nano-pages-'));
  try {
    const first = await build(root, out);
    const again = await build(root, out);
    assert.equal(first.version, again.version);

    const top = (await readdir(out)).sort();
    assert.deepEqual(top, ['css', 'fonts', 'icons', 'index.html', 'js', 'manifest.webmanifest', 'sw.js']);
    assert.deepEqual((await readdir(join(out, 'fonts'))).sort(), ['LICENSE-recursive.txt', 'recursive-latin-full-normal.woff2']);

    const v = `?v=${first.version}`;
    const html = await readFile(join(out, 'index.html'), 'utf8');
    assert.match(html, new RegExp(`href="css/styles.css\\${v}"`));
    assert.match(html, new RegExp(`src="js/app.js\\${v}"`));
    assert.match(html, new RegExp(`href="fonts/recursive-latin-full-normal.woff2\\${v}"`));
    const css = await readFile(join(out, 'css/styles.css'), 'utf8');
    assert.ok(css.includes(`url(../fonts/recursive-latin-full-normal.woff2${v})`), 'font url matches the preload');

    assert.match(html, /<html lang="en" data-live="on">/);

    // the service worker saves exactly what the page asks for, under this deploy's name
    const sw = await readFile(join(out, 'sw.js'), 'utf8');
    assert.ok(sw.includes(`const VERSION = '${first.version}';`));
    const assets = JSON.parse(sw.match(/const ASSETS = (\[.*\]);/)[1]);
    assert.ok(assets.includes(`js/app.js${v}`) && assets.includes(`css/styles.css${v}`) && assets.includes(`fonts/recursive-latin-full-normal.woff2${v}`));
    assert.ok(assets.includes('manifest.webmanifest') && assets.includes('icons/icon-192.png'));
    assert.ok(!assets.some((a) => a === 'index.html' || a === 'sw.js' || a === 'icons/share.png' || a.endsWith('.txt')));

    // the link preview card: published, with an absolute image url and its size
    assert.ok((await readdir(join(out, 'icons'))).includes('share.png'));
    for (const tag of ['og:title', 'og:description', 'og:url', 'og:image:alt']) assert.match(html, new RegExp(`property="${tag}" content="[^"]+"`));
    assert.match(html, /property="og:image" content="https:\/\/duskdot\.github\.io\/icons\/share\.png"/);
    assert.match(html, /property="og:image:width" content="1200"/);
    assert.match(html, /name="twitter:card" content="summary_large_image"/);

    // every relative import in every module carries the same version, so no module loads twice
    for (const name of await readdir(join(out, 'js'))) {
      const src = await readFile(join(out, 'js', name), 'utf8');
      for (const [, spec] of src.matchAll(/\bfrom\s*['"](\.[^'"]+)['"]/g)) assert.ok(spec.endsWith(v), `${name}: ${spec}`);
    }
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});
