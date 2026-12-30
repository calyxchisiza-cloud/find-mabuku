# Security fixes — December 2026

## What changed here (findmabuku)

`vercel.json` browser security headers were strengthened:

| Header | Before | After |
| --- | --- | --- |
| Content-Security-Policy | `frame-ancestors 'self'; object-src 'none'; base-uri 'self'` (framing only) | Full policy: `default-src 'self'`, pinned inline-script hash, ad-network script allowlist, `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`, `upgrade-insecure-requests` |
| Strict-Transport-Security | `max-age=63072000` | `max-age=63072000; includeSubDomains; preload` |
| X-Frame-Options | `SAMEORIGIN` | `DENY` |
| Permissions-Policy | `camera=(self), microphone=(self), …` | `camera=(), microphone=(), geolocation=(), usb=(), payment=(), accelerometer=(), gyroscope=(), magnetometer=()` |
| Cross-Origin-Opener-Policy | absent | `same-origin-allow-popups` |

### CSP design notes

- The inline ads bootstrap script in `client/index.html` is allowed by its SHA-256
  hash, **not** by `'unsafe-inline'`. Ad scripts may only load from:
  `pagead2.googlesyndication.com`, `tpc.googlesyndication.com`,
  `googleads.g.doubleclick.net`, `www.googletagmanager.com`, `www.google.com`
  (Google AdSense) and `quge5.com`, `3nbf4.com` (Monetag tag + service worker).
- `img-src`/`frame-src`/`connect-src`/`media-src` allow `https:` because ad
  creatives, vignette iframes and ad fetches come from arbitrary advertiser
  domains. `script-src` — the XSS-critical directive — stays strictly pinned.
- PDFs render via our own viewer (no `<object>`/`<iframe>`), payments are
  approved on the phone (no external form posts), and the mobile app is a native
  WebView — so `object-src 'none'`, `form-action 'self'` and
  `X-Frame-Options: DENY` are all safe.

### ⚠️ If you edit the inline ads script in `client/index.html`

The CSP hash must be recomputed or the ads script will silently stop running.
After editing, run (PowerShell):

```powershell
$lf = ([IO.File]::ReadAllText("client\index.html")) -replace "`r`n", "`n"
$m = [regex]::Match($lf, '(?s)<script>(.*?)</script>')
$bytes = [Text.Encoding]::UTF8.GetBytes($m.Groups[1].Value)
'sha256-' + [Convert]::ToBase64String([Security.Cryptography.SHA256]::Create().ComputeHash($bytes))
```

Paste the result into the `script-src` list in `vercel.json` (replacing the old
`'sha256-…'` value), redeploy, then **check that ads still show** and that the
PayChangu donation flow still works. If Monetag ads ever fail to render, add
`'unsafe-eval'` to `script-src` as a fallback (some ad networks use `eval`).

## Apply the same to the other Data Factory projects

`sauti-alpha.vercel.app` is missing almost all headers; `duewright`,
`formtally`, `gablehand` and `latchbook` ship a 1-year HSTS without
`includeSubDomains; preload`. Add this block to each project's `vercel.json`
(adjust `media-src`/`worker-src` if the project plays audio or uses workers —
sauti needs `media-src 'self' blob:`):

```json
"headers": [
  {
    "source": "/(.*)",
    "headers": [
      {
        "key": "Content-Security-Policy",
        "value": "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
      },
      { "key": "Strict-Transport-Security", "value": "max-age=63072000; includeSubDomains; preload" },
      { "key": "X-Frame-Options", "value": "DENY" },
      { "key": "X-Content-Type-Options", "value": "nosniff" },
      { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
      { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=(), usb=(), payment=()" }
    ]
  }
]
```

The hub, `shopfactorium`, `wardtally` and `shelfscript` already have this level
of hardening — only the HSTS preload part is new for them (they already ship it;
no change needed).

## Dashboard actions (cannot be done from the repo)

1. **NameSilo — enable auto-renew** for `findmabuku.online` (expires
   2027-12-08). An expired domain is the easiest hijack there is.
2. **NameSilo — turn on 2FA** for the registrar account.
3. **DNSSEC** — enable it in NameSilo (get DS record) and in the Vercel
   dashboard (Domains → findmabuku.online → DNSSEC), then confirm at
   dnssec-debugger.verisignlabs.com.
4. **HSTS preload** — after the new HSTS header is live, submit
   `https://findmabuku.online` at <https://hstspreload.org> (one click; also
   covers `www`). Note: preload is near-permanent and enforces HTTPS on every
   current and future subdomain — make sure no subdomain ever needs plain HTTP.
5. **GitHub** — enable 2FA on the `calyxchisiza-cloud` account that owns the
   repos; Vercel deploys from it, so it can push code to production.
6. **Vercel** — confirm all secrets live only in Project → Settings →
   Environment Variables (never in the repo), and turn on Vercel's
   "Deployment Protection" (Preview Deployments password) if not already on.
7. **Backups** — the daily 02:00 `cron/backup` is good; run one restore drill to
   prove the backups actually work.

## Verified during this audit (2026-12-30)

- TLS grade A+ (SSL Labs, both edge IPs) on the hub; all `*.vercel.app`
  deployments share that edge.
- No secrets/API keys in any deployed JS bundle (10 sites scanned).
- `.env` / `.env.local` are gitignored; only `.env.example` is tracked.
- `.env` and `.git` are not downloadable from the live site (the catch-all
  rewrite serves the SPA HTML).
- Session cookie: `HttpOnly` + `Secure` + `SameSite=None`; guest download
  cookie: HMAC-signed, `HttpOnly` + `SameSite=Lax` + `Secure` in production.
- PayChangu webhook signature is verified server-side (`server/paychangu.ts`)
  with `PAYCHANGU_WEBHOOK_SECRET`.
- Domain: transfer-locked, WHOIS privacy on, Vercel DNS.
