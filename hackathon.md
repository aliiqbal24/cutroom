# Hackathon log

- **Project:** Cutroom
- **Event:** Build Break
- **What it does:** Finds the shots in a rough cut, prices a Hedra remake and fits it to a budget with the fewest model changes.
- **Live app:** https://aliiqbal24.github.io/cutroom/
- **Repo:** https://github.com/aliiqbal24/cutroom
- **Frontend:** Other
- **Convex deployment:** https://majestic-lark-422.convex.cloud
- **Components:** none
- **Partner stack:** convex, hedra
- **Convex features:** schema, indexes, queries, mutations, actions, crons, realtime subscriptions
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-22T10:25:00Z
- **Last updated:** 2026-12-22T23:25:11Z

## Partner evidence

- **Convex:** refreshes the model catalog, validates plan revisions, pushes edits to subscribed clients and expires rooms (`convex/models.ts`, `convex/rooms.ts`, `convex/schema.ts`, `convex/crons.ts`, `src/main.tsx`)
- **Hedra:** reads four public v3 model schemas, parses pricing for six routes, exports requests and provides optional per-shot estimates in the handoff script (`shared/hedra.ts`, `src/pack.ts`, `src/preflight.mjs`, `scripts/contracts.mjs`)

## Log

### 2026-12-22 - 00c4b33

Built the budget solver and synced pricing from api.hedra.com through a Convex action. Added indexed review rooms and revision checks. Compared each point in the cost curve with 46,656 possible allocations for the sample (`shared/plan.ts`, `convex/rooms.ts`, `tests/core.test.mjs`).

### 2026-12-22 - f4a1e4c

Built local cut detection, an editable timeline, a view of unused seconds and a downloadable operator pack. Schema validation caught an aspect-ratio field that Vidu forbids when conditioning on a start image. Checked 492 combinations against the live schemas. No model jobs ran (`src/media.ts`, `src/main.tsx`, `src/pack.ts`, `scripts/contracts.mjs`).

### 2026-12-22 - 5b67038

Added sequential WebCodecs decoding and a portable project format. Verified the finished film imports as seven shots, the estimate survives export and reopening, and a second browser updates the first through local Convex (`src/decode.ts`, `scripts/browser.mjs`).

### 2026-12-22 - 8846211

Made a 516-frame Blender short and a one-minute narrated walkthrough using real browser captures. The close-up at 8.75 seconds lasts two seconds but needs a four-second Veo request. The sample preserves its edit and cuts projected spending from $6.00 to $3.366 (`public/film/signal.mp4`, `public/demo.mp4`, `public/demo.vtt`).

### 2026-12-22 - 6324ba1

Published the GitHub Pages preview. Checked play, split, undo, budget fitting, ZIP export, video import and project round trip against the live URL. The first preview read Hedra directly and supported file exchange. Realtime rooms were tested separately on local Convex (`scripts/browser.mjs`, `src/main.tsx`).

### 2026-12-22 - 8ab89b9

Connected GitHub Pages to the production Convex deployment. The initial catalog refresh found all six Hedra options. Verified that an extra take in a second browser changed the first browser’s estimate from $3.366 to $4.166. Repeated the seven-shot import and ZIP round trip on the production site. The 60-second video loaded with 26 English caption cues (`convex/models.ts`, `convex/rooms.ts`, `scripts/browser.mjs`, `public/demo.vtt`).
