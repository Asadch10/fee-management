# Maktab

School fee and financial management for schools in Pakistan. Maktab admits students, bills them each month with a printed fee challan, records what is paid and with what proof, pays staff, records expenses, and closes the month with a cashbook and a statement that add up.

Live demo: https://maktab.maktabfees.workers.dev

"Maktab" is a word for a school. The mark is an open register whose pages form an M; the right page is perforated, like the edge of a challan.

## What it does

- **Schools.** Each school registers itself and works in its own separate space. Names, logo, numbering, sessions, classes, fees, ways to pay and roles are all set by the school.
- **Students and families.** Admission with guardians, encrypted CNIC, photo and custom fields. Siblings are suggested from shared details, and a person confirms the link. Promotion, withdrawal and full history are kept.
- **Fees.** Components, packages and discounts. A change to a student's fee takes effect from a chosen month, and earlier months keep the fee they had.
- **Challans.** Generated for a class or the whole school as drafts, reviewed, then issued. An issued challan is frozen. A mistake is voided and reissued under a new number. Challans print as student, school and bank copies on one A4 sheet, or as a PDF.
- **Cash or online.** A school takes cash only, or cash and online. For online, upload one QR code from any bank or wallet, or a screenshot of it, and add a WhatsApp number for receipts. One switch prints both on the challan.
- **Templates.** Edit colours, wording, fields and copies with a live preview. Every save is a new version, and old documents reprint with the version they were issued with.
- **Payments.** Part payments, several payments per challan, reference numbers and proof. Payments above the school's limit wait for a second person. Receipts are numbered. A mistake is reversed, never edited.
- **Fee recovery.** Who owes, for which months and since when, with filters, Excel and a printable defaulter list.
- **Staff and salaries.** A page for each person with photo, designation, allowances and deductions. From the 1st of a month, one button makes every salary slip. Adjust, pay and print them, one or many at a time.
- **Expenses, cashbook and statement.** Categories, accounts, transfers and opening balances. The statement covers any period and exports to PDF and Excel.
- **Dashboard and audit log.** Cards and charts the school chooses, and a permanent record of who changed what.

### Roles

| Role | Can do |
| --- | --- |
| Super Admin | See, suspend and reactivate schools. Sees no school's money |
| Owner / Admin | Everything in their own school |
| Accountant | Fees, challans, payments, approvals, salaries, expenses and reports |
| Fee Collector | Look up students and record payments below the limit |
| Teacher | See students in their own class. Never sees money |

An owner can adjust the last three roles and add new ones. Teachers can never be given financial access, and only owners and accountants can approve or reverse payments.

## Rules the system keeps

These are enforced on the server, and the most important are also enforced by the database itself.

1. **Schools are separate.** Every query goes through one data layer that adds the school's id. Tests try to cross that line.
2. **Money is whole paisa.** There is no decimal arithmetic on amounts.
3. **The ledger, cashbook and audit log only grow.** Triggers refuse any update or delete.
4. **Paid is worked out, never set.** A challan becomes paid only because payments cover it.
5. **The fees on an issued challan never change.** It keeps a snapshot of the student, school, lines and template version. Only the due date, the layout, the QR code and the WhatsApp number are always current.
6. **Repeats are harmless.** Issuing, paying or generating twice posts once.
7. **Dates use the school's time zone.** Timestamps are stored in UTC.

## Built with

| Part | Choice |
| --- | --- |
| App | Next.js (App Router), TypeScript |
| Interface | Tailwind CSS, shadcn/ui, Astryx, Lucide icons, Hairline drawings on empty states, TanStack Table, Recharts |
| Forms | React Hook Form and Zod, with one schema shared by browser and server |
| Database | Cloudflare D1 with Drizzle |
| Sign-in | Better Auth, email and password |
| Files | Cloudflare R2, or KV when R2 is not enabled |
| Documents | pdf-lib for PDF, a small built-in writer for Excel |
| Hosting | Cloudflare Workers through OpenNext |

```
src/app          pages, server actions and API routes
src/components   interface components; components/ui holds the shadcn base
src/schemas      Zod schemas shared by forms and services
src/server       data layer, sign-in, page queries and services (the business rules)
src/lib          money, dates, fees, permissions, document layout, Excel
migrations       database schema and the guard triggers
scripts          demo data and browser checks
tests            rules, isolation and unit tests
docs/PLAN.md     data model, phases, what was tested, open questions
DECISIONS.md     choices the specification left open
```

Pages never touch the database. They read through `src/server/queries.ts` and the services, and a test enforces it.

## Run it locally

You need Node 22 or newer.

```bash
npm install
cp .dev.vars.example .dev.vars    # then fill in the two secrets
npm run reset:local               # clears the LOCAL database, then migrates and loads demo data
npm run dev
```

Set `BETTER_AUTH_URL` in `.dev.vars` to the address you open, such as `http://localhost:3000`. The demo logins are written to `scripts/.out/logins.md`, which is not committed.

To review changes with a real school's records, copy it from the live site with `npm run pull-school -- owner@example.com`, then sign in locally with the same email and password. It only reads from live. Changes made locally are never sent back. Add `--replace` to take a fresh copy. Do not run `reset:local` afterwards, because it clears the copy.

## Check it

```bash
npm run typecheck
npm test                          # rules, isolation and unit tests
npm run cf:build && npx wrangler dev --port 3107 --var BETTER_AUTH_URL:http://localhost:3107
npm run e2e                       # in a second terminal: browser checks, needs Google Chrome
```

The browser checks add records, so run them only against local demo data.

## Deploy

1. Create the resources with `npx wrangler d1 create maktab` and `npx wrangler kv namespace create maktab-files`, then put the ids, your account id and your address in `wrangler.jsonc`.
2. Put a fresh `BETTER_AUTH_SECRET` and `CNIC_KEY` in `.dev.vars.prod`, which is not committed.
3. Run `npm run db:migrate:remote`.
4. For demo data only, run `npm run seed -- .dev.vars.prod && npm run seed:remote`. Do this on an empty database.
5. Run `npm run cf:build && npx wrangler deploy --secrets-file .dev.vars.prod`.

Back up `CNIC_KEY`. Without it, stored CNIC numbers cannot be read.

**To use R2 for files:** enable R2 in the Cloudflare dashboard, run `npx wrangler r2 bucket create maktab-files`, uncomment `r2_buckets` in `wrangler.jsonc` and deploy again. Files already in KV are not moved.

## Limits to know about

- Before printing for parents, print one challan on your own printer at 100% scale and check the three copies and cut lines. Scan a printed QR code with a phone and check that it opens your own account.
- PDFs use a Latin font, so Urdu text does not print yet.
- Up to 60 challans can be printed or downloaded at a time.
- Out of scope in this version: taking payments online (a printed QR code pays the school directly, and the office records it), a parent portal, SaaS billing, Urdu, offline use and importing existing data.
