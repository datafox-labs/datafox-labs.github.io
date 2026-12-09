// Contact form: sends submissions to the Google Apps Script web app
// (apps-script/contact-form/Code.gs) after a Cloudflare Turnstile check.
(() => {
  const form = document.getElementById("contact-form");
  if (!form) return;

  const button = form.querySelector('button[type="submit"]');
  const status = form.querySelector("[data-status]");
  const fallback = form.querySelector("[data-fallback]");
  const GENERIC = "Sorry, your message could not be sent. Please try again later.";
  let widgetId = null;
  let token = "";

  const setStatus = (kind, text) => {
    status.textContent = text;
    status.dataset.kind = kind;
    fallback.classList.toggle("hidden", kind !== "error");
  };

  // Called by the Turnstile script once it has loaded (see contact.11tydata.js).
  window.onTurnstileLoad = () => {
    widgetId = window.turnstile.render("#cf-turnstile", {
      sitekey: form.dataset.sitekey,
      action: "contact",
      theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
      callback: (t) => { token = t; },
      "expired-callback": () => { token = ""; },
      "error-callback": () => {
        token = "";
        setStatus("error", "The spam check could not load. Please refresh the page and try again.");
      },
    });
  };

  // The button stays disabled without JavaScript, so the form can never be
  // submitted to the page itself (which would put the message in the URL/logs).
  button.disabled = false;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    if (!token) {
      setStatus("error", "Please complete the spam check above the Send button.");
      return;
    }

    const fd = new FormData(form);
    const payload = {
      name: fd.get("name"),
      email: fd.get("email"),
      company: fd.get("company"),
      topic: fd.get("topic"),
      message: fd.get("message"),
      contact_ref: fd.get("contact_ref"),
      token,
    };

    button.disabled = true;
    setStatus("info", "Sending…");
    try {
      // A plain string body is sent as text/plain, which avoids a CORS preflight
      // (Apps Script cannot answer one). Apps Script always replies 200, so the
      // result is read from the JSON body.
      const res = await fetch(form.dataset.endpoint, { method: "POST", body: JSON.stringify(payload) });
      const data = await res.json();
      if (data.ok) {
        form.reset();
        setStatus("success", "Thank you, your message has been sent. We'll get back to you by email.");
        (window.dataLayer = window.dataLayer || []).push({ event: "contact_form_submit" });
      } else {
        setStatus("error", data.error || GENERIC);
      }
    } catch (err) {
      setStatus("error", GENERIC);
    } finally {
      // Turnstile tokens are single-use, so get a fresh one for any retry.
      token = "";
      if (widgetId !== null) window.turnstile.reset(widgetId);
      button.disabled = false;
    }
  });
})();
