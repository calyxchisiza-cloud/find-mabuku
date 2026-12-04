# Mabuku Mobile implementation plan

## Product approach

Mabuku Mobile is a portrait-first Expo/React Native app for Malawi’s rights-reviewed learning library. It shares the existing production Mabuku backend through its public tRPC API and file proxy. The app never connects directly to the production database or storage bucket and never bundles production secrets. Native requests use `https://find-mabuku.vercel.app`; Expo Web uses a small local server proxy so Preview remains usable despite the production API’s lack of CORS middleware.

The first release prioritizes the verified production surface: browse, search, filter, inspect, save, and open real books and papers. Saved items use the authenticated API when a bearer session exists and a device shelf as a graceful offline fallback while the production OAuth mobile exchange is not yet configured. Contribution forms call the existing paper submission endpoint. AI study tools remain intentionally out of the primary navigation until the production LLM gateway is configured.

## Design

**Design Movement:** editorial study-room calm, translating the website’s quiet green/paper identity into a tactile mobile reading companion.

**Core Principles:** calm over clutter; real content over decoration; inclusive characters and subjects; generous one-handed touch targets.

**Color Philosophy:** `#FAF7F0` paper keeps long reading sessions warm and low-glare. `#23483A` primary green signals trust and focus. Mint and sage create soft wayfinding surfaces. A controlled orange accent borrows the supplied reference’s energy for CTAs, progress marks, and small moments of encouragement without turning the experience feminine-coded.

**Layout Paradigm:** a vertical editorial shelf rather than a centered dashboard. Home begins with a strong reading invitation, then spills into horizontal shelves, filter rails, and stacked resource cards. Details use a cover-led “open the book” composition. Bottom navigation keeps the main actions within thumb reach.

**Signature Elements:** dark-green reading-room hero blocks; small paper labels with hand-drawn-feeling accent strokes; inclusive paired learner illustrations built from simple ink-like forms and varied silhouettes.

**Interaction Philosophy:** every tap either gets the learner closer to a resource or makes the current state clearer. Search and filters stay visible. Saving is optimistic and local-first when accounts are unavailable. Empty states explain what to do next instead of blaming the user.

**Animation:** use short, low-amplitude fades and 180–240ms card/selection transitions. Avoid bounce-heavy motion. Press states slightly reduce opacity and lift the card by one or two pixels on native; loading uses quiet shimmer-like blocks rather than spinners everywhere.

**Typography System:** Playfair-style serif treatment for major editorial headings and DM Sans/system sans for metadata, controls, and body copy. In the fixed starter, the implementation uses platform-safe serif/sans fallbacks so the app works without downloading fonts at runtime.

**Brand Essence:** Find Mabuku is the careful, free learning library for students, teachers, and lifelong learners across Malawi — grounded, generous, focused. Personality: calm, resourceful, welcoming.

**Brand Voice:** headlines are direct and encouraging, never sugary. Example lines: “Make room for a better study session.” “Pick up where your next good answer begins.”

**Wordmark & Logo:** reuse the supplied Mabuku lockup and mark from the public brand kit. The square green mark anchors the native icon, while the full lockup appears in the mobile header and profile surface.

**Signature Brand Color:** Mabuku primary green `#23483A`.

## Architecture

- `app/(tabs)/index.tsx`: editorial home with live stats, featured resources, form shortcuts, subject shelf, and search entry.
- `app/(tabs)/library.tsx`: live unified catalog, search, category/form/subject filters, and result cards.
- `app/(tabs)/saved.tsx`: saved shelf from the authenticated API or device fallback.
- `app/(tabs)/profile.tsx`: account state, contribution entry point, rights model, and app identity.
- `app/book/[key].tsx`: resource detail screen with real metadata, rights-reviewed state, related resources, save action, and reading action.
- `app/reader/[key].tsx`: reading room handoff for the hosted proxy/source URL with a clear document state and open action.
- `app/contribute.tsx`: real paper submission form backed by `papers.submit`.
- `components/mabuku.tsx`: shared visual primitives, inclusive illustration, cover art fallback, filters, and cards.
- `lib/mabuku-api.ts`: typed catalog normalization, tRPC HTTP adapter, cover/reader URL helpers, authenticated save calls, and device shelf fallback.
- `server/_core/index.ts`: browser-safe proxy for the public Mabuku tRPC API.
- `constants/mabuku.ts`: brand tokens, API base, and display vocabularies.

## Backend and storage integration

The app consumes `papers.list`, `resources.list`, `library.saved.keys`, `library.saved.list`, `library.saved.toggle`, `submissions.mine`, and `papers.submit` when available. A hosted document is opened through `/manus-storage/<public key>`; source-linked items use their declared source URL. Covers use `/covers/resource-<id>.jpg` or `/covers/paper-<id>.jpg` with an on-brand placeholder when no cover exists. No S3 credentials, database credentials, JWT signing secrets, or LLM keys are shipped to the client.

## Serving

The fixed Mobile starter remains Expo Router + React Native + TypeScript + NativeWind with Metro on 8081 and the API server on 3000. The two listeners are declared through the managed runtime configuration. TypeScript diagnostics remain host-managed. The existing starter identity and bundle identifiers are preserved; native brand files are updated to use the Mabuku mark and the project logo metadata points at the durable public mark URL.
