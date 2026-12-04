# MSCE & JCE Past Papers

React / Express / tRPC / Drizzle starter, adapted from the Sandbox web-db-user template.

- `pnpm dev`: development server; honors `PORT` (default 3000).
- `pnpm build` / `pnpm start`: build and serve `dist/index.js` and `dist/public/`.
- `pnpm db:migrate`: apply checked-in migrations. `pnpm db:push`: generate and apply new schema changes.
- `pnpm db:seed`: insert the source-link catalog records. `pnpm import:resources`: download and host the rights-cleared PDFs (needs storage env).
- `pnpm import:local`: upload the PDFs staged in `imports/` and publish them to the library. Defaults to `user_owned` rights; override with `IMPORT_RIGHTS_STATUS=permission_cleared|public_domain`.
- `pnpm check` / `pnpm test`: types and application tests.

Copy `.env.example` to `.env` and fill in the values before running. `OWNER_OPEN_ID` is the first admin.

Start with the Webdev skill's default-template guide. Platform login, storage, payments and service contracts live in its shared references; read the relevant capability before extending its helper.

`server/_core/publicConfig.ts` exposes only named public runtime values. Private keys stay server-side. On the hosted platform managed `/manus-storage/` assets are served upstream; the app also mounts `server/_core/storageProxy.ts` so self-hosted and local runs resolve the same paths. Set `MANUS_STORAGE_GATEWAY_MODE=strict_public_only` to refuse private keys.

Platform configuration is readable and editable through `webdev.config`. Default settings are initial values, not enforced constraints. The agent may modify the files, commands and configuration or follow the flexible guide for another stack.
