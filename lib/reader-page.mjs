// One document, one edition: do not let intermediary or browser asset caches
// combine a new translator with an older stylesheet or interaction script.
export function readerPage(template, css, javascript) {
  const style = /<link\b[^>]*\bhref=["']\/styles\.css["'][^>]*>/i;
  const script = /<script\b[^>]*\bsrc=["']\/app\.js["'][^>]*>\s*<\/script>/i;
  if (!style.test(template) || !script.test(template)) throw new Error("Missing reader asset slots");
  return template
    .replace(style, () => "<style data-nglui-reader>\n" + css.replace(/<\/style/gi, "<\\/style") + "\n</style>")
    .replace(script, () => '<script type="module" data-nglui-reader>\n' + javascript.replace(/<\/script/gi, "<\\/script") + "\n</script>");
}
