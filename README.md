# Lexio

Lexio is a web app for learning English vocabulary, built for Polish speakers who take English lessons. Instead of copying new words from lesson materials into a notebook, you paste the lesson text or upload the lesson PDF (scanned pages included). AI then proposes flashcards: the word, its Polish translation, additional meanings and an example sentence. You review every proposal and accept, correct or reject it. Accepted cards go into your collection, tagged with the lesson, and you practise them with spaced repetition (FSRS).

Main features:

- **Generate a lesson** (`/generate`): pasted text or a PDF becomes flashcard proposals. Nothing is saved until you accept the set. Words you rejected earlier as known or too easy are not proposed again.
- **Add a word** (`/add`): add a single word, with AI filling in the translation and examples.
- **Collection** (`/collection`): browse, edit, delete and tag flashcards.
- **Review** (`/review`): spaced-repetition sessions by tag or across the whole collection.
- **Stats** (`/stats`): the quality rate of AI proposals, overall and for the last 30 days.
- **Profile** (`/profile`): your CEFR level and the AI model used for generation.

The UI is in Polish. Product requirements live in `context/foundation/prd.md`.

## Tech Stack

- [Astro](https://astro.build/) v7 - Modern web framework with server-first rendering
- [React](https://react.dev/) v19 - UI library for interactive components
- [TypeScript](https://www.typescriptlang.org/) v6 - Type-safe JavaScript
- [Tailwind CSS](https://tailwindcss.com/) v4 - Utility-first CSS framework
- [Supabase](https://supabase.com/) - Authentication, Postgres database and row-level security
- [OpenRouter](https://openrouter.ai/) - AI model access for flashcard generation
- [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) - Spaced-repetition scheduling
- [pdf.js](https://mozilla.github.io/pdf.js/) - Reading text from lesson PDFs in the browser
- [Cloudflare Workers](https://workers.cloudflare.com/) - Edge deployment runtime

## Prerequisites

- Node.js v26.13.0 (as specified in `.nvmrc`)
- npm (comes with Node.js)

## Getting Started

1. Clone the repository:

```bash
git clone https://github.com/ambro01/lexio.git
cd lexio
```

2. Install dependencies:

```bash
npm install
```

3. Set up Supabase and configure environment variables — see [Supabase Configuration](#supabase-configuration) below. AI generation also needs `OPENROUTER_API_KEY` (an [OpenRouter](https://openrouter.ai/) API key) in `.env` and `.dev.vars`.

4. Create a `.dev.vars` file for local Cloudflare dev secrets:

```bash
cp .env.example .dev.vars
```

5. Run the development server:

```bash
npm run dev
```

## Available Scripts

- `npm run dev` - Start development server (Cloudflare workerd runtime)
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint with type-checked rules
- `npm run lint:fix` - Auto-fix ESLint issues
- `npm run format` - Run Prettier
- `npm test` - Run unit tests (Vitest)
- `npm run test:db` - Run DB integration and contract tests (needs the local Supabase stack)
- `npx playwright test` - Run the browser (E2E) tests (needs the local Supabase stack, see [E2E tests](#e2e-tests))
- `npm run test:hooks` - Check that the agent hooks in `.claude/hooks/` work (run it after changing them)
- `npm run check:rls` - Check that one user cannot see another user's data (needs the local Supabase stack)
- `npm run check:ui-literals` - Check that the cleaned-up views use design tokens, not raw colours or sizes
- `npm run check:client-only` - After a build, check that pdf.js did not end up in the server bundle
- `npm run db:types` - Regenerate `src/db/database.types.ts` from the local schema
- `npm run measure:generation` - Measure AI generation time per model on a deployed app
- `npm run record:responses` - Record one real AI response per model for the contract tests (paid calls, needs `OPENROUTER_API_KEY`)
- `npm run smoke` - Smoke test the auth flow against a running server (`BASE_URL`, defaults to `http://localhost:4321`)

## Project Structure

```md
.
├── src/
│ ├── layouts/ # Astro layouts
│ ├── pages/ # Astro pages
│ │ └── api/ # API endpoints
│ ├── components/ # UI components (Astro & React)
│ ├── db/ # Supabase types
│ └── assets/ # Static assets
├── supabase/ # Supabase config, migrations and email templates
├── scripts/ # Smoke test and check scripts
├── context/ # Product docs (PRD, roadmap, test plan) and change history
├── public/ # Public assets
├── wrangler.jsonc # Cloudflare Workers config
```

## Supabase Configuration

This project uses [Supabase](https://supabase.com/) for authentication. Environment variables are declared via Astro's `astro:env` schema and are treated as **server-only secrets** — they are never exposed to the client.

### First-time setup (local, no cloud project needed)

Requires [Docker](https://www.docker.com/) and ~7 GB RAM.

1. Create your `.env` file:

```bash
cp .env.example .env
```

2. Initialize the local Supabase project (creates a `supabase/` config folder):

```bash
npx supabase init
```

3. Start the local stack (downloads Docker images on first run):

```bash
npx supabase start
```

4. Copy the credentials printed by the CLI into your `.env` and `.dev.vars`:

```
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_KEY=<anon key from CLI output>
```

5. To stop the stack when done:

```bash
npx supabase stop
```

The local Studio UI is available at `http://localhost:54323`.

### Database schema

Migrations live in `supabase/migrations/` and are applied automatically by `npx supabase start` on a fresh database. The schema stores flashcards per user (`flashcards`, `tags`, `flashcard_tags`, plus the `save_flashcard` function) and their spaced-review progress (`review_states`, one row per reviewed card, and the append-only `review_log`, plus the `review_queue`, `record_review` and `set_flashcard_mastered` functions), plus the read-only `proposal_outcome_stats` function that aggregates the caller's proposal outcomes for `/stats`, with row-level security on every table — see `docs/reference/contract-surfaces.md`.

```bash
npx supabase db reset   # re-create the local database and apply all migrations
npm run db:types        # regenerate src/db/database.types.ts from the local schema
npm run check:rls       # two-user isolation check (needs SUPABASE_URL / SUPABASE_KEY of the local stack)
```

Production: migrations are applied by hand with `npx supabase db push` (after `npx supabase link --project-ref <ref>`), **before** pushing code that needs them — see `context/deployment/deploy-plan.md`.

### Using a cloud Supabase project instead

If you prefer to use a hosted Supabase project, add these variables to your `.env` and `.dev.vars` files:

| Variable       | Description                                                |
| -------------- | ---------------------------------------------------------- |
| `SUPABASE_URL` | Project URL from Supabase dashboard → Settings → API       |
| `SUPABASE_KEY` | `anon` public key from Supabase dashboard → Settings → API |

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_KEY=<anon-key>
```

### Email confirmation in local development

By default Supabase requires email confirmation before a user can sign in. To skip this during local development:

1. Open the Supabase dashboard for your project
2. Go to **Authentication → Email → Confirm email**
3. Toggle it **off**

Users can then sign in immediately after sign-up without clicking a confirmation link.

### Auth routes

| Route                   | Description                                                                  |
| ----------------------- | ---------------------------------------------------------------------------- |
| `/auth/signin`          | Email/password sign-in form                                                  |
| `/auth/signup`          | Email/password sign-up form                                                  |
| `/auth/confirm-email`   | Post-signup "check your inbox" page                                          |
| `/auth/forgot-password` | Request a password reset email                                               |
| `/auth/confirm`         | Verifies the emailed reset link, then redirects to `/auth/update-password`   |
| `/auth/update-password` | Set a new password after following the reset link                            |
| `/dashboard`            | Home page after sign-in (redirects to `/auth/signin` if unauthenticated)     |
| `/generate`             | Nowa lekcja: paste text or PDF (incl. scanned) → review → accept (protected) |
| `/profile`              | Profil: CEFR level and AI model (protected)                                  |
| `/add`                  | Dodaj słowo: one word with AI fill (protected)                               |
| `/collection`           | Kolekcja: browse, edit, delete and tag flashcards (protected)                |
| `/review`               | Powtórka: review by tag or general, rate cards (protected)                   |
| `/stats`                | Statystyki: AI proposal quality rate, overall and last 30 days (protected)   |

Password reset emails sent by the local stack show up in Mailpit at `http://localhost:54324` (template: `supabase/templates/recovery.html`). Production needs custom SMTP and the same email template in the Supabase dashboard — see `context/deployment/deploy-plan.md`.

On `/generate`, words you rejected earlier as known or too easy are not proposed again; the review shows how many were skipped, and says so when those words could not be checked.

Route protection is handled in `src/middleware.ts`. Add paths to the `PROTECTED_ROUTES` array there to require authentication.

## Deployment

This project deploys to [Cloudflare Workers](https://workers.cloudflare.com/).

1. Build the project:

```bash
npm run build
```

2. Deploy with Wrangler:

```bash
npx wrangler deploy
```

Set `SUPABASE_URL`, `SUPABASE_KEY` and `OPENROUTER_API_KEY` as secrets in your Cloudflare dashboard or via `npx wrangler secret put`.

## Smoke test

`scripts/smoke.mjs` is a dependency-free Node script that walks the whole auth flow (sign-up, sign-in, protected page, sign-out) over HTTP. Run it against the dev server or the production preview after dependency upgrades:

```bash
npm run dev            # or: npm run build && npm run preview
BASE_URL=http://localhost:4321 npm run smoke
```

It needs a reachable Supabase instance (local or cloud) with email confirmation disabled.

> **Note:** this is a fast sanity check that dependency upgrades did not break the build, the Cloudflare adapter or the Supabase auth flow. Application behaviour is covered by the unit tests (`npm test`), the DB integration and contract tests (`npm run test:db`) and the browser tests (`npx playwright test`). The testing strategy lives in `context/foundation/test-plan.md`.

## E2E tests

Playwright specs live in `tests/e2e/`. Playwright builds the app and serves the production preview on port 4331 itself, and replaces OpenRouter with a local mock, so no paid AI calls are made. Before the first run:

1. Install the browser: `npx playwright install chromium`.
2. Start the local Supabase and fill `.env` and `.dev.vars` as described in [Supabase Configuration](#supabase-configuration). `OPENROUTER_API_KEY` must be set, but any value works.
3. Sign up a test user in the local app and put its e-mail and password in `.env` as `E2E_USERNAME` and `E2E_PASSWORD`.

Stop `npm run dev` first, then run:

```bash
npx playwright test
```

Afterwards the build in `dist/` still points at the mock. Run `npm run build` before `npm run preview`.

## CI

GitHub Actions runs three jobs on every push and PR to `master`:

- **ci** — lint, UI literal check, unit tests, `astro check`, build and the client-only check. Configure `SUPABASE_URL` and `SUPABASE_KEY` as repository secrets for the build step.
- **smoke** — starts a local Supabase via the Supabase CLI, runs the RLS isolation check and the DB integration and contract tests, builds, serves the production preview on the Cloudflare runtime and runs `npm run smoke` against it. No secrets required.
- **e2e** — starts its own local Supabase, creates a test user and runs the Playwright tests in Chromium with a mocked OpenRouter. When it fails, the Playwright report is attached to the run. No secrets required.

## License

MIT
