# KeepTrack English

**Build the habit. Track your progress. Master English.**

A multi-level English learning management and progress-tracking platform built around the original
paper **MY KEEP-TRACK SHEET** — 100 self-study hours, 36 days of attendance, 80 RESTA homework units,
18 books and an 11 × 3 spaced-repetition table (**267 numbered cells**), plus the 5 rules and your
personal reasons for learning.

## Quick start

```bash
npm install            # also runs `prisma generate`
npx prisma migrate dev # creates prisma/dev.db and applies migrations
npm run db:seed        # A2 level, original 267-cell template, achievements, admin account
npm run dev            # http://localhost:3000
```

Seeded accounts (development only — change the admin password after first login):

| Account | Email | Password |
| --- | --- | --- |
| Admin | `admin@keeptrack.local` (from `ADMIN_EMAIL`) | `12345678` (from `ADMIN_PASSWORD`) |
| Demo teacher (optional) | `teacher@keeptrack.local` | `12345678` |
| Demo learner (optional) | `demo@keeptrack.local` | `12345678` |

## Accounts, roles and classes

**Self-registration is disabled.** There is no sign-up page; every account is created by staff:

| Role | Can do |
| --- | --- |
| **Learner** (`USER`) | The only role with the tracking workspace: dashboard, Keep-Track Sheet, calendar, attendance, homework, books, vocabulary, spaced repetition, analytics, levels and the materials shared with their classes. |
| **Teacher** (`TEACHER`) | Sees only what they manage. **My Classes**: create classes (each tied to a level), add members (new learner account or existing learner by email), remove members, reset passwords, and open any member to see their full progress and 267-cell sheet (read-only). **Learner Progress**: every learner of every class at a glance. **Assignments**: give homework, books and vocabulary lists to a class. **Materials**: upload links/files for one of their classes — only that class's members see them. |
| **Administrator** (`ADMIN`) | General management: levels, templates, every class (including assigning a teacher), **User Management** (accounts of any role, roles, password resets, deactivation), enrollments, progress monitoring, system settings, and moderating teachers' materials (hide / delete). |

- New accounts get a generated **temporary password**, shown once to the creator and emailed (or logged when SMTP isn't configured). The person must choose a new password at first sign-in.
- Adding a learner to a class grants access to the class level and makes the class their attendance class on the Keep-Track Sheet.
- Removing a learner from a class, or deleting a class, never deletes the learner's account or learning data.
- Teachers and administrators who open a learner page (e.g. `/dashboard`) are redirected to their own home (`/classes`, `/admin`); learner-only server actions also reject staff accounts.

### Class assignments

Teachers assign **homework**, a **book** or a **vocabulary list** to a class from *Assignments*.
Each class member gets their own copy where they already work, tagged with the class name:

| Teacher assigns | The learner finds it in | The learner can | The teacher sees |
| --- | --- | --- | --- |
| Homework (title, instructions, due date, priority, a class material) | **Homework** (filter "From my teacher") | change the status; it can't be deleted | who has finished it |
| Book (title, author, pages, finish-by date) | **My Books** (tab "From teacher") | log pages, set the status, place it on a sheet cell | not started / page N / finished |
| Vocabulary list (one word per line: `word - meaning - example`) | **Vocabulary** ("From your teacher" + a collection) | study it as flashcards and in reviews | words reviewed / mastered |

Learners also get a notification and a *From your teacher* card on the dashboard. A learner who joins later receives everything already assigned.
Editing an assignment updates every copy without touching the learner's own progress; removing it removes homework copies, unstarted book copies and the vocabulary collection (the words stay in the learner's list).

### AI vocabulary generator (Groq, free)

*Vocabulary → Generate with AI*: pick a **topic** (or a suggestion chip), a **CEFR level** (A1–C2, defaults to your level) and **10–30 words**.
The AI returns each word with IPA, part of speech, Vietnamese meaning, a simple definition and an example. Untick what you don't want, then add the rest; words already in your list are skipped, and the new words can be grouped in a collection (e.g. "Travel (A2)") to study as flashcards.
Teachers get it in *Assignments → Generate with AI* (or *My Classes → class → Vocabulary with AI*): pick the class, review the words and assign them to every member in one go.

Setup: create a free key at [console.groq.com/keys](https://console.groq.com/keys) and add it to `.env`, then restart the server:

```env
GROQ_API_KEY="gsk_..."
# optional — otherwise openai/gpt-oss-120b, then openai/gpt-oss-20b, then llama-3.1-8b-instant
GROQ_MODEL=""
```

Without a key the dialog explains that AI isn't set up. Each user can generate up to 20 lists per hour.

### Audio with a script

When a teacher adds an **Audio** material they can upload **one or several audio files** (e.g. Track 1–5 of a lesson — pick them all at once, then rename or reorder them) and attach one **script** (transcript) that all of them share: upload a PDF, TXT, image or Word file, or paste the text. Learners get a track list (the next track starts when one ends; on phones it opens from the `1/5` button in the player bar).
Learners then open the audio with the script beside it — script on the left and player on the right on desktop; on phones the script fills the top of the screen (scrollable) with a compact player bar at the bottom.
A **Script** button hides or shows it (remembered per browser) without interrupting playback. If one file can't be played, the player says so on that track while the script and the other tracks keep working. PDF, text and images are shown in place; Word files get a download button.

### Sentence practice with AI

*Learn → Sentence Practice* (same Groq key). Pick a **CEFR level** (A1–C2, defaults to your level) and whether explanations come in Vietnamese or English.

| Tab | How it works | What the AI returns |
|---|---|---|
| **Grammar patterns** | 8–10 structures per level, each with its formula, an example and a Vietnamese note (`src/features/practice/structures.ts`), or *My own pattern*. Write your own sentence with it. | a score out of 10, whether the structure was used, the corrected sentence (changes highlighted), each mistake → fix, a 1–2 sentence explanation and a more natural version |
| **Vietnamese → English** | The AI writes 5 fresh Vietnamese sentences sized for the level (optional topic and grammar focus). Each sentence gets a random situation and sentence type, and the sentences you already did at that level (remembered in your browser) are excluded, so sets don't repeat. Translate them one by one, with an optional hint. | the same feedback plus whether the meaning is right and a sample answer; a summary with the average at the end |

Need more structures? **More with AI** (above the list) generates 1–10 new ones for the selected level — different from the built-in list, the earlier levels and the ones you already have — and saves them to your account (`PracticeStructure`), marked with a ✦; remove one with the bin icon on its card.

Punctuation, apostrophes and capital letters never count ("i have to answer the customers call" is 10/10), and any wording that is grammatically correct and means the same as the original is fully correct, even if it differs from the sample answer. Grading is strict about grammar and meaning: the model lists the mistakes before it scores, and the app caps the score whenever the model had to correct words (one fix → at most 7/10), so a sentence like "I are teacher" can't come back as correct. Translations are judged on meaning first: *Meaning is right* / *partly right* (at most 5/10) / *Wrong meaning* (at most 1/10, and the card shows a correct translation) — an answer that shares no content word with the correct versions always counts as wrong meaning.

Attempts are not saved: they stay in the page for the session. Limits per user: 60 checks, 20 sentence sets and 20 structure generations per hour (up to 100 extra structures per level).

### The Keep-Track Sheet is tap-to-highlight

Every one of the 267 cells is simply **done** (highlighted) or **not yet**: tap to highlight, tap again to clear. No dialog, date or reason is needed — the cell records today's date.
A highlighted self-study hour counts as 60 minutes of study, which feeds the dashboard, calendar, analytics and the teacher's class view.

Demo data is **opt-in** and isolated in accounts flagged `isDemo` (a demo learner and a demo teacher who owns the learner's class):

```bash
npm run db:seed:demo              # create / rebuild the demo teacher + learner (~90 days of history)
npm run db:seed:demo -- --remove  # delete the demo accounts and all of their data
```

Change any account's password from the command line: `npx tsx scripts/set-password.ts <email> <new password>`.

Other scripts: `npm run typecheck`, `npm run lint`, `npm test` (vitest), `npm run build`,
`npm run db:reset` (drops and re-seeds the database), `npm run test:e2e` (Playwright, against a running
app on :3000; test accounts use `@example.test` and are removed afterwards).

To run a production build next to `npm run dev` without the two overwriting each other, give it its own
output folder: `NEXT_DIST_DIR=.next-build npx next build && NEXT_DIST_DIR=.next-build npx next start -p 3100`.

Removed by request to keep the app focused: study-session timer / stopwatch, and goals & achievements.

## Configuration (`.env`)

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | SQLite file, default `file:./dev.db` (relative to `prisma/`) |
| `APP_URL` | Public base URL used in email links |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional SMTP. When unset, verification/reset emails are printed to the server console and stored in the `EmailLog` table (visible in **Admin → System Settings**) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin account created by the seed |

## Stack

Next.js 15 (App Router, Server Components, Server Actions) · React 19 · strict TypeScript ·
Tailwind CSS v4 · Radix UI primitives styled in the shadcn/ui pattern · Framer Motion · Recharts ·
Lucide · React Hook Form + Zod · date-fns · **SQLite via Prisma** · jsPDF for PDF export · Vitest.

### Deviations from the original spec (by request: SQLite instead of Supabase)

| Spec | Implementation |
| --- | --- |
| PostgreSQL + Supabase | SQLite + Prisma migrations (`prisma/migrations`). The schema uses UUID keys, foreign keys, indexes, unique constraints, `createdAt`/`updatedAt` and soft deletes, so moving to Postgres is a `provider` change plus a fresh migration. |
| Supabase Auth | Built-in auth: bcrypt password hashes, random session tokens stored **hashed** in `AuthSession`, httpOnly `SameSite=Lax` cookies, email-verification and password-reset tokens (hashed, single-use, expiring), rate-limited login. No self-registration: staff-created accounts with forced first-login password change. |
| Row Level Security | Enforced in the server data-access layer (`src/lib/dal/context.ts`): every page and server action resolves the session user on the server and scopes every query by `userId` / `enrollmentId`; ids coming from the client are re-checked for ownership; admin operations call `requireAdmin*()` on the server. Middleware only does an optimistic cookie check. |
| Supabase Storage | `POST /api/upload` → `public/uploads/<kind>/<uuid>.<ext>` with type/size validation (materials uploads are admin-only). |
| Enums / JSON columns | Stored as `String` (SQLite) and validated with Zod + `src/lib/constants.ts`. |

## Architecture

```
prisma/
  schema.prisma        all entities (users, levels, versioned templates, tracking, learning, vocab, goals…)
  seed.ts              A2 + original template (267 cells) + rules + achievements + admin
  seed-demo.ts         optional demo learner + demo teacher (isDemo = true)
src/
  app/(auth)/          login, forgot/reset password (no sign-up)
  app/(app)/           authenticated app shell (sidebar, notifications), navigation filtered by role
    (learner)/         learner-only workspace — its layout redirects staff:
                       dashboard, sheet, calendar, attendance, homework, books, vocabulary, practice,
                       spaced-repetition, analytics, levels, materials
    classes/           teachers & admins: classes, members, member progress (read-only)
    teaching/progress  teachers: progress of every learner in their classes
    teaching/assignments teachers: homework, books and vocabulary lists for a class
    teaching/materials teachers: learning materials for their classes
    admin/             admin workspace (server-side role check in its layout and every action)
    notifications, settings (every role)
  app/api/             upload, exports (CSV), notifications polling
  components/          ui/ (design system), layout/, keep-track/, dashboard/, <module>/
  features/<module>/   server actions ("use server"), queries and domain services
  lib/                 db client, auth, data-access context, dates (timezone-aware), templates/cells
```

### Levels, templates and the 267 cells

- `EnglishLevel` → `LevelTemplate` → `TemplateVersion` → `TemplateSection` → `TrackingItem` (one row per numbered cell).
- A **published template version is immutable**. Editing creates a new draft version; publishing it only affects *new* enrollments. Each `UserLevelEnrollment` pins the version it started with, so template edits never rewrite anyone's history.
- All learning records hang off an enrollment (user × level): switching levels never overwrites or deletes progress.
- Cell numbering is generated by one pure function (`src/lib/templates/cells.ts`) used by both the seed and the admin template editor. Grid sections (spaced repetition) restart numbering per row: `1 (x1) … 11 (x1)`, `1 (x2) …`, `1 (x3) …`.

### How sheet cells stay in sync

| Section | Backed by |
| --- | --- |
| Self-study hours | `TrackingCompletion` per cell, each backed by a 60-minute `StudySession` (source `SHEET`) so study time is counted everywhere. |
| Days of attendance | `AttendanceRecord`s of the level's **primary class** (`ClassGroup.isPrimary`). |
| RESTA homework units | `CourseUnit` 1…80 of the course linked to the section (`Course.trackingSectionKey`); tasks and lessons hang off the units. |
| Books | `Book.slotNumber` 1…18 (library books without a slot are not on the sheet). |
| Spaced repetition | `TrackingCompletion` per cell. On the Spaced Repetition page a column can still be assigned content and review dates (default 1 → 3 → 7 days); the SM-2 vocabulary review system runs alongside it. |
