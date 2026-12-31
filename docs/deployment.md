# Deployment

| App | Host | Configured in |
| --- | --- | --- |
| API | Render, Singapore | `render.yaml` |
| Admin | Vercel | `apps/admin/vercel.json` |
| Player | Vercel, as a second project | `apps/player/vercel.json` |

Deploy in this order, because each step needs an address from the one before. Every later push to the deployed branch updates all three.

## Before you start

- Keep the GitHub repository private.
- **Vercel's free Hobby plan is for non-commercial use only.** A business needs Pro.
- **Render's free plan is for trials only.** An instance sleeps after 15 minutes without requests, takes about a minute to wake, and may restart at any time. Change `plan` in `render.yaml` before real screens depend on it.
- MongoDB and Supabase settings are the same as in your `apps/api/.env`. Before you have real customers, create a separate database and bucket for production, so that local tests cannot change live screens.

## 1. API on Render

1. Choose **New > Blueprint** and connect the repository. Render reads `render.yaml`.
2. Enter the values it asks for:

   | Variable | Value |
   | --- | --- |
   | `MONGODB_URI` | As in `apps/api/.env` |
   | `SUPABASE_URL` | As in `apps/api/.env` |
   | `SUPABASE_SERVICE_ROLE_KEY` | As in `apps/api/.env` |
   | `CORS_ORIGINS` | `http://localhost:5173` for now. Step 4 replaces it. |

3. The first build fails if MongoDB Atlas does not let Render in. Open the service's **Connect** menu, copy the ranges from the **Outbound** tab, and add them in Atlas under **Network Access**. Then deploy again.
4. Open `https://<api>.onrender.com/api/v1/health/ready`. It must show `"database":"up"`.

## 2. Admin on Vercel

1. Choose **Add New > Project** and import the repository.
2. Set **Root Directory** to `apps/admin`. Leave the build settings alone.
3. Add the environment variable `NEXT_PUBLIC_API_BASE_URL` = `https://<api>.onrender.com/api/v1`.
4. Deploy, open the address and sign in with your existing account.

## 3. Player on Vercel

1. Import the same repository again, as a second project.
2. Set **Root Directory** to `apps/player`.
3. Add the environment variable `VITE_API_BASE_URL` = `https://<api>.onrender.com/api/v1`.
4. Deploy. The player shows "Connecting to the server…" until the next step is done.

## 4. Let the player use the API

In Render, open the service's **Environment** page and set `CORS_ORIGINS` to the player's address, such as `https://<player>.vercel.app`, **without a slash at the end**. Separate several addresses with commas. Save and deploy.

The player shows a pairing code when everything works.

## Check

1. Open the player in a private window. It must not ask for a Vercel login. If it does, turn off **Deployment Protection** for production in that Vercel project.
2. Pair it, assign a playlist and wait until it plays.
3. Reload once, disconnect the network and reload again. It must still play.

## Changing settings later

- `NEXT_PUBLIC_` and `VITE_` variables are built into the pages. Redeploy after changing them.
- TVs store the player for one address. If that address changes, every TV must be paired again, so set up your own domain before you install many TVs.
- TVs load a new version of the player when they restart. Use **Restart player** on the device page.
- Run one API instance only. Rate limits are counted in its memory.

## Problems

| What you see | Likely cause |
| --- | --- |
| Render build: `Invalid environment configuration` | A variable is missing or misspelled |
| Render build stops at the indexes with a connection error | Atlas does not allow Render's addresses |
| Player stays at "Connecting to the server…" | Wrong `CORS_ORIGINS` or `VITE_API_BASE_URL`, or the API is asleep |
| Admin shows an error page at sign-in | Wrong `NEXT_PUBLIC_API_BASE_URL`, or the API is asleep |
| Vercel blocks the deployment because of the commit author | On Hobby, the GitHub account that made the commits must be connected to your Vercel account |
