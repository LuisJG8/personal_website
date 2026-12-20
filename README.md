# Personal website

This site uses Astro, Tailwind CSS, and browser JavaScript. Use Node.js 24 and pnpm 11.0.6 to match the GitHub Pages workflow.

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

The routes live in `src/pages/`. The portfolio pages share navigation, metadata, and global styles through `src/layouts/SiteLayout.astro`. Edit project entries in `src/pages/projects/index.astro` and their shared markup in `src/components/ProjectFeature.astro`. Static files in `public/` keep their original URLs.

Run `pnpm run build` to generate the static site in `dist/`, then `pnpm run preview` to serve that build locally. The GitHub Pages workflow publishes `dist/` on pushes to the default branch or manual runs.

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
