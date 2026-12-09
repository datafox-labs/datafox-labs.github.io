// Small progressive enhancements replacing the original site's React behaviour.

// Contact email: the HTML only holds it encoded/reversed (see eleventy.config.js).
// The real address is put in place on the visitor's first interaction, which
// scraping bots that just load or render the page don't produce. Until then the
// text still reads correctly (CSS flips it), and email links go to /contact/.
const decodeMail = (enc) => atob(enc).split("").reverse().join("");
const MAIL_EVENTS = ["pointerdown", "pointermove", "touchstart", "keydown", "focusin", "wheel", "scroll"];
function revealMail() {
  MAIL_EVENTS.forEach((ev) => removeEventListener(ev, revealMail, true));
  document.querySelectorAll("[data-mail]").forEach((a) => {
    a.href = "mailto:" + decodeMail(a.dataset.mail);
  });
  document.querySelectorAll("[data-mail-text]").forEach((el) => {
    el.textContent = decodeMail(el.dataset.mailText);
    el.removeAttribute("style");
  });
}
MAIL_EVENTS.forEach((ev) => addEventListener(ev, revealMail, { capture: true, passive: true }));

// Theme toggle (light / dark), persisted like next-themes does.
function applyTheme(theme) {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(theme);
  root.style.colorScheme = theme;
  document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
    // The "dark" button (sun icon) shows in light mode; the "light" button (moon) shows in dark mode.
    btn.classList.toggle("hidden", btn.dataset.themeToggle === theme);
  });
}
applyTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const theme = btn.dataset.themeToggle;
    try { localStorage.setItem("theme", theme); } catch (e) {}
    applyTheme(theme);
  });
});

// Mobile menu.
const menuBtn = document.querySelector("[data-menu-toggle]");
const menu = document.getElementById("mobile-menu");
if (menuBtn && menu) {
  menuBtn.addEventListener("click", () => {
    const open = menuBtn.getAttribute("aria-expanded") !== "true";
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    menu.classList.toggle("hidden", !open);
    menuBtn.querySelector('[data-icon="open"]').classList.toggle("hidden", open);
    menuBtn.querySelector('[data-icon="close"]').classList.toggle("hidden", !open);
  });
}

// Share buttons open in a small popup window, like react-share.
document.querySelectorAll("[data-share]").forEach((a) => {
  a.addEventListener("click", (e) => {
    e.preventDefault();
    window.open(a.href, "share", "noopener,noreferrer,width=550,height=400");
  });
});

// App page tabs (Overview / Screenshots).
const ACTIVE = ["border-datafox-blue", "text-datafox-blue", "dark:text-datafox-blue"];
const INACTIVE = ["border-transparent", "text-gray-600", "hover:text-gray-900", "hover:border-gray-300", "dark:text-gray-400", "dark:hover:text-gray-200"];
document.querySelectorAll("[data-tab]").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll("[data-tab]").forEach((t) => {
      const on = t === tab;
      t.classList.remove(...(on ? INACTIVE : ACTIVE));
      t.classList.add(...(on ? ACTIVE : INACTIVE));
    });
    document.querySelectorAll("[data-panel]").forEach((p) => {
      p.classList.toggle("hidden", p.dataset.panel !== tab.dataset.tab);
    });
  });
});

// Screenshot lightbox.
const lightbox = document.getElementById("lightbox");
if (lightbox) {
  const img = lightbox.querySelector("img");
  const close = () => {
    lightbox.classList.add("hidden");
    document.body.style.overflow = "";
  };
  const open = (src, alt) => {
    img.src = src;
    img.alt = alt;
    lightbox.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  };
  document.querySelectorAll("[data-lightbox]").forEach((el) => {
    const show = () => open(el.dataset.lightbox, el.dataset.lightboxAlt);
    el.addEventListener("click", show);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(); }
    });
  });
  lightbox.addEventListener("click", close);
  lightbox.querySelector("[data-lightbox-frame]").addEventListener("click", (e) => e.stopPropagation());
  lightbox.querySelector("[data-lightbox-close]").addEventListener("click", close);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
}

// Cookie consent (Google Consent Mode v2). The default "denied" state is set in the <head>.
(() => {
  const banner = document.getElementById("cookie-banner");
  if (!banner) return;
  const KEY = "cookieConsent";
  // Storage can throw when the browser blocks site data; then the banner simply shows on each visit.
  const read = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const save = (v) => { try { localStorage.setItem(KEY, v); } catch (e) {} };
  const show = () => banner.classList.remove("hidden");
  const hide = () => banner.classList.add("hidden");
  if (!read()) show();
  banner.querySelectorAll("[data-consent]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const choice = btn.dataset.consent;
      save(choice);
      if (typeof gtag === "function") gtag("consent", "update", { analytics_storage: choice });
      hide();
    })
  );
  document.querySelectorAll("[data-consent-open]").forEach((el) => el.addEventListener("click", show));
})();
