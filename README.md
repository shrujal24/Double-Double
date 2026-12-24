# 🍁 Double Double

A cross-Canada arcade racer. Drive a **moose-antlered pickup truck** from downtown **Toronto** (summer) past **Niagara Falls**, through
**Montréal** (fall) and **Calgary** (winter) to **Vancouver** (rainy spring) against the clock, with the cops on your tail.

- Knock over cones, cyclists, delivery riders, geese and raccoons for combo points.
- Grab ☕ Double Doubles and 🍩 Tom-bitz to refill your boost.
- Dodge red streetcars, GO buses, STM buses, snowplows and the moose.
- Sign in with Google to get on the **Top 50** leaderboard.
- Works on phones, tablets, laptops and desktops (touch controls + keyboard).

All brand names in the game are parodies. Game ideas and future features are in [IDEAS.md](IDEAS.md).

## Play it locally

No build step and no installs. It's plain HTML + JavaScript with Three.js included in `vendor/`.

```bash
cd double-double
python3 -m http.server 8000
# open http://localhost:8000
```

(Opening `index.html` directly from the file system won't work because browsers block JavaScript modules there.)

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Gas | ↑ / W | automatic |
| Brake | ↓ / S | ■ |
| Steer | ← → / A D | ◀ ▶ |
| Boost | Space | ⚡ |
| Horn | H | 📯 |
| Mute | M | pause menu |
| Pause | P / Esc | ❚❚ |

## Put it online (free)

Any static host works. The easiest options are:

- **Netlify Drop**: drag the folder onto https://app.netlify.com/drop.
- **Firebase Hosting**: you need Firebase for the leaderboard anyway (see below). Run `npm i -g firebase-tools`, then `firebase init hosting` (public directory = `.`), then `firebase deploy`.
- **GitHub Pages**: repo Settings → Pages → Source "Deploy from a branch" → `main` / `(root)` → Save. The game appears at `https://shrujal24.github.io/double-double/` after a minute.

## Set up the online leaderboard (Google + X sign-in)

The live game already uses the free Firebase project `double-double-game` (Google sign-in on, database in Toronto).
The steps below are how it was set up, for a copy of the game. X is still to do: once its provider is enabled in
Firebase, set `xSignIn` to `true` in `src/firebase-config.js`. When you change `firestore.rules`, publish them in the console too.

1. Go to https://console.firebase.google.com and create a project (e.g. `double-double`).
2. **Build → Authentication → Get started.** Under *Sign-in method*:
   - Enable **Google**.
   - Enable **Twitter**. It asks for an API key and secret. Create an app at https://developer.x.com, turn on
     *User authentication* (OAuth 1.0a, "Request email" optional), and paste the **callback URL** Firebase shows you
     into the X app settings.
3. **Authentication → Settings → Authorized domains**: add the domain where the game is hosted
   (e.g. `yourname.github.io` or your Netlify domain). `localhost` is there by default.
4. **Build → Firestore Database → Create database** (production mode). Open the **Rules** tab, paste the
   contents of [`firestore.rules`](firestore.rules), and publish.
5. **Project settings → Your apps → Web app (</>)**: register an app and copy the `firebaseConfig` object.
   Put it in [`src/firebase-config.js`](src/firebase-config.js).
6. Reload the game. The Leaderboard now shows the online Top 50, and players can sign in after a race.

Players who don't sign in are asked for a name before their first race; without one they appear as Guest 1, Guest 2 and so on. This needs the *Anonymous* provider switched on under Authentication → Sign-in method. Rude names are refused in `src/leaderboard.js` and again in the rules. Each player keeps one entry (their best score). The rules reject impossible scores, but any browser game's score can be
faked by a determined cheater. If the game gets popular, move score checks to a Cloud Function.

## Swap in your own art (ChatGPT, etc.)

Everything is drawn in code, so the game runs with zero image files. To add your own art:

- **Title screen poster**: save it as `assets/title-art.webp` (landscape, about 1920×1080). It's used automatically.
- **Shop signs and billboards**: edit the `SHOPS` and `BILLBOARDS` lists in `src/world.js`.
- **Truck colour and antlers**: `pickupTruck()` in `src/models.js`.
- **Rivals' names and colours**: `RIVALS` in `src/entities.js`.

## Project layout

```
index.html            UI screens and HUD
style.css             all styling (responsive)
src/main.js           game loop, physics, camera, HUD, menus, post-processing
src/track.js          the route (Toronto → Vancouver) and road maths
src/world.js          scenery, cities, seasons, landmarks, weather
src/entities.js       rivals, traffic, cyclists, hazards, pickups
src/models.js         low-poly 3D models (truck, buses, moose, CN Tower…)
src/textures.js       signs, road and building textures painted on canvases
src/audio.js          synthesized engine, sound effects and music
src/leaderboard.js    Firebase sign-in + Top 50 (local fallback)
src/firebase-config.js  Firebase project settings
src/schools.js        universities, points and the school board
src/purse.js          maple coins, saved points and the player's profile
src/daily.js          Daily Drive: one twist a day, streaks and the day's board
src/ghost.js          Beat my ghost: recorded runs and challenge links
src/finale.js         the crowd and flags after the finish line
src/radio.js          the songs, and your own songs on your device
firestore.rules       security rules for the leaderboard
vendor/               Three.js (MIT licence)
```

## Race friends

`worker/index.js` is a small Cloudflare Worker with one Durable Object per race link (`/room/CODE`), for up to four players. It passes on where the trucks are (11 bytes, eight times a second), starts everybody at the same moment and keeps the order of the finish. `src/friends.js` is the browser's side. On the free plan there is room for roughly 250 full races a day; when it is used up, only this mode stops until midnight UTC. Try it locally with `npm run build` and `npx wrangler dev`.

## Performance

- Models lazy-load in priority order (the downtown start set first, then the rest, four at a time).
- Street blocks are built and merged on separate frames, at most one per frame, so there is no hitch.
- Small props and pedestrians are hidden beyond about 240 m / 170 m; people are welded into a few meshes.
- Render resolution and shadow refresh adapt to the frame rate automatically.

## The copies for CrazyGames and YouTube

`node tools/portal/build.mjs crazygames` and `node tools/portal/build.mjs youtube` build `dist/double-double-crazygames.zip` and `dist/double-double-youtube.zip`: the same game without sign-in, sharing, visitor counting and full screen buttons, and with made-up names for every real school, team, transit company and person (`tools/portal/names.mjs`). The build stops if a real name is left. Run it again and upload the new zip after changing the game.

- **CrazyGames**: before it goes from Basic to Full Launch it still needs their ads and their account saves.
- **YouTube Playables**: opens the home page first and prepares the road behind it (`QUICK`), keeps progress with YouTube instead of in the browser (`tools/portal/start.js`), pauses and mutes when YouTube says so, and has no links to other sites. Their ads are not in it yet.
