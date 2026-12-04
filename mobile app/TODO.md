# Mabuku Mobile outcomes

## Live catalog home and inclusive visual system
- [ ] The native Expo mobile experience uses the Mabuku website identity and supplied reference direction: primary green `#23483A`, ink `#1C2A21`, paper `#FAF7F0`, cream `#F2ECDF`, mint `#DBE7D7`, sage `#C7DAC4`, card `#FFFDF8`, muted text `#6B756B`, border `#E4DDCD`, destructive `#B53B34`, serif-led headings, rounded 14–16 px cards, real Mabuku logos/icons, and reusable gender-inclusive learner illustrations rather than a feminine-only treatment.
- [ ] The mobile home highlights the library, real featured resources, study categories, and quick access to books, revision guides, syllabi, and past papers using live production catalog data without fake books, counts, or downloads.

## Searchable library and resource details
- [ ] The library merges the public `papers.list` and `resources.list` catalogs and supports search plus filters for category, subject, form, resource type, and exam relevance while treating filter values as display data rather than closed enums.
- [ ] Book and document detail screens show real metadata, rights-reviewed state, reading actions, cover art when available, and related resources.
- [ ] Hosted files open through the Mabuku `/manus-storage/<public key>` proxy and source-linked items use their declared `sourceUrl`; private submission keys are never requested by the client.

## Shelf, account, and contribution behavior
- [ ] The saved shelf uses `library.saved.keys`, `library.saved.list`, and `library.saved.toggle` when a bearer session is available, and provides a clearly labeled device-shelf fallback while production OAuth mobile exchange is not configured.
- [ ] The profile surface supports the learner/teacher/contributor entry points, explains the account state without inventing authentication success, and links to a real contribution flow.
- [ ] The contribution flow submits real paper metadata through `papers.submit`, requires rights confirmation, supports a source URL, and shows rate-limit or API errors clearly.

## Backend, database, and storage boundaries
- [ ] The app uses the production API as the only integration point and never embeds `DATABASE_URL`, `SUPABASE_S3_*`, `MANUS_JWT_SECRET`, or `MANUS_API_KEY`.
- [ ] Expo Web can reach the production tRPC catalog through the managed API server’s browser-safe proxy, while native builds use the production Mabuku base URL directly.
- [ ] The managed Expo Metro listener runs on port 8081 and the API listener runs on port 3000 through the Webdev runtime configuration.

## Delivery readiness
- [ ] Native app branding uses the Mabuku mark for icon/splash assets and the project logo metadata points to a durable HTTPS Mabuku mark URL.
- [ ] TypeScript checks pass, the Expo web surface renders the live mobile routes, and the delivered changes are committed to the canonical `main` branch as a checkpoint.
