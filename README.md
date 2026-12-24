# Personal website

This site uses Astro, Tailwind CSS, and browser JavaScript. Use Node.js 24 and pnpm 11.0.6 to match the GitHub Pages workflow.

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

The routes live in `src/pages/`. The portfolio pages share navigation, metadata, and global styles through `src/layouts/SiteLayout.astro`. Edit project entries in `src/pages/projects/index.astro` and their shared markup in `src/components/ProjectFeature.astro`. Static files in `public/` keep their original URLs.

Run `pnpm run build` to generate the static site in `dist/`, then `pnpm run preview` to serve that build locally. The GitHub Pages workflow publishes `dist/` on pushes to the default branch or manual runs.

## Visitors now

GitHub Pages publishes the static site. The [Cloudflare Worker and D1 setup](visitors-worker/README.md) activates the homepage panel on the proxied site. Run `pnpm --dir visitors-worker run verify:live` after a routing change to check the public pages and aggregate endpoint.

## Images and fonts

`src/responsive-images.ts` generates WebP sizes at build time. Keep the original image URL in `src` and match `sizes` to the rendered width.

The portfolio preloads a subset of Inter v21 from Google Fonts. The full Latin file covers additional characters. Both are licensed under [SIL OFL](public/fonts/OFL.txt). To rebuild the subset with FontTools and Brotli installed, run the following command and keep the character ranges in `src/styles/main.css` in sync.

```sh
pyftsubset public/fonts/inter-latin-v21.woff2 \
  --unicodes='U+0000-007F,U+00A0,U+00A9,U+00B7,U+00E9,U+2013-2014,U+2018-201D,U+2022,U+2026' \
  --layout-features='kern,liga,calt,clig,ccmp,locl,rlig,mark,mkmk' --name-IDs='*' --glyph-names --flavor=woff2 \
  --output-file=public/fonts/inter-core-v21.woff2
```

## Galton Lab

The interactive 3D Galton board is available separately at `/projects/galton-board/`. Its source lives in `src/galton/` and its Astro page is `src/pages/projects/galton-board.astro`. Only the standalone page loads the 3D renderer.

Click the glass to flip the chamber or drag to rotate through 360 degrees. Keyboard users can focus the board, press Enter or Space to flip, and use the Left and Right arrows to rotate.

The probability model samples independent 50/50 deflections through 16 rows, producing an exact binomial distribution with mean 8 and standard deviation 2. The bell curve is a normal approximation. Ball motion uses animated trajectories rather than a rigid-body collision solver.

## Validation

`pnpm test` builds the static pages, runs the Vitest suites against the generated markup and browser modules using jsdom, then runs the seeded probability tests. Pull requests run these checks alongside the Astro and Galton type checks.

```sh
pnpm run check
pnpm run typecheck:galton
pnpm test
```
