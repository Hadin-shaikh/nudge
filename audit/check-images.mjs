import fs from "node:fs";
import path from "node:path";

for (const htmlPath of ["extension/options/index.html", "extension/popup/index.html"]) {
  const base = path.dirname(htmlPath);
  const txt = fs.readFileSync(htmlPath, "utf8");
  const imgs = [...txt.matchAll(/<img[^>]+src=["']([^"']+)["']/g)]
    .map((m) => m[1])
    .filter(Boolean);
  const missing = imgs.filter(
    (s) => !s.startsWith("data:") && !fs.existsSync(path.resolve(base, s))
  );
  console.log(`${htmlPath}: imgs=${imgs.length}, missing=${JSON.stringify(missing)}`);
}

// Also append side-by-side icon comparison to audit/unused-assets.html
const sizes = [16, 32, 48, 128];
const iconRows = sizes
  .map(
    (sz) => `<tr>
  <td>${sz}×${sz}</td>
  <td><img src="../icon-${sz}.png" style="width:${sz}px;height:${sz}px;image-rendering:pixelated"><br><code>icon-${sz}.png</code></td>
  <td><img src="../src/assets/icon-${sz}.png" style="width:${sz}px;height:${sz}px;image-rendering:pixelated"><br><code>src/assets/icon-${sz}.png</code></td>
</tr>`
  )
  .join("\n");

const htmlPath = "audit/unused-assets.html";
let html = fs.readFileSync(htmlPath, "utf8");
const iconSection = `<h2>Icon Set Comparison (DEL-ROOT-01 — NOT Approved, Different Hashes)</h2>
<p><code>src/assets/icon-*.png</code> ships in <code>dist/assets/</code> &amp; <code>extension/assets/</code> and is used by <code>manifest.json</code>, <code>options/index.html</code>, and <code>popup/index.html</code>. Root <code>icon-*.png</code> has different SHA-256 hashes and does not ship in builds.</p>
<table border="1" cellpadding="8" cellspacing="0" style="border-collapse:collapse;background:#fffdf9">
<thead><tr><th>Size</th><th>Root (<code>icon-*.png</code>)</th><th>Active Build (<code>src/assets/icon-*.png</code>)</th></tr></thead>
<tbody>${iconRows}</tbody>
</table></body></html>`;
html = html.replace("</body></html>", iconSection);
fs.writeFileSync(htmlPath, html);
console.log("Updated audit/unused-assets.html with side-by-side icon comparison.");
