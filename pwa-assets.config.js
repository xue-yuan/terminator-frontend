import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

const background = '#ff5a0a';

// public/favicon.svg fills its square (a gradient) and keeps the mark inside
// the round safe zone of Android's masks, so no icon gets padding around it.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    // Full colour: the default (palette, quality 60) bands the icon's gradient.
    png: { compressionLevel: 9, palette: false, quality: 100 },
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: { background } },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background } },
  },
  images: ['public/favicon.svg'],
});
