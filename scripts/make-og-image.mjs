// Builds public/og-image-2.png, the preview card shown when someone shares thecleanfeed.app.
// Same look as the story share cards (api/_lib/share.js). Run: node scripts/make-og-image.mjs
import { ImageResponse } from "@vercel/og";
import { writeFileSync } from "node:fs";

async function loadFont(family, weight, text, italic = false) {
  const axis = italic ? `ital,wght@1,${weight}` : `wght@${weight}`;
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:${axis}&text=${encodeURIComponent(text)}`)).text();
  const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
  if (!url) throw new Error(`No TrueType source for ${family}`);
  return (await fetch(url)).arrayBuffer();
}
const el = (type, style, ...children) => ({ type, props: { style, children: children.length === 1 ? children[0] : children } });

const ink = "#17222D", muted = "#56616B", faint = "#7A848D", accent = "#1E6F66", bg = "#F1F2EE";
const outlets = [["Reuters", "#C9782E"], ["AP", "#4A7FC1"], ["BBC", "#B9474E"], ["NPR", "#3F9A66"], ["Bloomberg", "#8058B8"], ["PBS", "#3C70B3"]];
const outletLine = "and more, newest first";
const promise = "No ads. No algorithm. No account.";

const serifText = "Clean Feed";
const italicText = "News with nothing else.";
const monoText = outlets.map(([n]) => n).join("") + outletLine + promise + "thecleanfeed.app,";
const [serif600, serifItalic, mono500, mono600] = await Promise.all([
  loadFont("Newsreader", 600, serifText), loadFont("Newsreader", 400, italicText, true),
  loadFont("JetBrains+Mono", 500, monoText), loadFont("JetBrains+Mono", 600, monoText),
]);

const tree = el("div", { display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "92px 88px 64px", background: bg, fontFamily: "Mono", color: ink },
  el("div", { display: "flex", fontFamily: "Serif", fontWeight: 600, fontSize: 132, lineHeight: 0.95, letterSpacing: "-0.03em" }, "Clean Feed"),
  el("div", { display: "flex", marginTop: 26, fontFamily: "SerifItalic", fontStyle: "italic", fontSize: 46, color: muted }, italicText),
  el("div", { display: "flex", width: 56, height: 4, background: accent, marginTop: 54 }),
  el("div", { display: "flex", flexWrap: "wrap", alignItems: "center", marginTop: 30, fontSize: 25, fontWeight: 600, maxWidth: 1030 },
    ...outlets.map(([name, color]) => el("div", { display: "flex", alignItems: "center", marginRight: 26, marginBottom: 10 },
      el("div", { display: "flex", width: 13, height: 13, borderRadius: 13, background: color, marginRight: 10 }),
      el("div", { display: "flex", color: ink }, name))),
    el("div", { display: "flex", color: faint, fontWeight: 500, marginBottom: 10 }, outletLine)),
  el("div", { display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: "auto", fontSize: 25 },
    el("div", { display: "flex", color: accent, fontWeight: 600 }, promise),
    el("div", { display: "flex", color: ink, fontWeight: 500 }, "thecleanfeed.app")));

const img = new ImageResponse(tree, {
  width: 1200, height: 630,
  fonts: [
    { name: "Serif", data: serif600, weight: 600, style: "normal" },
    { name: "SerifItalic", data: serifItalic, weight: 400, style: "italic" },
    { name: "Mono", data: mono500, weight: 500, style: "normal" },
    { name: "Mono", data: mono600, weight: 600, style: "normal" },
  ],
});
writeFileSync(new URL("../public/og-image-2.png", import.meta.url), Buffer.from(await img.arrayBuffer()));
console.log("wrote public/og-image-2.png");
