# Project Godview

Godview is a live planet in the browser. One WebGL globe shows aircraft, ships, every active satellite, news, disasters, weather alerts, cyber reports, rocket launches and the aurora, over an Earth lit by the real position of the sun.

Every layer has a sidebar. Its options are filters: with none chosen the layer shows everything, and each choice narrows the globe, the list and the counts together. Filters combine across a layer (kind *and* flag), and several choices in one group widen it (tanker *or* cargo).

## Run

With Node.js 22 or above, run `npm start` or `node server.mjs` from this directory. Open http://127.0.0.1:4173. There are no package installs or API keys.

- **Click** anything for its details, picture and links to the original report. Click empty ground to see what is around that spot.
- **Follow** a ship, aircraft or satellite. Satellites draw their next lap and the area they can see. Ships draw their recent track.
- **Time strip** Drag across it to limit reports to a window.
- **Search** with `/`. **Tour** flies through the biggest stories. **Above me** uses your location, only when pressed.
- **Stories** replays the Tonga, CrowdStrike and Suez case studies with their evidence.
- **Earth** switches daylight, yesterday's satellite picture, the aurora, borders and news links.

Run `npm test` or `node --test` to validate event normalization and historical relationships. Run `node bundle.mjs` to produce the single-file offline demo. The HTML demo runs directly in modern Chrome, Edge, or Firefox, with all geographic and case data embedded. Live requests in a static deployment or file preview depend on the upstream CORS policy. The local Node server supplies a same-origin feed proxy with a five-minute cache and fixed upstream endpoints. The live dashboard refreshes while the tab is visible.

## Data

| Layer | Source | How it reaches the browser |
| --- | --- | --- |
| Satellites | [CelesTrak](https://celestrak.org/) active catalog | Direct, cached four hours, then calculated on the device with SGP4 |
| Ships | [Open Waters AIS](https://openwaters.io/ais/) | Direct, every two minutes, denser as you zoom |
| Cruise ships | A named roster of 239 ships from 16 groups of lines, tracked by identifier through Open Waters | Direct, including ships last heard up to a week ago |
| Aircraft | [adsb.lol](https://adsb.lol/) (ODbL) | Through the relay. Without one, from the last Pages snapshot, shown in grey with its age |
| News | 26 publishers' RSS feeds and GDELT | Direct where allowed, otherwise through [rss2json](https://rss2json.com/), plus Pages snapshots |
| Disasters, weather, cyber | USGS, NASA EONET, GDACS, US National Weather Service, CISA | Direct, plus snapshots |
| Launches, aurora | Launch Library 2, NOAA SWPC | Direct |
| Pictures and routes | Planespotters.net, Wikipedia, adsbdb | Direct, when something is selected |

Free aircraft feeds do not allow browser access, so live planes need `hosting/worker.mjs` or a running `server.mjs` (see `hosting/DEPLOY.md`). Put its address in `dist/config.js`. `npm start` includes the same relay on your own computer.

Coverage is not complete. Receivers are mostly on land, so the open ocean looks emptier than it is, and some vessels and aircraft do not transmit. Satellite heights are compressed so every orbit fits on screen. News is placed by the location named in its headline, and an arc joins places named together. Weather alerts without a map shape sit at the middle of their state.

Earth imagery is from NASA and borders are from Natural Earth, both public domain. Bundled libraries in `dist/vendor`: three.js and satellite.js (MIT), vector-tile and pbf (BSD-3-Clause). Fonts: Saira and Marcellus (SIL Open Font License).

## Hosting

See [deployment and updates](hosting/DEPLOY.md) for the public Cloudflare deployment, private Git source, and repeatable release workflow.

The public GitHub Pages release runs from the \`main\` branch. The Pages workflow validates changes, pulls current records from the public providers, and publishes \`dist\`. Direct browser feeds check again while the tab is visible. The scheduled publisher snapshots run every ten minutes when GitHub allocates a runner. External publisher and platform timing varies.
