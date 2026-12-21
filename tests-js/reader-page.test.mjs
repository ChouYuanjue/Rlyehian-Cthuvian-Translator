import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readerPage } from "../lib/reader-page.mjs";
const [page, css, js] = await Promise.all(["index.html","styles.css","app.js"].map(p=>readFile(new URL("../public/"+p,import.meta.url),"utf8")));
test("each page carries its matching styles and module without an asset round trip",()=>{
 const html=readerPage(page,css,js);
 assert.match(html,/<style data-nglui-reader>/);
 assert.match(html,/<script type="module" data-nglui-reader>/);
 assert.ok(html.includes(css));assert.ok(html.includes(js));
 assert.doesNotMatch(html,/<(?:link|script)\b[^>]+(?:src|href)="\/(?:app\.js|styles\.css)"/);
});
test("asset-slot mistakes fail at startup instead of shipping unstyled HTML",()=>{
 assert.throws(()=>readerPage("<main>Test</main>",css,js),/Missing reader asset slots/);
});

test("the folio is usable without remote artwork and hosts its webfont with its license", async () => {
  const html = readerPage(page, css, js);
  assert.match(html, /<svg class="illumination"/);
  assert.match(html, /href="#sourceText"/);
  assert.match(html, /label for="sourceText"/);
  assert.doesNotMatch(css, /url\(["']?https?:/);
  for (const [, file] of css.matchAll(/url\("(\/fonts\/[^"]+)"\)/g)) {
    const font = await readFile(new URL("../public" + file, import.meta.url));
    assert.equal(font.toString("ascii", 0, 4), "wOF2");
  }
  assert.match(await readFile(new URL("../public/fonts/OFL-EBGaramond.txt", import.meta.url), "utf8"), /SIL OPEN FONT LICENSE/i);
});
