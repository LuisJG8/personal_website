# Personal website

This site uses Astro, Tailwind CSS, and browser JavaScript. Use Node.js 24 and pnpm 11.0.6 to match the GitHub Pages workflow.

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

The routes live in `src/pages/`. The portfolio pages share navigation, metadata, and global styles through `src/layouts/SiteLayout.astro`. Edit project entries in `src/pages/projects/index.astro` and their shared markup in `src/components/ProjectFeature.astro`. Static files in `public/` keep their original URLs.

Run `pnpm run build` to generate the static site in `dist/`, then `pnpm run preview` to serve that build locally.

## Publishing

Merge through a pull request to `MyProjects`. Keep the branch up to date and the required GitHub Actions check named `test`. The Pages workflow accepts pushes and manual runs on that branch only. The read-only build job tests `dist/` before uploading it. Only the deployment job has Pages and identity token write permissions. Pin action updates to verified full commit IDs in both workflows.

Cloudflare adds `Content-Security-Policy: frame-ancestors 'self'` on the portfolio hostnames. Keep the other CSP directives in the two HTML templates. Run `pnpm --dir visitors-worker run verify:live` to check the response header across all six pages after deployment.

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

The Projects page embeds a small looping 2.5D Galton board. The full-size version is available at `/projects/galton-board/`. Both use `src/components/GaltonBoard.astro` and the Canvas 2D renderer in `src/galton/`.

The pixel-art board stays face-on as 800 pixels fall. Once all have landed, it holds the result for three seconds, flips to refill the hopper, then repeats. The playback button pauses or resumes the loop. With reduced motion enabled, the board starts on a still, completed run.

Once the pixels settle, click the chamber or focus the board and press Enter or Space to flip it.

The probability model samples independent 50/50 deflections through 16 rows, producing an exact binomial distribution with mean 8 and standard deviation 2. The bell curve is a normal approximation. Ball motion uses animated trajectories rather than a rigid-body collision solver.

## Validation

`pnpm test` builds the static pages, runs the Vitest suites against the generated markup and browser modules using jsdom, then runs the seeded probability tests. Pull requests run these checks alongside the Astro and Galton type checks.

```sh
pnpm run check
pnpm run typecheck:galton
pnpm test
```
