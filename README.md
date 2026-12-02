# Datafox Labs website

The Datafox Labs company site, built with [Eleventy](https://www.11ty.dev/) and deployed to GitHub Pages.

## Develop

```sh
npm install
npm start        # http://localhost:8080 with live reload
npm run build    # outputs to _site/
```

## Where things live

| What | Where |
| --- | --- |
| Site name, contact email, social links, nav, analytics id | `src/_data/site.json` |
| Apps (cards on `/apps/` and each `/apps/<slug>/` page) | `src/_data/apps.json` |
| Documentation pages | `src/docs/*.njk` (HTML content; the `sections` list in front matter drives the sidebar) |
| Terms of Use | `src/terms-of-use/` |
| Layouts and partials | `src/_includes/` |
| Styles, scripts, fonts, images | `src/assets/` |

To add an app, add an entry to `apps.json` and drop its image in `src/assets/images/`.
To add docs, copy one of the files in `src/docs/`.

`src/assets/css/site.css` is the compiled Tailwind stylesheet from the original Next.js site, so the
pages match it 1:1. It only contains classes the original used: reuse class names from existing
templates rather than inventing new Tailwind classes, or they won't have any styles.

Doc screenshots are served from the separate [`user-guide`](https://github.com/datafox-labs/user-guide) repo
(`https://datafox-labs.github.io/user-guide/...`). Don't create a `user-guide/` folder here, or it will clash with that site.

## Images

Run `npm run images` after adding or changing images in `src/assets/images/`, and commit the results.

- It compresses every PNG, WebP and JPEG losslessly. Pixels are never changed, metadata is stripped, and a file is only replaced when the new one is smaller.
- It regenerates the social preview images in `src/assets/images/og/` as 1200x630 JPEGs. Each page links to one of them through `og:image`. App pages use `og/<app slug>.jpg`.
- To give a new page or app a preview image, add its source to `OG_IMAGES` in `scripts/optimize-images.mjs`. If the crop cuts off something important, add a crop position, for example `["about_us.webp", "top"]`.
- `npm run images -- --dry-run` shows what would change without writing anything. `--skip-og` runs only the compression step.

## Deploy

Pushing to `main` runs `.github/workflows/pages.yml`, which builds the site and publishes `_site/`.
One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

Using a custom domain: set it under Settings → Pages, point DNS at GitHub Pages, and update `url` in `src/_data/site.json`.
