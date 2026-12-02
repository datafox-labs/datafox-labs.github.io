export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy("src/assets");
  // Serve the favicon from the site root as well, since browsers request /favicon.ico.
  eleventyConfig.addPassthroughCopy({ "src/assets/images/favicon.ico": "favicon.ico" });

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

  // Docs pages, ordered alphabetically by title (matches the original site).
  eleventyConfig.addCollection("docs", (api) =>
    api.getFilteredByTag("doc").filter((d) => d.data.sections).sort((a, b) => a.data.title.localeCompare(b.data.title))
  );

  return {
    dir: { input: "src", output: "_site", includes: "_includes", data: "_data" },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
}
