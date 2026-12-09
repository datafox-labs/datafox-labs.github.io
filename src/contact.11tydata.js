// The contact form only goes live once both values are set in site.json
// (see apps-script/contact-form/README.md). Until then /contact/ shows the
// email address instead, and no form scripts load.
const ready = (data) => Boolean(data.site.contact?.endpoint && data.site.contact?.turnstileSiteKey);

export default {
  eleventyComputed: {
    contactReady: ready,
    pageJs: (data) =>
      ready(data)
        ? [
            "/assets/js/contact.js",
            // Loaded after contact.js, which defines the onload callback.
            "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad",
          ]
        : [],
  },
};
