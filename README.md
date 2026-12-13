# Project Godview

Godview is an interactive world event explorer. The globe uses an orthographic 3D projection, a Natural Earth basemap, and Canvas 2D rendering. The dashboard starts with source-backed historical case studies so the globe and timelines are ready offline.

## Run

With Node.js 22 or above, run `npm start` or `node server.mjs` from this directory. Open http://127.0.0.1:4173. There are no package installs or API keys.

- **Case studies** follows the Tonga eruption and its Pacific effects, the CrowdStrike outage, and the Suez Canal blockage. Play or scrub the timeline, select a marker or feed entry, and inspect the source attached to each relationship.
- **Live feeds** pulls USGS earthquakes, NASA EONET reports, CISA catalog notices, US severe weather alerts, and selected GDELT headlines. Use Sources to see availability. Each provider has different coverage and timing.
- **Globe** Drag or use the arrow keys to rotate. Scroll or use plus and minus to zoom. Markers represent the locations described in each event. When nearby pins overlap, use the leader lines to identify the underlying points.
- **Share a case** by copying the address after selecting a case or event. The fragment identifies the case and selected event.

Run `npm test` or `node --test` to validate event normalization and historical relationships. Run `node bundle.mjs` to produce the single-file offline demo. The HTML demo runs directly in modern Chrome, Edge, or Firefox, with all geographic and case data embedded. Live requests in a static deployment or file preview depend on the upstream CORS policy. The local Node server supplies a same-origin feed proxy with a five-minute cache and fixed upstream endpoints. The live dashboard refreshes while the tab is visible.

## Data

Archived case studies are curated. Closely spaced place markers may be offset for selection. A dashed arc indicates reported partial attribution. Live headlines are indexed reports, alerts are provider signals, and CISA catalog additions describe known exploitation without an incident location. News markers point to a place matched in a headline. Links in each event open its own evidence. Geographical and provider coverage vary by source.

Basemap from [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) (public domain), 1:110m land, via the [Natural Earth vector repository](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson). The bundled artifact contains simplified coastlines and a derived land dot grid.


## Hosting

See [deployment and updates](hosting/DEPLOY.md) for the public Cloudflare deployment, private Git source, and repeatable release workflow.

The public GitHub Pages release runs from the \`main\` branch. The Pages workflow validates changes, pulls current records from the public providers, and publishes \`dist\`. Direct browser feeds check again while the tab is visible. The scheduled publisher snapshots run every ten minutes when GitHub allocates a runner. External publisher and platform timing varies.
