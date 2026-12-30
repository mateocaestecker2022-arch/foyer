import { chromium } from 'playwright';
const n = await chromium.launch(), p = await n.newPage();
for (const t of [180, 192, 512]) {
  await p.setViewportSize({ width: t, height: t });
  await p.setContent(`<body style="margin:0"><svg width="${t}" height="${t}" viewBox="0 0 100 100" style="display:block"><rect width="100" height="100" fill="#23694a"/><path d="M24 49 50 27l26 22v25H24z" fill="#f6f4ee" stroke="#f6f4ee" stroke-width="4" stroke-linejoin="round"/><path d="m39 57 8 8 15-16" fill="none" stroke="#23694a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
  await p.screenshot({ path: `icons/${t}.png` });
}
// Barre de notification Android : seule la transparence compte, d'où une silhouette blanche sans fond.
await p.setViewportSize({ width: 96, height: 96 });
await p.setContent(`<body style="margin:0"><svg width="96" height="96" viewBox="18 18 64 64" style="display:block"><mask id="m"><rect width="100" height="100" fill="#fff"/><path d="m39 57 8 8 15-16" fill="none" stroke="#000" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></mask><path mask="url(#m)" d="M24 49 50 27l26 22v25H24z" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></svg>`);
await p.screenshot({ path: 'icons/badge.png', omitBackground: true });
await n.close();
