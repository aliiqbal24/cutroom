[![Cutroom — A shot budget for Hedra](public/cover.jpg)](https://aliiqbal24.github.io/cutroom/?demo)

# Cutroom

[Open the editor](https://aliiqbal24.github.io/cutroom/) · [Watch the 60-second demo](https://aliiqbal24.github.io/cutroom/?demo) · [Watch The Last Broadcast](https://aliiqbal24.github.io/cutroom/film/signal.mp4) · [Build log](hackathon.md)

A two-second blink can cost four seconds of video generation. Cutroom takes a rough cut, finds the hard cuts in your browser and turns them into a shot-by-shot plan for Hedra. You can decide where to spend before anyone runs a model.

**Try it together.** Open Share → Create room and paste the link into a second window. You can change the plan from either window without sending your footage to a server.

## Try it in a minute

1. Play the sample. At 00:08.75 the little orange operator blinks. Click **Unused** to see where the extra 8.5 seconds come from.
2. The director has locked the opening shot. Leave the budget at $3.50 and choose **Fit to budget**. Review the four proposed changes. The edit stays 21.5 seconds.
3. Apply the changes. Choose **Share** to save an independent .cutroom plan. Or start a room and open the link in a second window. On shot 04, add a take. Watch the other window update.
4. **Export pack** downloads the plan, JPEG references, trim list and Hedra requests. The editor has no job-submission code and needs no API key.

Try **Open cut → Rescan cut** or drop in your own video (up to 120 seconds, 240 MB and 60 shots). Use H.264 MP4 for broad compatibility. The app supports 16:9, 9:16 and square. Click the ruler to seek, press S to split and use Join to combine adjacent shots. Local plans persist in this browser. Reattach your file after reloading.

## Where the numbers come from

At the recording’s catalog rates, the original seven Veo 3 requests total 30 seconds at 20¢ per second, without generated audio. Here’s the fitted version, one take per shot.

| Shot | Edit | Generation | Route | Estimate |
| --- | ---: | ---: | --- | ---: |
| 01 · locked | 3.50 s | 4 s | Veo 3 | $0.800 |
| 02 | 2.25 s | 3 s | Vidu Q3 Turbo | $0.231 |
| 03 | 3 s | 3 s | Vidu Q3 Turbo | $0.231 |
| 04 | 2 s | 2 s | Vidu Q3 Turbo | $0.154 |
| 05 | 3.25 s | 4 s | Veo 3 | $0.800 |
| 06 | 3 s | 4 s | Veo 3 | $0.800 |
| 07 | 4.50 s | 5 s | Kling 2.6 Pro | $0.350 |
| **Total** | **21.50 s** | **25 s** | **Four swaps** | **$3.366** |

The live rates can change. Our locked-opening test independently enumerates all 46,656 choices. The cheapest three-change plan still costs $3.935, so four changes are necessary at this cap.

- **Hedra** · [Model API](https://api.hedra.com/v3/models) → [contract adapter](shared/hedra.ts) → [request builder](src/pack.ts). Each route uses the model’s durations, supported ratios, resolution, audio controls, quality tier and parsed USD pricing. Unrecognized price formats are excluded. One nuance the tests caught is that Vidu requires the aspect ratio in text mode and forbids it with a start frame.
- **Convex** · [Action](convex/models.ts) refreshes the catalog [every six hours](convex/crons.ts). Subscribed clients receive updates. [Room mutations](convex/rooms.ts) check the revision before writing, recalculate the quote and publish the plan atomically. A stale edit loses the race and the editor sees the other revision. Each room expires in seven days. A cleanup job runs every 15 minutes.
- **Optimization** · [Dynamic program](shared/plan.ts) keeps the cheapest partial plan for each number of changed models. The first feasible count wins. Ties favor less unused video, then fewer changes of model family. Money uses integer thousandths of a dollar. The solver never infers artistic quality from price.
- **Detection** · [Local decoder](src/media.ts) uses [sequential WebCodecs decoding](src/decode.ts) with a motion-adaptive RGB difference threshold. When unavailable it samples frames and bisects candidate boundaries. Fades, flashes and very fast montages can fool it. Review the result. Long takes are split to respect the longest supported generation.

## Privacy and costs

Anyone with a room link can edit. Share only with trusted collaborators. The link secret is in the URL fragment. Sharing sends the plan, title, file fingerprint, prompts and timing to Convex. Original footage and frame JPEGs stay local. Save a .cutroom file to keep independent copies. The app keeps one working plan per browser. Opening a new cut replaces it. Imported footage starts with a generic motion prompt you should edit.

The [Hedra rate card](https://www.hedra.com/docs/pages/developer/v3/billing) is an estimate for a 1080p remake with the original soundtrack retained during editing. Different models may produce very different images. No generation, uploads to Hedra or wallet transactions occur in the app. If the catalog service is unreachable the editor can read Hedra directly or use a dated bundled snapshot. Export stops after seven days without fresh pricing.

Unzip the pack and run `node preflight.mjs` for an offline summary. The optional `--estimate` mode requires your own HEDRA_API_KEY and sends text request bodies to Hedra’s estimate endpoint. For conditioning, the pack includes separate templates with placeholder URLs. Only attach a reference if you hold the necessary rights. Always re-estimate the final input. Running actual jobs separately costs money.

## Run locally

Node 24+, npm, Chromium for browser tests. No Hedra credentials needed.

```sh
npm ci
npx convex dev
```

In a second terminal, once the deployment is ready, run

```sh
npx convex run models:sync
npm run dev
```

The Convex CLI writes the development URL to .env.local. For a hosted build, set VITE_CONVEX_URL to your deployment URL before running `npm run build`. Serve dist over HTTPS. The backend and frontend are independent.

```sh
npm run check
npm test
npm run test:contracts
ROOM_TEST=1 npm run test:browser
```

The contract test fetches four public model schemas and validates all supported request shapes. Browser tests assume the recorded catalog rates, an active Vite server, and Chromium at /usr/bin/chromium (override CHROME_PATH). Room tests create an expiring test plan. Regenerate the fallback with `node scripts/catalog.mjs` after reviewing contract changes.

## Production notes

*The Last Broadcast* is an original animated miniature made in Blender for this project. The sample and the walkthrough use an original score with sounds from [Versilian Studios Community Edition](https://github.com/sgossner/VSCO-2-CE). The walkthrough uses synthetic narration. Built through human and AI collaboration for Build Break.
