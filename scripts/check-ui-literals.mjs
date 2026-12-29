// UI literal guard: the cleaned views (landing, dashboard, collection, add, generate, profile, review, stats and auth) must use design tokens and role classes (`bg-card`,
// `text-muted-foreground`, `text-primary`, ...), never Tailwind palette classes, colour literals or arbitrary px/rem
// values. Scans a fixed file list and ignores CLI args (lint-staged appends staged file names):
// node scripts/check-ui-literals.mjs
import { readFile } from "node:fs/promises";

const FILES = [
  "src/pages/index.astro",
  "src/components/Welcome.astro",
  "src/pages/dev/landing-states.astro",
  "src/pages/dashboard.astro",
  "src/components/dashboard/DashboardView.astro",
  "src/pages/dev/dashboard-states.astro",
  "src/pages/collection.astro",
  "src/components/collection/CollectionBrowser.tsx",
  "src/components/collection/CollectionCard.tsx",
  "src/components/collection/TagChips.tsx",
  "src/components/collection/shared.tsx",
  "src/pages/dev/collection-states.astro",
  "src/pages/add.astro",
  "src/components/manual/AddWord.tsx",
  "src/components/lesson/ProposalReviewItem.tsx",
  "src/components/dev/ProposalReviewStates.tsx",
  "src/pages/dev/add-states.astro",
  "src/pages/generate.astro",
  "src/components/lesson/LessonGenerator.tsx",
  "src/components/lesson/PdfLessonInput.tsx",
  "src/components/lesson/TooEasyGroup.tsx",
  "src/components/dev/GenerateDraftStates.tsx",
  "src/pages/dev/generate-states.astro",
  "src/pages/profile.astro",
  "src/components/profile/ProfileForm.tsx",
  "src/components/LoadError.astro",
  "src/pages/dev/profile-states.astro",
  "src/pages/review.astro",
  "src/components/review/ReviewSession.tsx",
  "src/pages/dev/review-states.astro",
  "src/pages/stats.astro",
  "src/components/stats/StatsView.astro",
  "src/pages/dev/stats-states.astro",
  "src/pages/auth/confirm-email.astro",
  "src/pages/auth/forgot-password.astro",
  "src/pages/auth/signin.astro",
  "src/pages/auth/signup.astro",
  "src/pages/auth/update-password.astro",
  "src/components/auth/ForgotPasswordForm.tsx",
  "src/components/auth/FormField.tsx",
  "src/components/auth/PasswordToggle.tsx",
  "src/components/auth/ServerError.tsx",
  "src/components/auth/SignInForm.tsx",
  "src/components/auth/SignUpForm.tsx",
  "src/components/auth/SubmitButton.tsx",
  "src/components/auth/UpdatePasswordForm.tsx",
];
const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black";
const PREFIXES = "bg|text|border|ring|outline|from|via|to|fill|stroke|shadow|divide";
const LITERAL = new RegExp(
  `#[0-9a-fA-F]{3,8}\\b|rgba?\\(|hsla?\\(|oklch\\(|-\\[[0-9.]+(px|rem)\\]|\\b(${PREFIXES})-(${PALETTE})\\b`,
  "g",
);

const offending = [];
for (const file of FILES) {
  let content;
  try {
    content = await readFile(file, "utf8");
  } catch (error) {
    console.error(`Cannot read ${file}: ${error instanceof Error ? error.message : error}`);
    process.exit(2);
  }
  content.split(/\r?\n/).forEach((line, index) => {
    for (const match of line.matchAll(LITERAL)) {
      offending.push(`${file}:${index + 1}: ${match[0]}`);
    }
  });
}

if (offending.length > 0) {
  console.error("FAIL  hard-coded UI values found (use tokens and role classes from src/styles/global.css):");
  for (const line of offending) console.error(`  ${line}`);
  process.exit(1);
}
console.log(`PASS  no hard-coded UI values in ${FILES.length} file(s)`);
