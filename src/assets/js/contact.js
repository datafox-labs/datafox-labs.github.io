// Contact form: sends submissions to the Google Apps Script web app
// (apps-script/contact-form/Code.gs) after an (invisible) Cloudflare Turnstile check.
(() => {
  const form = document.getElementById("contact-form");
  if (!form) return;

  const button = form.querySelector('button[type="submit"]');
  const label = button.querySelector("[data-label]");
  const alertBox = form.querySelector("[data-alert]");
  const alertText = form.querySelector("[data-alert-text]");
  const GENERIC = "Sorry, your message could not be sent. Please try again later.";
  const SHOW_MS = { success: 6000, error: 9000 };
  let widgetId = null;
  let token = "";
  let tokenWaiters = [];
  let hideTimer, clearTimer;

  // Show a success or error message at the top of the form, then fade it out.
  const showAlert = (kind, text) => {
    clearTimeout(hideTimer);
    clearTimeout(clearTimer);
    alertText.textContent = text;
    alertBox.dataset.kind = kind;
    requestAnimationFrame(() => alertBox.classList.add("is-shown"));
    if (alertBox.getBoundingClientRect().top < 0) alertBox.scrollIntoView({ behavior: "smooth", block: "center" });
    hideTimer = setTimeout(() => {
      alertBox.classList.remove("is-shown");
      clearTimer = setTimeout(() => {
        delete alertBox.dataset.kind;
        alertText.textContent = "";
      }, 300);
    }, SHOW_MS[kind]);
  };

  const setSending = (on) => {
    button.disabled = on;
    button.setAttribute("aria-busy", String(on));
    label.textContent = on ? "Sending…" : "Send message";
  };

  const setToken = (t) => {
    token = t;
    if (t) { tokenWaiters.forEach((resolve) => resolve(t)); tokenWaiters = []; }
  };

  // The invisible check runs in the background; if Send is clicked before it
  // finishes, wait for it (up to a limit) instead of failing straight away.
  const waitForToken = (ms) =>
    token ? Promise.resolve(token) : new Promise((resolve) => {
      tokenWaiters.push(resolve);
      setTimeout(() => resolve(""), ms);
    });

  // Called by the Turnstile script once it has loaded (see contact.11tydata.js).
  window.onTurnstileLoad = () => {
    widgetId = window.turnstile.render("#cf-turnstile", {
      sitekey: form.dataset.sitekey,
      action: "contact",
      theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
      callback: setToken,
      "expired-callback": () => setToken(""),
      "error-callback": () => { setToken(""); },
    });
  };

  // The button stays disabled without JavaScript, so the form can never be
  // submitted to the page itself (which would put the message in the URL/logs).
  button.disabled = false;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;

    setSending(true);
    try {
      const t = await waitForToken(10000);
      if (!t) {
        showAlert("error", "The spam check didn't complete. Please refresh the page and try again.");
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
        token: t,
      };
      // A plain string body is sent as text/plain, which avoids a CORS preflight
      // (Apps Script cannot answer one). Apps Script always replies 200, so the
      // result is read from the JSON body.
      const res = await fetch(form.dataset.endpoint, { method: "POST", body: JSON.stringify(payload) });
      const data = await res.json();
      if (data.ok) {
        form.reset();
        showAlert("success", "Thank you, your message has been sent. We'll get back to you by email.");
        (window.dataLayer = window.dataLayer || []).push({ event: "contact_form_submit" });
      } else {
        showAlert("error", data.error || GENERIC);
      }
    } catch (err) {
      showAlert("error", GENERIC);
    } finally {
      // Turnstile tokens are single-use, so get a fresh one for any retry.
      setToken("");
      if (widgetId !== null) window.turnstile.reset(widgetId);
      setSending(false);
    }
  });
})();
