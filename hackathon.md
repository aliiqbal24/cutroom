# Hackathon log

- **Project:** Cutroom
- **Event:** Build Break
- **What it does:** Finds the shots in a rough cut, prices a Hedra remake and fits it to a budget with the fewest model changes.
- **Live app:** not deployed
- **Repo:** none
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** none
- **Partner stack:** convex, hedra
- **Convex features:** schema, indexes, queries, mutations, actions, crons, realtime subscriptions
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-22T10:25:00Z
- **Last updated:** 2026-12-22T10:55:44Z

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
