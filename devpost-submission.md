# Devpost Submission Draft — #BuildHybridAI 2026

> Draft only — not submitted. Deadline: **Nov 30, 2026, 2:00 PM PT (= Dec 1, 07:00 JST)**.
> Platform to select: **Web (Chrome)**.
> Fill in the bracketed [links] before submitting.

---

## Project name

BuyOrWait — Hybrid AI Shopping Judge

## Tagline (one line)

Check the numbers before you buy — then ask AI for a second opinion, on-device first.

## Elevator pitch (short description)

BuyOrWait helps you pause before an impulse purchase. A transparent, deterministic scoring model
(budget impact, cost-per-use, necessity, and desire discounted for sale pressure) gives a first
verdict — Buy, Wait, or Don't buy — with every calculation shown. Then Firebase AI Logic hybrid
inference reviews the verdict: the prompt runs on-device with Gemini Nano when available
(fast and private), and falls back to a cloud Gemini model when it isn't. “Wait” verdicts are
saved to a waiting list and resurface after 48 hours, when hyperbolic discounting has cooled off.

## Full description

### Inspiration

Sale countdowns are engineered to make us decide fast. Behavioral economics has names for what
happens next — hyperbolic discounting, mental accounting, sunk-cost pressure — but that knowledge
rarely shows up at the moment of checkout. I originally built a small web tool that turns those
ideas into an explicit score, so the reasoning is visible instead of vibes. For #BuildHybridAI,
I rebuilt it around Firebase AI Logic so an AI second opinion can run privately on-device when
possible, without giving up the cloud model when it isn't.

### What it does

- You enter a product, its price, your monthly free budget, expected uses, months of use,
  whether you already own a substitute, how much you want it (1–10), and how soon the sale ends.
- A deterministic model scores four factors — budget impact (30%), cost efficiency per use (30%),
  necessity (20%), and desire adjusted for sale urgency (20%) — and returns Buy / Wait /
  Don't buy, with the full breakdown and reasons displayed. Nothing is hidden in a black box.
- An **AI second opinion** (Firebase AI Logic) reads the same numbers and responds in plain
  language: it can agree or push back, names the strongest factor, and ends with one concrete
  question to ask yourself before paying.
- “Wait” items go to a waiting list stored in localStorage and are flagged for re-evaluation
  after 48 hours.

### How I built it

- A single-page web app (HTML/CSS/vanilla JS), adapted from my existing Shopping Judge tool.
- All AI inference goes through **Firebase AI Logic** (Web SDK, Google AI backend).
  The generative model is created with `InferenceMode.PREFER_ON_DEVICE`, so prompts run
  on-device with Gemini Nano in Chrome when available and fall back to the cloud
  (gemini-3.5-flash-lite) otherwise — one call, hybrid by design.
- **App Check** is enabled as required by Firebase AI Logic. The submission build sets a
  fixed App Check debug token in code before the SDK initializes, and the same token is
  registered in the Firebase Console (reCAPTCHA Enterprise is supported via config for
  production).
- The deterministic scoring, waiting list, and re-evaluation flow run entirely locally.
- The interface is designed to an Apple-level standard: SF-style typography with tight
  tracking, a #f5f5f7 canvas with floating white cards, pill-shaped controls and primary
  actions, filled borderless inputs with a soft focus ring, a custom slider, an animated
  score ring and gradient breakdown bars, and a full dark-mode palette — responsive down
  to phone widths, with reduced-motion support.

### How Firebase AI Logic is used

Firebase AI Logic is the app's only AI path. The second-opinion feature builds a structured
prompt from the user's inputs and the model's scores, then calls `generateContent` on a model
configured for hybrid inference (`PREFER_ON_DEVICE`). This gives three concrete benefits:
privacy (the prompt can stay on the device), speed (no network round trip when the local model
answers), and availability (the cloud model answers everywhere else). The UI states which
infrastructure served the request and shows the on-device model's availability in the browser.

### Challenges I ran into

- Keeping the AI honest: the second opinion is only useful if it argues with the numbers
  instead of flattering the user, so the prompt forces it to name the strongest factor and
  to be allowed to disagree with the verdict.
- Wiring App Check and the hybrid mode into a no-build, single-file web app served from
  static hosting, with a graceful demo mode when Firebase is not configured yet.

### Accomplishments that I'm proud of

- A complete, coherent product — not just a tech demo: scoring, explanation, AI review,
  and a 48-hour cooling-off loop that closes the behavioral loop the app is about.
- The math is fully inspectable. Every score shows how it was calculated.

### What I learned

- Hybrid inference changes the privacy conversation for consumer AI: “your data may never
  leave the device” becomes a default, not a feature you bolt on.
- Deterministic models and LLMs are complements: the score keeps the AI grounded, and the
  AI makes the score feel like advice instead of a lecture.

### What's next

- Receipt/photo input so the price and product name can be captured instead of typed.
- Optional Firestore sync of the waiting list across devices, and a Chrome extension
  version that can judge a product directly on a shopping page.

### What was built during the submission period (existing app disclosure)

BuyOrWait is a significant update of my existing “Shopping Judge” web tool, rebuilt during
the submission period: the Firebase AI Logic integration (hybrid inference + App Check),
the AI second-opinion feature, and the English UI are new. The deterministic scoring model
and the 48-hour waiting-list concept carry over from the original tool.

## Built with

Firebase AI Logic · Gemini Nano (on-device, Chrome) · Gemini 3.5 Flash-Lite (cloud) ·
Firebase App Check · HTML/CSS/JavaScript · localStorage

## Links to fill in before submitting

- Live demo: [Firebase Hosting / GitHub Pages URL]
- Public repository: [GitHub URL — Apache-2.0 license, visible in About]
- Demo video (YouTube, ≤ 3 min, English or English subtitles): [URL]
  — recorded file ready: `demo.mp4` (1:38, 1080p, English narration with burned-in
  English subtitles; upload to YouTube and paste the URL here)

## Demo video (recorded, 1:38)

Real screens from the running app, English TTS narration, burned-in English subtitles:

1. (0:00–0:15) The problem: a sale countdown, an impulse buy.
2. (0:16–0:43) Enter a real purchase (wireless earbuds, ¥12,800, sale ends in 6 hours);
   verdict “Buy” at 77/100 with the full score breakdown — desire discounted ×0.6 for
   sale urgency.
3. (0:44–1:15) The AI second opinion via Firebase AI Logic hybrid inference:
   on-device Gemini Nano when available, cloud fallback otherwise; the AI reads the
   same scores and can disagree with the verdict.
4. (1:15–1:29) A borderline purchase (mechanical keyboard, 54/100) gets “Wait”, lands
   on the waiting list, and resurfaces after 48 hours.
5. (1:30–1:38) Recap: numbers first, AI second, decision yours.

Note: the AI panel is shown as the app presents it; the live second-opinion response
requires the Firebase project config (see README step 2) and is exercised in the live demo.
