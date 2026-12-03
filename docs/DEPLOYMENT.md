# Deploying Ludo Royale

There are two parts. Deploy Railway first, because Vercel needs the Railway address.

| Part | Where | What it does |
|---|---|---|
| Game server + database | **Railway** | Online accounts, friends, rooms, quick match, and server-checked dice and moves |
| Website (the game) | **Vercel** | The 3D game. Offline modes work even without the server |

---

## 1. Railway: game server and database

1. Go to Railway and click **New Project → Deploy from GitHub repo**, then pick `shanu222/ludo-royale`.
2. In the same project, click **+ New → Database → PostgreSQL**.
3. Open the **ludo-royale** service, go to **Variables**, open the **Raw Editor**, and paste:

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
NODE_ENV=production
TOKEN_PEPPER=PASTE-A-LONG-RANDOM-SECRET-HERE
ALLOWED_ORIGINS=https://YOUR-VERCEL-APP.vercel.app,https://localhost
TURN_SECONDS=20
BOT_FILL_SECONDS=20
```

   - **TOKEN_PEPPER**: a random secret of at least 32 characters. Never change it later, or every player's account stops working. One way to make one: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
   - **ALLOWED_ORIGINS**: your Vercel address, plus `https://localhost` for the Android app (Capacitor). Add your custom domain here too if you use one, for example `https://ludo.freearcadehub.com`.
   - `${{Postgres.DATABASE_URL}}` is a Railway reference. Keep it exactly as written. If your database service has a different name, use that name instead of `Postgres`.

4. Go to **Settings → Networking** and click **Generate Domain**. If Railway asks for a port, enter `8080`. You get an address like `https://ludo-royale-production.up.railway.app`.
5. Leave the build and deploy settings as they are, because `railway.json` sets them:
   - start command `npm start`
   - health check `/api/health`
   - 1 replica
6. Click **Deploy**. When it finishes, open `https://YOUR-RAILWAY-DOMAIN/api/health`. You should see `"ok":true,"db":true`.

The database tables are created automatically on first start.

> Keep **1 replica**. Live games are held in the server's memory, so running two copies would split the players.

---

## 2. Vercel: the website

1. In Vercel, click **Add New → Project** and import `shanu222/ludo-royale`.
2. Leave the build settings as they are, because `vercel.json` sets them:
   - Install command: `npm ci`
   - Build command: `npm run build`
   - Output directory: `dist`
3. Go to **Settings → Environment Variables** and add:

```
API_URL=https://YOUR-RAILWAY-DOMAIN.up.railway.app
PUBLIC_URL=https://YOUR-VERCEL-APP.vercel.app
```

   - **API_URL** connects the game to your server. No trailing slash.
   - **PUBLIC_URL** is used in "Share invite" links, such as `…/?room=ABC123`.

4. Click **Deploy**. If you change a variable later, go to **Deployments → ⋯ → Redeploy**, because the variables are built into the page.
5. Copy the final Vercel address back into Railway's `ALLOWED_ORIGINS` if it's different.

---

## 3. Check that it works
1. Open the website on two devices or in two browsers.
2. On each, tap **Play Online**. Each player gets a friend code.
3. Add one player's code on the other device and accept the request.
4. Tap **Invite** on the friend, accept on the other device, and start the game.

---

## Android app
Build it as described in `docs/ANDROID.md`. The app uses the same `API_URL` from the build, so build with the variable set:
```
API_URL=https://YOUR-RAILWAY-DOMAIN.up.railway.app PUBLIC_URL=https://YOUR-VERCEL-APP.vercel.app npm run build
npx cap sync android
```
On Windows PowerShell: `$env:API_URL="https://…"; $env:PUBLIC_URL="https://…"; npm run build`

## Environment variables reference
| Variable | Service | Required | Default | Purpose |
|---|---|---|---|---|
| `DATABASE_URL` | Railway | yes | – | PostgreSQL connection |
| `TOKEN_PEPPER` | Railway | yes | – | Secret used to protect account tokens (32+ characters, never change) |
| `ALLOWED_ORIGINS` | Railway | yes in production | – | Comma-separated sites allowed to connect |
| `NODE_ENV` | Railway | recommended | – | `production` |
| `TURN_SECONDS` | Railway | no | 20 | Time per turn before auto-play |
| `BOT_FILL_SECONDS` | Railway | no | 20 | Quick match wait before bots fill the seats |
| `PGSSL` | Railway | no | false | Set `true` only for an external database that needs SSL |
| `PORT` | Railway | automatic | 8080 | Set by Railway |
| `API_URL` | Vercel / Android build | for online play | – | Railway server address |
| `PUBLIC_URL` | Vercel / Android build | no | – | Website address for share links |
