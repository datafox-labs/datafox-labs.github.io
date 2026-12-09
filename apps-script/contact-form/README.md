# Contact form backend (Google Apps Script)

The form at `/contact/` posts to a Google Apps Script web app (`Code.gs`), which
checks the Cloudflare Turnstile spam check and appends each message to a Google
Sheet. This folder is not part of the website build.

Until `contact.endpoint` and `contact.turnstileSiteKey` are both set in
`src/_data/site.json`, `/contact/` shows the email address instead of the form.

## One-time setup

1. **Turnstile.** In the Cloudflare dashboard, go to Turnstile → Add widget.
   Hostname: `datafox-labs.github.io`. Widget mode: Managed. Copy the
   **site key** (public) and the **secret key** (private).
2. **Sheet.** Create a Google Sheet (for example "Datafox contact form") in the
   account that should own the messages. Share it with no one else.
3. **Script.** In the Sheet, open Extensions → Apps Script. Replace the default
   code with the contents of `Code.gs` and save.
4. **Script Properties.** In Apps Script, go to Project Settings → Script
   Properties and add:
   - `TURNSTILE_SECRET`: the Turnstile secret key (never put it in the website).
   - `NOTIFY_EMAIL` (optional): where to send an email for each new message.
   - `ALLOWED_HOSTNAMES` (optional): defaults to `datafox-labs.github.io`.
5. **Deploy.** Deploy → New deployment → type **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone** (not "Anyone with Google account")

   Authorise the permissions it asks for (spreadsheet, external requests to
   Cloudflare, sending email). Copy the **Web app URL** ending in `/exec`.

   To check the setup, select `checkSetup` in the editor toolbar and click
   **Run**. It asks for any missing permissions and logs whether the secret key,
   the sheet and email all work. It sends nothing and writes nothing.
6. **Website.** In `src/_data/site.json`, set:
   ```json
   "contact": {
     "endpoint": "https://script.google.com/macros/s/…/exec",
     "turnstileSiteKey": "0x…"
   }
   ```
   Then build, test on the live site, commit and push.

The "Submissions" tab and its header row are created on the first message.

## Updating the script

Edit the code, then Deploy → Manage deployments → edit (pencil) the existing
deployment → Version: **New version** → Deploy. This keeps the same `/exec`
URL. Creating a *new deployment* instead gives a new URL, which would then need
updating in `site.json`.

## Testing locally

Turnstile tokens are tied to the hostname. To test from `localhost`, add
`localhost` to the widget's hostnames in Cloudflare and to `ALLOWED_HOSTNAMES`,
or use Cloudflare's published test keys (see the Turnstile docs, "Testing").
Test keys report a dummy hostname, so add that to `ALLOWED_HOSTNAMES` too while
testing, and remove it afterwards.

## What the script protects against

- Bots: a hidden honeypot field (`contact_ref`), Turnstile verified on the server, and a global
  limit of 30 accepted messages per 10 minutes.
- Spreadsheet formula injection: values starting with `=`, `+`, `-`, `@` are
  stored as text.
- Bad input: unknown fields are rejected, lengths are capped, the email format
  and topic are checked.
- Data exposure: the script only appends rows; it never reads the sheet or
  returns its contents.

Messages are personal data: see section 3(c), 3(e) and 9 of the Privacy Policy.
Delete rows once they are no longer needed.
