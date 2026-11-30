# BuyOrWait — Hybrid AI Shopping Judge

A web app for the **#BuildHybridAI 2026** hackathon (Firebase / Devpost).

Before you buy, check the numbers — then ask AI for a second opinion.
A transparent deterministic model scores your purchase (budget impact, cost-per-use,
necessity, desire discounted for sale pressure) and returns **Buy / Wait / Don't buy**
with the full calculation shown. **Firebase AI Logic hybrid inference** then reviews
the verdict: on-device with Gemini Nano (Chrome) when available, cloud Gemini otherwise.

Platform: **Web (Chrome)**. All AI inference goes through Firebase AI Logic.

## Files

| File | Purpose |
|---|---|
| `index.html` | The whole app (UI + scoring model + Firebase AI Logic integration) |
| `firebase-config.js` | Your Firebase web app config (**placeholder — fill in, step 2**) |
| `devpost-submission.md` | English draft text for the Devpost submission form |
| `demo.mp4` | Recorded demo video (1:38, 1080p, English narration + burned-in subtitles) — upload to YouTube |
| `video-assets/` | Screenshots, narration script/audio and subtitle file used to build `demo.mp4` |
| `LICENSE` | Apache License 2.0 (required: public repo with a visible open-source license) |

## Current state

- The scoring model, verdict UI, and 48-hour waiting list work **right now**, offline,
  with no setup: open `index.html` in a browser (or serve the folder, see below).
- The AI second opinion needs a Firebase project (step 2). Until the config is filled in,
  the app runs in demo mode and the AI panel explains what is missing.
- The demo video is recorded (`demo.mp4`, built from real app screens in `video-assets/`).
- Not yet done (needs the entrant, see "Submission checklist"): Firebase project creation,
  App Check debug-token registration, public hosting, public GitHub repo, YouTube upload
  of the demo video, Devpost submission.

## Setup

### 1. Run locally

```bash
cd buildhybridai
python3 -m http.server 8000
# open http://localhost:8000 in Chrome
```

### 2. Create a Firebase project and enable AI Logic (entrant only — needs your Google account)

1. Go to the Firebase Console and create a project (any name, e.g. `buyorwait`).
2. Add a **Web app** to the project and copy its config object.
3. Paste the values into `firebase-config.js` (replace every `YOUR_...` placeholder).
4. In the console, open **Build → AI Logic** and get started with the
   **Gemini Developer API** (the free Spark tier is enough for text inference).
5. App Check (required by Firebase AI Logic):
   - **Quick path for the hackathon:** reload the app in Chrome, open DevTools Console,
     and copy the App Check **debug token** the SDK prints. In the Firebase Console go to
     **App Check → Apps → (your web app) → Manage debug tokens** and register it.
   - Production path: register a reCAPTCHA Enterprise key and put it in
     `appCheckSiteKey` in `firebase-config.js`.

### 3. Verify the AI path

Reload the app, judge any purchase, and click **“Ask AI for a second opinion.”**
The status line reports the on-device Gemini Nano availability in your Chrome and
confirms the answer came through Firebase AI Logic (hybrid: on-device preferred,
cloud fallback). On-device inference needs a Chrome build with Gemini Nano available;
everywhere else the cloud model answers — both paths go through the same SDK call.

### 4. Host it (pick one)

- **Firebase Hosting:** `npm i -g firebase-tools`, `firebase login`, `firebase init hosting`
  (public directory: this folder), `firebase deploy`.
- **GitHub Pages:** push this folder to a public repo and enable Pages on the branch.

Either way you get the live-demo URL the Devpost form asks for (strongly encouraged).

## Submission checklist (#BuildHybridAI 2026)

Deadline: **Nov 30, 2026, 2:00 PM PT = Dec 1, 07:00 JST.** No extensions; the submission locks.

- [ ] Firebase project created; AI Logic enabled; config pasted; App Check debug token registered
- [ ] AI second opinion verified working in Chrome
- [ ] App hosted; live URL noted
- [ ] Code pushed to a **public** GitHub/GitLab repo with `LICENSE` (Apache-2.0) visible in About
- [x] Demo video recorded (`demo.mp4`, 1:38 ≤ 3 min, English narration + burned-in
      subtitles, shows the app running; contents in `devpost-submission.md`)
- [ ] Demo video uploaded publicly to YouTube — upload early, processing can take time
- [ ] Devpost form filled from `devpost-submission.md`; platform **Web (Chrome)** selected
- [ ] Submit **before** the deadline; edits are impossible afterwards

## How it works

**Scoring model** (deterministic, fully shown to the user):
`total = 0.30·budget + 0.30·efficiency + 0.20·necessity + 0.20·desire(adjusted)`.
Desire is discounted when a sale deadline creates urgency (hyperbolic discounting).
Verdicts: ≥ 65 Buy, ≥ 45 Wait, otherwise Don't buy; price above the monthly free
budget is an automatic Don't buy. “Wait” items are stored locally and resurface
after 48 hours.

**AI second opinion:** the inputs and scores are sent as a structured prompt to a
Firebase AI Logic generative model created with `InferenceMode.PREFER_ON_DEVICE`,
so the prompt runs on-device (Gemini Nano) when available and falls back to the
cloud model (gemini-3.5-flash-lite) otherwise.
