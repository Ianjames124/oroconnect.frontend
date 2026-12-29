# OroConnect website

The administrator website and public landing page of OroConnect, the barangay services system of Barangay 34 Oro Site, Legazpi City.

Built with React, Vite and Tailwind CSS (JavaScript). It needs the OroConnect API, which is a separate project: [oro_site](https://github.com/Ianjames124/oro_site).

## Run it on your computer

You need Node.js 22.12 or newer, and the OroConnect API running on port 3000.

```bash
npm ci
npm run dev
```

Open http://localhost:5173. Use `localhost`, not `127.0.0.1`: the API accepts only the exact address in its `ALLOWED_ORIGINS`.

## Settings

| Name | When | Value |
|---|---|---|
| `VITE_API_BASE_URL` | Development | Leave empty to use `http://localhost:3000` |
| `VITE_API_BASE_URL` | Production build | The public HTTPS address of the API. The build stops without it. |

To set it in a file, copy `.env.example` to `.env`. Everything that starts with `VITE_` can be read by every visitor, so never put a password or key there. Brevo, Semaphore, Neon and storage keys belong only in the API's settings.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the website on port 5173 |
| `npm run build` | Makes the production files in `dist/` |
| `npm run lint` | Checks the code |
| `npm run test:mounted` | Runs the screen tests |
| `node --test "src/**/*.test.mjs"` | Runs the logic tests |

## Put it online

1. Host it as a static site. Build command: `npm ci && npm run build`. Folder to publish: `dist`.
2. Set `VITE_API_BASE_URL` to the API's address before building. Build again whenever it changes.
3. Send every path to `index.html`, so that opening a page directly works. `public/_redirects` does this on Netlify and Cloudflare Pages. On other hosts, add the same rule in their settings.
4. In the API's settings, set:
   - `ALLOWED_ORIGINS` to the exact address of this website: `https://`, no path and no slash at the end.
   - `COOKIE_SECURE=true`.
   - `COOKIE_SAME_SITE=None` when the website and the API are on different domains. `Lax` works when both are under the same domain, such as `admin.example.com` and `api.example.com`.

Sign-in uses a cookie from the API. Some browsers block cookies between unrelated domains, so putting both under one domain is the most reliable.
