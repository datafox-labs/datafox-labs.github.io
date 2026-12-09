import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const site = JSON.parse(readFileSync(new URL("./src/_data/site.json", import.meta.url), "utf8"));

export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy("src/assets");
  // Serve the favicon from the site root as well, since browsers request /favicon.ico.
  eleventyConfig.addPassthroughCopy({ "src/assets/images/favicon.ico": "favicon.ico" });
  eleventyConfig.addPassthroughCopy("src/site.webmanifest");
  // Files served as-is from the site root (e.g. Google Search Console verification).
  eleventyConfig.addPassthroughCopy({ static: "." });

  // Is a nav item ("/" or a section prefix like "/apps/") the current page's section?
  eleventyConfig.addFilter("isActive", (navUrl, pageUrl) =>
    navUrl === "/" ? pageUrl === "/" : String(pageUrl).startsWith(navUrl)
  );
  eleventyConfig.addFilter("absoluteUrl", (path, base) => new URL(path, base).href);
  eleventyConfig.addFilter("longDate", (iso) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
      year: "numeric", month: "long", day: "numeric", timeZone: "UTC",
    })
  );
  // Safe JSON for <script type="application/ld+json"> blocks.
  eleventyConfig.addFilter("jsonld", (obj) =>
    JSON.stringify(obj).replace(/</g, "\\u003c")
  );

  // Docs pages, ordered alphabetically by title (matches the original site).
  eleventyConfig.addCollection("docs", (api) =>
    api.getFilteredByTag("doc").filter((d) => d.data.sections).sort((a, b) => a.data.title.localeCompare(b.data.title))
  );

  // Hide the contact email from scrapers. The HTML never contains the address:
  // links carry it base64-encoded, and visible text is written backwards and
  // flipped back by CSS (bidi override), so people see it correctly while the
  // source only holds the reversed string. main.js swaps in the real address
  // after the visitor first interacts with the page (see main.js).
  eleventyConfig.addTransform("obfuscateEmail", function (html) {
    if (!this.page.outputPath?.endsWith(".html")) return html;
    const email = site.email;
    const reversed = [...email].reverse().join("");
    const enc = Buffer.from(reversed).toString("base64");
    return html
      .replaceAll(`href="mailto:${email}"`, `href="/contact/" data-mail="${enc}"`)
      .replace(new RegExp(`>([^<>]*?)${email.replace(/[.]/g, "\\.")}([^<>]*?)<`, "g"),
        (_, pre, post) => `>${pre}<span data-mail-text="${enc}" style="unicode-bidi:bidi-override;direction:rtl">${reversed}</span>${post}<`);
  });

  // Fill in the Content-Security-Policy meta tag, hashing every inline script so
  // only the site's own inline code may run.
  eleventyConfig.addTransform("csp", function (html) {
    if (!this.page.outputPath?.endsWith(".html")) return html;
    const csp = structuredClone(site.csp ?? {});
    if (!html.includes("__CSP__")) return html;
    const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g)]
      .map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
    csp["script-src"] = [...(csp["script-src"] ?? []), ...new Set(hashes)];
    const value = Object.entries(csp)
      .map(([k, v]) => [k, ...v].join(" "))
      .join("; ");
    return html.replace("__CSP__", value);
  });

  return {
    dir: { input: "src", output: "_site", includes: "_includes", data: "_data" },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
}
