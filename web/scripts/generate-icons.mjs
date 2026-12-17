// Renders the app icons from the brand mark: the Timer glyph on the primary
// colour. Run `node scripts/generate-icons.mjs` after changing the mark; the
// output is committed, so nothing here runs at build time.

import { mkdir, writeFile } from "node:fs/promises"

import { chromium } from "@playwright/test"

const PRIMARY = "#008060" // --primary of the light theme, oklch(0.52 0.13 172)
const FOREGROUND = "#f4fcf9" // --primary-foreground

/** `radius` and `glyph` are percentages of the icon's side. */
const mark = ({ radius, glyph }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="${radius}" fill="${PRIMARY}"/>
  <g transform="translate(${50 - glyph / 2} ${50 - glyph / 2}) scale(${glyph / 24})" fill="none" stroke="${FOREGROUND}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <line x1="10" x2="14" y1="2" y2="2"/>
    <line x1="12" x2="15" y1="14" y2="11"/>
    <circle cx="12" cy="14" r="8"/>
  </g>
</svg>
`

const ROUNDED = { radius: 22, glyph: 56 }
// iOS and maskable launchers crop the icon themselves, so the square bleeds and
// the glyph stays inside the safe zone.
const FULL_BLEED = { radius: 0, glyph: 46 }

const PNGS = [
  { file: "public/icons/icon-192.png", size: 192, shape: ROUNDED },
  { file: "public/icons/icon-512.png", size: 512, shape: ROUNDED },
  { file: "public/icons/icon-maskable-512.png", size: 512, shape: FULL_BLEED },
  { file: "app/apple-icon.png", size: 180, shape: FULL_BLEED },
]

/** A PNG is a valid .ico image once it sits behind the 22-byte directory. */
function ico(png, size) {
  const header = Buffer.alloc(22)
  header.writeUInt16LE(1, 2) // type: icon
  header.writeUInt16LE(1, 4) // one image
  header.writeUInt8(size, 6)
  header.writeUInt8(size, 7)
  header.writeUInt16LE(1, 10) // colour planes
  header.writeUInt16LE(32, 12) // bits per pixel
  header.writeUInt32LE(png.length, 14)
  header.writeUInt32LE(22, 18) // offset of the image data
  return Buffer.concat([header, png])
}

const browser = await chromium.launch()
const page = await browser.newPage()
const render = async (size, shape) => {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${mark(shape)}`,
  )
  return page.screenshot({ omitBackground: true })
}

await mkdir("public/icons", { recursive: true })
await writeFile("app/icon.svg", mark(ROUNDED))
for (const { file, size, shape } of PNGS) await writeFile(file, await render(size, shape))
await writeFile("app/favicon.ico", ico(await render(48, ROUNDED), 48))
await browser.close()
