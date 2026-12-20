'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SOURCE_HTML = path.join(ROOT, 'index.html');
const SOURCE_CSS = path.join(ROOT, 'styles.css');
const SOURCE_JS = path.join(ROOT, 'app.js');
const SINGLE_FILE = path.join(ROOT, 'dealcheck-single.html');

function renderSingleHtml() {
  const html = fs.readFileSync(SOURCE_HTML, 'utf8');
  const css = fs.readFileSync(SOURCE_CSS, 'utf8');
  const js = fs.readFileSync(SOURCE_JS, 'utf8');

  if (/<\/style/i.test(css)) {
    throw new Error('styles.css contains a closing style tag and cannot be inlined safely.');
  }
  if (/<\/script/i.test(js)) {
    throw new Error('app.js contains a closing script tag and cannot be inlined safely.');
  }

  const styleTag = '  <style>\n    /* DealCheck VN single-file build — generated from styles.css. */\n' + css.trimEnd() + '\n  </style>';
  const scriptTag = '  <script>\n    /* DealCheck VN single-file build — generated from app.js. */\n' + js.trimEnd() + '\n  </script>';

  const linkPattern = /<link\s+rel="stylesheet"\s+href="styles\.css"\s*>/i;
  const scriptPattern = /<script\s+src="app\.js"\s+defer\s*><\/script>/i;
  if (!linkPattern.test(html)) {
    throw new Error('index.html is missing the expected styles.css link tag.');
  }
  if (!scriptPattern.test(html)) {
    throw new Error('index.html is missing the expected app.js script tag.');
  }

  const output = html
    .replace(linkPattern, function () { return styleTag; })
    .replace(scriptPattern, function () { return scriptTag; });

  if (/href=["']styles\.css["']/i.test(output) || /src=["']app\.js["']/i.test(output)) {
    throw new Error('Single-file build still references an external local asset.');
  }

  return output;
}

function buildSingleFile(outputPath) {
  const target = outputPath || SINGLE_FILE;
  const content = renderSingleHtml();
  fs.writeFileSync(target, content, 'utf8');
  return {
    path: target,
    bytes: Buffer.byteLength(content, 'utf8')
  };
}

if (require.main === module) {
  const result = buildSingleFile();
  console.log('Built ' + path.basename(result.path) + ' (' + result.bytes + ' bytes).');
}

module.exports = {
  ROOT: ROOT,
  SINGLE_FILE: SINGLE_FILE,
  renderSingleHtml: renderSingleHtml,
  buildSingleFile: buildSingleFile
};
