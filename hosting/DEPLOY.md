# Release Project Godview

## Cloudflare Workers Free

Godview can serve its public interface and a same-origin live-feed proxy from a single Cloudflare Worker. The linked GitHub source repository can be private.

1. Connect the GitHub repository in **Cloudflare Workers & Pages → Create application → Import a repository**. Grant repository access only to the Godview repository. Use the Workers Free plan.
2. Use `main` as the production branch and the repository root as the root directory. Set the build command to `node --test` and use the deploy command `npx --yes wrangler@4 deploy`. Wrangler reads the source, asset binding, and routing in `wrangler.jsonc`.
3. Use the public Workers URL from Cloudflare. Check the globe, `/api/version`, and `/api/feeds/usgs`, then open Live feeds and inspect Sources. The version endpoint identifies the running Worker revision.

## Update an existing deployment

Open a branch and edit the same source files. Run `node --test` and `node bundle.mjs`, then push the branch. The GitHub workflow checks the branch. Enable non-production builds in Workers Builds for previews. Merging to `main` triggers the configured production deployment and keeps the same public URL. Verify the Worker deployment and feed status after the rollout. If needed, use Cloudflare's deployment history to roll back.

No API keys are needed for these feeds. Tokens used to authenticate GitHub and Cloudflare belong in the host account, outside source control. The live endpoints use fixed upstreams and report a provider failure independently. The globe and case studies are served as static files even when an upstream feed is unavailable.


## Live aircraft on the GitHub Pages site

Browsers cannot read any free aircraft feed directly, so live planes need a small server that can. Either option works. Afterwards, set `relay` in `dist/config.js` to its address and publish.

- **A running server** (`server.mjs`) is best. It sweeps the sky all day, one aircraft type at a time, and answers `/api/aircraft` with every aircraft it knows. `hosting/space` holds the two files for a Hugging Face Docker Space. Any host that runs Node 22 works with `HOST=0.0.0.0 GODVIEW_SHARED=1 node server.mjs`.
- **The Cloudflare Worker** answers `/api/aircraft/{query}`, one query at a time with a four-minute cache, and the browser does the sweeping.

adsb.lol accepts about a dozen requests a minute, so both go through the busiest aircraft types first and draw planes along their last known course between updates.
