// Builds public/og-image-3.png, the preview card shown when someone shares thecleanfeed.app.
// The original centered layout, in the site's own colors (src/styles/theme.js) and type:
// Newsreader for the wordmark and tagline, JetBrains Mono for the outlet lines.
// Run: node scripts/make-og-image.mjs [dark|light] [output path]
import { ImageResponse } from "@vercel/og";
import { writeFileSync } from "node:fs";

// axes like "opsz,wght@72,600": pins Newsreader's optical size the way the site does.
async function loadFont(family, axes, text) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:${axes}&text=${encodeURIComponent(text)}`)).text();
  const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
  if (!url) throw new Error(`No TrueType source for ${family} ${axes}`);
  return (await fetch(url)).arrayBuffer();
}
const el = (type, style, ...children) => ({ type, props: { style, children: children.length === 1 ? children[0] : children } });

const THEMES = {
  dark: { bg: "#0F161D", strong: "#F2F3EE", muted: "#A2ACB4", faint: "#7D8892", ghost: "#5C6772", accent: "#72C2B4" },
  light: { bg: "#F1F2EE", strong: "#17222D", muted: "#56616B", faint: "#7A848D", ghost: "#A3ABB2", accent: "#1E6F66" },
};
const mode = process.argv[2] === "light" ? "light" : "dark";
const c = THEMES[mode];
const out = process.argv[3] || new URL("../public/og-image-3.png", import.meta.url);

const wordmark = "Clean Feed", tagline = "News with nothing else.";
const line1 = ["Reuters", "AP News", "BBC", "NPR", "The Hill", "PBS", "Bloomberg", "CSM"];
const line2 = ["Deutsche Welle", "France 24", "Ars Technica", "MIT Tech Review", "Nature", "Phys.org"];
const monoText = [...line1, ...line2].join("") + " · + more";
const [brand, italic, mono500, mono600] = await Promise.all([
  loadFont("Newsreader", "opsz,wght@72,600", wordmark),
  loadFont("Newsreader", "ital,opsz,wght@1,36,400", tagline),
  loadFont("JetBrains+Mono", "wght@500", monoText), loadFont("JetBrains+Mono", "wght@600", monoText),
]);

const sep = (color) => el("div", { display: "flex", margin: "0 12px", color }, "·");
const row = (names, style, sepColor, tail) => el("div", { display: "flex", justifyContent: "center", alignItems: "center", ...style },
  ...names.flatMap((n, i) => (i ? [sep(sepColor), el("div", { display: "flex" }, n)] : [el("div", { display: "flex" }, n)])),
  ...(tail ? [el("div", { display: "flex", marginLeft: 12 }, tail)] : []));

const tree = el("div", { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: "100%", height: "100%", background: c.bg, fontFamily: "Mono" },
  el("div", { display: "flex", fontFamily: "Brand", fontWeight: 600, fontSize: 104, lineHeight: 1, letterSpacing: "-0.028em", color: c.strong }, wordmark),
  el("div", { display: "flex", marginTop: 18, fontFamily: "Italic", fontStyle: "italic", fontSize: 36, color: c.muted }, tagline),
  el("div", { display: "flex", width: 64, height: 3, background: c.accent, marginTop: 40 }),
  row(line1, { marginTop: 40, fontSize: 21, fontWeight: 600, color: c.muted }, c.ghost),
  row(line2, { marginTop: 14, fontSize: 17, fontWeight: 500, color: c.faint }, c.ghost, "+ more"));

const img = new ImageResponse(tree, {
  width: 1200, height: 630,
  fonts: [
    { name: "Brand", data: brand, weight: 600, style: "normal" },
    { name: "Italic", data: italic, weight: 400, style: "italic" },
    { name: "Mono", data: mono500, weight: 500, style: "normal" },
    { name: "Mono", data: mono600, weight: 600, style: "normal" },
  ],
});
writeFileSync(out, Buffer.from(await img.arrayBuffer()));
console.log(`wrote ${out} (${mode})`);
