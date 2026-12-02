# Deploying the web app (Vercel)

Ludo Royale is a static web app. There is no backend, no database and no environment variables. Everything runs in the player's browser, and progress is saved on the device.

1. Push this repo to GitHub.
2. In Vercel, click **Add New → Project** and import the repo.
3. Vercel reads `vercel.json`, so leave the settings as they are:
   - Framework preset: **Other**
   - Install command: `npm ci`
   - Build command: `npm run build`
   - Output directory: `dist`
4. Click **Deploy**. Every push to `main` redeploys automatically.

**Custom domain:** in Vercel go to **Settings → Domains** and add, for example, `ludo.freearcadehub.com`.

**Adding it to FreeArcadeHub:**
- Link to the Vercel URL, or
- Copy `standalone/ludo-royale.html` (one file, about 0.9 MB) into the site.

## Updating
Change the code, run `npm test`, then push. The service worker picks up the new version on the player's next visit.
