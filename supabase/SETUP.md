# Glufloat Phase-2 setup (Supabase + Paystack accounts)

This is the one-time setup you do in the dashboards. Once these are done and the
keys are in Vercel, the app code (which I'm building) takes over.

## 1. Supabase

1. In your Supabase project → **SQL Editor** → paste and run `schema.sql`
   (this file's neighbour). It creates the `profiles`, `subscriptions`, and
   `payments` tables, security rules, and the auto-profile trigger.
1. Then run the rest, **in this order**, because each one builds on the last:

   | # | File | What it adds |
   |---|---|---|
   | 2 | `blog-schema.sql` | `posts`, and the public `blog` storage bucket |
   | 3 | `blog-analytics.sql` | `post_events`, and `profiles.source_post` |
   | 4 | `partners-schema.sql` | the partner programme and its commission trigger |
   | 5 | `user-type-schema.sql` | `profiles.user_type` |
   | 6 | `phone-schema.sql` | `profiles.phone`, and the **current** `handle_new_user` |
   | 7 | `meal-history-schema.sql` | `meal_checks`, a person's own eaten-log |
   | 8 | `push-schema.sql` | `push_subscriptions`, for the meal-time reminders |
   | 9 | `usage-schema.sql` | `usage_events`, the taps behind `/admin` |
   | 10 | `glucose-schema.sql` | `glucose_readings`, `profiles.health_data_consent_at`, and a missing delete rule on `meal_checks` |
   | 11 | `personalization-schema.sql` | `profiles.goals/.activity_level/.meal_pattern`, and `subscriptions.tier` (basic \| plus \| dietitian) |
   | 12 | `dietitian-schema.sql` | `inhouse_dietitians`, `dietitian_assignments`, and the atomic `assign_dietitian()` round-robin — must run AFTER #11, since it checks `subscriptions.tier` |
   | 13 | `health-profile-schema.sql` | `profiles.sex/.age_years/.weight_kg/.height_cm/.conditions/.med_doses_per_day/.med_times/.med_relation_to_food` — must run AFTER #11, since it widens the `activity_level` check constraint #11 first created |
   | 14 | `dietitian-partner-routing-schema.sql` | Lets a partner (e.g. `angela14`) have her own dedicated dietitian instead of the generic round-robin — `inhouse_dietitians.reserved_for_partner_code`, and an extended `assign_dietitian()`. Must run AFTER #12, since it replaces that function. Idempotent, safe to re-paste. |
   | 15 | `meal-calories-schema.sql` | `meal_checks.calories` — lets a scaled extra-food log (ExtraSuggestionCard) credit its real, scaled calorie total instead of being silently under-counted from the food's base serving. Must run AFTER #7. Nullable, safe to re-paste; the app degrades gracefully (falls back to name-based estimate) until this runs. |
   | 16 | `data-collection-schema.sql` | `meal_checks.food_ids/.sizes`, `meal_impressions` (blue-card shown/skipped/opened/eaten), `weight_history`, `glucose_readings.context` (before/after a meal), `profiles.med_types`, and `hba1c_results`. Must run AFTER #15. Idempotent; every write degrades gracefully until it runs. |
   | 17 | `recordings-schema.sql` | **The recordings screens were removed 2026-10-07 (transcripts were not accurate). The tables and the `call-audio` bucket were left in place, not dropped.** `call_sessions`, `call_lines`, `call_audio_parts` for `/admin/recordings` (customer calls). RLS on with NO policies: only the service role reads or writes them. The audio itself goes in the private `call-audio` storage bucket (created 2026-09-27 via the API). Idempotent. |
   | 18 | `finance-schema.sql` | `finance_expenses`, `finance_income`, `founder_loan_moves` for `/admin/finance` (expenses, other money in, founder loans). Amounts in kobo. RLS on with NO policies: only the admin routes (service role) touch them. Idempotent; the finance pages say "waiting for the database update" and keep the forms off until it runs. |
   | 19 | `meal-response-schema.sql` | `meal_checks.started_at` and `.reminder_sent_at` for **meal tests** (a meal with a sugar test before it and 2 hours after, the co-founder dietitian's design, 2026-10-07). The two sugar tests themselves need nothing new: they are `glucose_readings` rows on the meal with `context` before/after. Must run AFTER #16. Idempotent. Until it runs, the app remembers a started meal on the device and `/api/push/meal-test` answers 503. |
   | 20 | `email-consent-schema.sql` | `profiles.email_updates` (yes / no / not asked) and `.email_updates_at`, for Mailyte emails (2026-10-07). Asked in `/app` on the My details tab. `/admin/email` sends only the people who said yes. Idempotent. Until it runs, the question is hidden and `/admin/email` says it is waiting. |
   | 21 | `referral-schema.sql` | **Invite a friend** (2026-10-11): `referral_codes` (each member's `/i/<code>`), `referrals` (who invited whom, first invite wins) and `referral_rewards` (5 free days, once per invited person). RLS: read own rows only, no write policy, so only the server can write. Idempotent. Until it runs, the invite card stays hidden and payments work exactly as before. |
   | 22 | `hospitals-schema.sql` | **GluFloat for hospitals** (2026-10-12): `hospitals`, `hospital_staff`, `hospital_invites`, `hospital_patients`, `hospital_documents` (quotes/invoices) and `app_settings` (the bank details on an invoice). RLS on with NO policies: only the server routes (service role, after checking the session) touch them. Hospital money never goes into `payments`, so the partner commission trigger and the invite reward cannot fire on it; a paid invoice is copied into `finance_income`. Idempotent. Until it runs, `/api/hospital/me` answers "no hospital", every patient's access works exactly as before, and `/admin/hospitals` says it is waiting. |
   | 23 | `hospital-chat-schema.sql` | `hospitals.chat_dietitian_id` and `.chat_doctor_id` (2026-10-12): a hospital patient chats with BOTH a dietitian and a doctor, and the hospital admin picks one of each. Must run AFTER #22. Idempotent. Until it runs, patients still see the first dietitian and the first doctor; only the admin's "who can patients message" choice says it needs an update. |
   | 24 | `swallow-schema.sql` | `profiles.swallows` (2026-10-12): the traditional swallows a person ticked under "Which swallows do you eat?" in My details. Idempotent. Until it runs, the question shows but its answer is not kept, and every swallow takes its turn on the blue card. |
   | 25 | `dietitian-practice-schema.sql` | GluFloat for dietitians (2026-10-13): `hospitals.kind` ('hospital' / 'dietitian'), `hospitals.dcn_number`, the three dietitian plans in the plan check (diet5 / diet10 / diet20), and `practice_payments` (the lock for a dietitian's Paystack payment). Must run AFTER #22 and #23. Idempotent. Until it runs, /dietitians/start says "not open yet", /admin/dietitians says "waiting for the database update", and every hospital works exactly as before. |
   | 26 | `practice-rules-schema.sql` | A dietitian's note and food rules for one patient (2026-10-13): `hospital_patients.dietitian_note`, `.avoid_food_ids`, `.prefer_food_ids`, `.rules_updated_at`. Must run AFTER #25. Idempotent. Until it runs, the "Your advice" box does not show on a patient's page and patients see no note; everything else works as before. |
   | 27 | `patient-paid-schema.sql` | Patients' payment countdown and pause (2026-10-13): `hospital_patients.paid_until`, status `paused`. Run. |
   | 28 | `patient-pause-schema.sql` | `hospital_patients.paused_left_ms` (2026-10-13): a pause freezes the countdown, so pausing and unpausing never adds days. Must run AFTER #27. Until it runs, pausing says it is not ready. |
   | 29 | `clinician-flags-schema.sql` | Clinician sugar flags (2026-10-14): `hospital_patients.before_target_mgdl` (the patient's before-meal target, null = 150), `.safety_seen_at`, `.safety_seen_by` ("Mark as seen" on the red flag). Must run AFTER #22. Idempotent. Until it runs, every flag still shows (target 150, nothing marked seen), and setting a target or marking seen says it is not ready. |
   | 31 | `doctors-schema.sql` | **Doctors, field agents and care fees** (2026-10-16): a doctor's practice is `hospitals.kind = 'doctor'` (free for the doctor; patients pay Premium themselves), `field_agents` (agents and advisors, added in `/admin/agents`), `clinician_earnings` (one row per payment per person paid, unique on reference + kind) and `earning_payouts` (what was paid out, from "Mark as paid" in `/admin/payouts`). Must run AFTER #25 and #30. Idempotent. Until it runs, `/doctors/start` and `/admin/agents` say they are not ready, and payments work exactly as before. |
   | 32 | `patient-pays-schema.sql` | **Patients pay their dietitian in the app** (2026-10-17): `hospitals.patient_price` (her monthly price in naira, at least 4,500; null = 4,500), plan `patient_pays`, `clinician_earnings.kind` gains `dietitian` (her share, paid weekly from `/admin/payouts`), and `patient_payments` (one row per payment; the primary key is the lock). Moves every dietitian practice to the new model (open, no limit, never runs out) and gives any patient with no end date 14 free days. Must run AFTER #25, #27, #28 and #31. Idempotent. **Run 2026-10-17.** |
   | 33 | `direct-email-schema.sql` | **Emails to one hospital or HMO** (2026-10-19): `direct_emails`, the list of single emails sent from `/admin/email` (who, when, subject, the message, the file NAMES only). Server only (RLS on, no policies). Idempotent. Until it runs, sending still works and the list says it is waiting for the database. |
   | 34 | `doctor-review-schema.sql` | **Doctors' "Mark as reviewed"** (2026-10-20, run 2026-10-20): `hospital_patients.reviewed_at` and `.reviewed_by`, the last time a doctor marked a patient as reviewed. The N1,000 fee needs nothing new (a `clinician_earnings` row, kind `care`, once per patient per month). Idempotent. Until it runs, the button still works and pays; only "Last marked as reviewed on" is not shown. |
   | 35 | `meal-slot-schema.sql` | **"Which meal was this?"** (2026-10-23): `meal_checks.meal`, the meal a person says they ate when they tap "I already ate it". A lunch saved at 7pm then counts as lunch, so dinner stays its normal size. Idempotent, no new grants (a new column). Until it runs, the question still shows but the answer is not kept, and a meal counts by the time it was saved. |
   | 36 | `creator-outreach-schema.sql` | **Creator outreach** (2026-10-26): `creator_outreach`, one row per health creator emailed about the partnership from glufloat@gmail.com by the scheduled job (4 emails, the kit's Emails 1, 3, 4, 5 on days 1, 4, 8, 13, since Email 2 needs a real user story; any reply stops them). Shown folded on `/admin/creators` with Edit and Delete. Written by `/api/admin/creators` (admin cookie, or the job's `x-outreach-secret` = `CREATOR_OUTREACH_SECRET` in Vercel). Server only, grants for service_role. Idempotent. |
   | 37 | `direct-email-replies-schema.sql` | **Replies to single emails** (2026-10-27): `direct_emails.replied_at`, `.reply_from`, `.reply_snippet`, `.checked_at`. A scheduled Claude job reads glufloat@gmail.com twice a day, marks an email "Replied" on `/admin/email` and emails the founder (`/api/admin/email/replies`, `x-outreach-secret`). New columns only, no grants. Idempotent. Until it runs, the list shows no reply marks and the job does nothing. |
   | 38 | `rep-patients-schema.sql` | **A rep's link for patients** (2026-10-27): `rep_patients` (one row per patient, first touch). `/p/<ref_code>` ties a new patient to the rep; each payment in their first 12 months pays the rep a third (N1,500 of N4,500) as a `clinician_earnings` row, kind `agent`. Must run AFTER #31. Server only, grants for service_role. Idempotent. Until it runs, the link still opens the home page and nobody is credited. |
   | 39 | `direct-email-thread-schema.sql` | **Conversations on /admin/email** (2026-11-02): `direct_email_messages` (every reply from a hospital/HMO/person and every answer we send, oldest first, unique Message-ID) and `direct_emails.done_at` ("No answer needed"). The reply-checking job saves whole replies (POST `/api/admin/email/replies`), matched by their In-Reply-To/References; the Reply box sends through Mailyte from the same address with In-Reply-To/References so it threads in their inbox (`/api/admin/email/reply`). Must run AFTER #33 and #37. Server only, grants for service_role. Idempotent. Until it runs, the list shows as before with no Reply box. |
   | 30 | `chat-schema.sql` | **In-app chat and clinicians' notes** (2026-10-15): `chat_threads` (one chat per patient per care team: a hospital or practice, or a Premium dietitian), `chat_messages` (text only), `patient_notes` (a hospital doctor's or dietitian's note on top of a patient's blue card, one each) and `inhouse_dietitians.user_id` (the login a Premium dietitian answers from at `/inbox`). RLS on with NO policies: only the server routes touch them. Must run AFTER #22 and `dietitian-schema.sql`. Idempotent. Until it runs, the Chat tab shows the old WhatsApp button, hospital pages show no chat, and notes say they are not ready. **After running it, link each Premium dietitian's login:** `update public.inhouse_dietitians set user_id = (select id from auth.users where email = '<her login email>') where name = '<her name>';` Without that, her members see "Your dietitian is not ready to chat yet". |

   Two things worth knowing about that order. **Five of these files each contain
   their own `create or replace function public.handle_new_user()`**, and the last
   one to run wins, so `phone-schema.sql` must come after `schema.sql`,
   `blog-analytics.sql`, `partners-schema.sql` and `user-type-schema.sql`. Run
   them out of order and new sign-ups quietly stop getting a phone number, with
   no error anywhere.

   And `glucose-schema.sql` must run after `meal-history-schema.sql`, because it
   points at `meal_checks` and repairs it: the original file created a select rule
   and an insert rule and **no delete rule**, so the bin in the doctor report was
   quietly failing and the meal came back next time the card was opened.
2. **Authentication → Providers → Email**: enable it, and **turn OFF
   "Confirm email"** (so no confirmation email is sent — your requirement).
3. **Authentication → URL Configuration → Redirect URLs**: add
   `https://www.glufloat.com/reset-password` (and, for local testing,
   `http://localhost:3000/reset-password`). This is required for "Forgot your
   password?" on `/signin`: Supabase refuses to redirect a reset link to any
   URL not on this list, so without it every reset email link 404s or bounces
   back to Supabase's own default page instead of `/reset-password`.
4. **Project Settings → API**: copy these three values for §3 below:
   - Project URL
   - `anon` public key
   - `service_role` secret key (server-only — never shipped to the browser)

## 2. Paystack

**Moved to Glufloat's own Paystack account on 2026-12-11.** New pages, all
fixed amount, redirect `https://www.glufloat.com/unlock`: `glufloatbasic`
₦1,500, `glufloatplus` ₦2,500, `glufloatpremium` ₦4,500, `basicyearly`
₦14,400, `plusyearly` ₦24,000, `premiumyearly` ₦43,200. Webhook
`https://www.glufloat.com/api/paystack/webhook`, Transactions events only.
The slugs below are the OLD account's, kept as history. Refunds of payments
made before 2026-12-11 are done from the old account.

1. **Settings → API Keys & Webhooks**: copy your **Secret key** (starts `sk_`).
2. Set the **Webhook URL** to:
   `https://glufloat.vercel.app/api/paystack/webhook`
   (this is the endpoint I'm building — it verifies each payment and updates the
   subscriber's record, which is what stops URL sharing and powers churn/MRR).
3. On your **Payment Page** (paystack.shop/pay/glufloat-monthly), keep the
   ₦1,500 plan. We pass the signed-in user's email so the webhook can match
   payment → user. (The old redirect-to-`/unlock?code=` trick is no longer
   needed once accounts are live.)
4. **Two more hosted one-time payment pages, for Plus and Dietitian**: create
   `paystack.shop/pay/glufloat-plus` at a fixed ₦2,500, and
   `paystack.shop/pay/glufloat-dietitian` at a fixed ₦4,500 — same setup as
   the existing ₦1,500 page (one-time charge, not a subscription/plan page,
   for the Transfer/USSD reason above). The exact slugs must match
   `PAYSTACK_URLS` in `lib/access.ts`, and the exact kobo amounts (150000 /
   250000 / 450000) must match `TIER_AMOUNTS` in `lib/pricing.ts` — the
   webhook tells the three tiers apart ONLY by the amount charged, so a
   mismatch here silently grants the wrong tier.
5. **Three yearly pages, 20% off 12 months** (live 2026-10-11, checked by
   fetching each page): `glufloat-yearly` at ₦14,400, `glufloat-plus-yearly`
   at ₦24,000, `glufloat-premium-yearly` at ₦43,200. Slugs must match
   `PAYSTACK_YEARLY_URLS` in `lib/access.ts` and amounts `TIER_YEARLY_AMOUNTS`
   in `lib/pricing.ts`. A yearly amount buys 365 days, any other 30. The
   Monthly/Yearly switch is controlled by `YEARLY_ENABLED` in `lib/access.ts`.
6. **Three dietitian pages** (GluFloat for dietitians, 2026-10-13), one-time,
   fixed amount, same setup as the others: `glufloat-practice-5` at ₦12,000,
   `glufloat-practice-10` at ₦22,000, `glufloat-practice-20` at ₦40,000. On
   each, set **Redirect after payment** to
   `https://www.glufloat.com/dietitians/paid` (NOT /unlock). Slugs must match
   `PRACTICE_PAYSTACK_URLS` and amounts `PRACTICE_PLANS` in
   `lib/hospitalPlans.ts`. The claim and the webhook send these three amounts
   to `lib/practicePayment.ts`, never to a patient subscription, so they must
   never equal a patient amount (scripts/hospital-plans-test.ts checks this).
   Not `glufloat-dietitian`: that slug is the patients' Premium page.
   **Yearly, 12 months for the price of 10:** `glufloat-practice-5-yearly` at
   ₦120,000, `glufloat-practice-10-yearly` at ₦220,000,
   `glufloat-practice-20-yearly` at ₦400,000, same redirect
   (`https://www.glufloat.com/dietitians/paid`). A yearly amount buys 12 months
   (`PRACTICE_PAYSTACK_YEARLY_URLS`, `practiceMonthsForAmount`).

## 3. Vercel environment variables

Project → **Settings → Environment Variables** (Production + Preview):

| Name | Value | Exposed to browser? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL | yes (public) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key | yes (public) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key | **no — server only** |
| `PAYSTACK_SECRET_KEY` | Paystack secret key (`sk_...`) | **no — server only** |
| `ADMIN_PASSWORD` | a strong password you choose | **no — server only** |

The three server-only keys must **never** have the `NEXT_PUBLIC_` prefix, so
they stay on the server and out of the browser bundle.

## 4. Meal-time reminders (web push)

The reminder is the trigger that brings people back, so this is the step that
turns the habit layer on. Until `NEXT_PUBLIC_VAPID_PUBLIC_KEY` is set, the
opt-in card never even appears, and nothing is ever sent.

**a. Make the keys, once.** From `glufloat-web/`:

```bash
node -e "console.log(require('web-push').generateVAPIDKeys())"
```

**b. Add five variables** to `.env.local` and to Vercel (Production + Preview):

| Name | Value | Exposed to browser? |
|---|---|---|
| `VAPID_PUBLIC_KEY` | the public key from step a | **no — server only** |
| `VAPID_PRIVATE_KEY` | the private key from step a | **no — server only** |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | the **same value** as the public key | yes (public) |
| `PUSH_CRON_SECRET` | a long random string you choose | **no — server only** |
| `VAPID_SUBJECT` | `mailto:glufloat@gmail.com` (a real mailbox) | **no — server only** |

**c. Schedule three sends a day.** Use a free scheduler that can POST a URL
(cron-job.org, or Supabase `pg_cron` + `pg_net`). **Not Vercel Hobby cron**,
which only runs once a day.

Three jobs, all POSTing `https://www.glufloat.com/api/push/send` with the header
`x-cron-secret: <PUSH_CRON_SECRET>` and an empty body:

| Job | UTC (what the scheduler wants) | Nigerian time | What it says |
|---|---|---|---|
| breakfast | `0 6 * * *` | 07:00 WAT | "Your breakfast is ready." |
| lunch | `0 11 * * *` | 12:00 WAT | "Your lunch is ready." |
| dinner | `0 16 * * *` | 17:00 WAT | "Your dinner is ready." |

The words are **not** set in the scheduler. The route works out which meal it is
from the Nigerian clock and picks the wording itself (`MEAL_PUSH` in
`app/api/push/send/route.ts`). The three times must stay in step with
`checkBackMessage()` in `lib/mealtime.ts`, which promises the person those very
times inside the app.

**Three timezone traps, all of which bit during the first set-up.** The founder's
machine is on US Pacific while every user is in Nigeria, so anything that
auto-detects a timezone is 7 or 8 hours out:

1. **The scheduler auto-detects YOUR timezone, not your users'.** cron-job.org
   read the browser and set the account to US Pacific.
2. **The account timezone and the JOB timezone are two different settings.**
   Changing the account to `Africa/Lagos` left the existing job on UTC, so a job
   reading "7:00 AM" in the edit screen was really 7:00 UTC, i.e. 8am in Lagos
   and an hour late. Setting the account is not enough.
3. **The job list and the edit screen print different timezones** (the list uses
   the browser, the edit screen the job), so the two screens disagree and neither
   is lying.

Because of 2 and 3, **do not trust a time you read on the schedule screen.**
Verify from the job list's "Next execution" instead, which is the same moment
expressed in your own timezone. From US Pacific, correct looks like:

| Job | Next execution, seen from US Pacific | Wrong (job still on UTC) |
|---|---|---|
| breakfast | 11:00 PM | 12:00 AM |
| lunch | 4:00 AM | 5:00 AM |
| dinner | 9:00 AM | 10:00 AM |

The app itself is immune to all of this: `watHour()` fixes Nigeria at UTC+1 and
never reads the device clock. Only outside tools need watching.

**c2. The 2-hour meal test reminder: one more job, every 10 minutes.** It POSTs
`https://www.glufloat.com/api/push/meal-test` with the same `x-cron-secret`
header and an empty body, on the schedule `*/10 * * * *`. Timezone does not
matter for this one (it runs all day). It needs `meal-response-schema.sql`
(#19 above) to have been run; before that it answers 503 and names the file. A
correct call answers like `{"due":0,"sent":0}`. It sends each person ONE
reminder, about 2 hours after they tapped "Start my meal", and only if they
have not already saved their 2-hour test.

**The streak reminder needs no job of its own.** For anybody whose streak ends
that night, the dinner send says so instead of its usual second line
(`lib/mealReminders.ts`). Nobody is reminded of a meal they have already saved
today. Add `?dry=1` to count them without sending anything.

**d. Check it.** A correct call answers with JSON naming the meal and how many
devices were reached, and a wrong secret answers 401:

```bash
curl -X POST "https://www.glufloat.com/api/push/send" -H "x-cron-secret: <secret>"
# {"meal":"lunch","total":1,"sent":1,"removed":0}
```

Two honest limits, and they are already said in the opt-in copy: an iPhone must
have Glufloat added to the home screen first, and some older Android phones
suppress push. That is why the in-app greeting is the baseline and push is the
extra nudge.

**A third limit, and the reason the send is set up the way it is.** The 7am
reminder used to land at about 11am on an Android phone, every day, while lunch
and dinner were always on time. Nothing was wrong with the cron: the message
still said "Your breakfast is ready", which only happens when the route really
did run in the morning. The phone was the delay. Chrome delivers through FCM,
which holds an ordinary-urgency message while the handset is dozing overnight and
hands it over when it is next picked up. The route now sends **high urgency**
with a **four-hour life**, so the reminder may wake a sleeping phone and can
never be shown after its own meal has passed (`MEAL_PUSH_OPTIONS` in
`app/api/push/send/route.ts`). Even so, a phone in battery saver, or one of the
Android skins that force-stop background apps (Tecno, Infinix, Xiaomi, Oppo), can
still hold it — and it is now **dropped rather than shown late**, on purpose.
"Your breakfast is ready" arriving at lunchtime is worse than silence.

**e. Never rotate the keys once devices have subscribed.** A VAPID keypair is
what a browser's push service checks a send against, so replacing it silently
orphans every existing subscription: the rows stay in `push_subscriptions`, the
sends fail, and nobody is told. Rotating cost nothing on 2026-07-22 only because
the table held **0 rows**. Check that count before ever changing them again:

```sql
select count(*) from push_subscriptions;
```

**A NEXT_PUBLIC_ value is baked in at BUILD time, not read at run time.** Setting
it on Vercel does nothing until the next deploy. To prove a deploy really carries
it, load `/app` signed in and search the JavaScript it fetches for the key: it
lives in a lazily-loaded chunk, so it is NOT in the initial HTML and NOT in the
first chunks the page references. Looking only there gives a false negative.

## 5. Emails to users (Mailyte, mailyte.com)

GluFloat's addresses are on ImprovMX (free), which only receives mail. That
is fine: Mailyte sends from its own servers.

1. Make a Mailyte account (app.mailyte.com). Add the domain `glufloat.com`
   and the DNS records it gives (SPF, DKIM, DMARC). **Keep ImprovMX's MX
   records**: do not let Mailyte replace them unless you are moving your
   inboxes to Mailyte Mail. If a TXT record starting `v=spf1` already exists,
   do not add a second one: put Mailyte's `include:` into the same line.
2. Add the three senders and verify each: `care@glufloat.com` (diabetics and
   caregivers), `omole@glufloat.com` (health professionals, from the founder)
   and `support@glufloat.com` (the reply address). Mailyte emails each one to
   confirm; ImprovMX forwards it, so each must be an ImprovMX alias first.
3. Pass Mailyte's one-time marketing review (a dashboard step; the first
   campaign cannot go out before it).
4. Make an API key with the `contacts:read` and `contacts:write` scopes. In
   Vercel add `MAILYTE_API_KEY` (Production, sensitive), then deploy again.
5. Run `email-consent-schema.sql` (#20 above).
6. `/admin/email` > "Send list to Mailyte". It makes four contact lists
   (`GluFloat: Diabetic`, `Health professional`, `Caregiver`, `Not set`).
   Write the campaign in Mailyte and send it to one list.

Free plan (checked 2026-10-07): Marketing 500 contacts and 2,000 emails a
month; Send 500 emails a day; Mail up to 5 mailboxes.

## What I build once the above is in place
- Supabase client (browser + server) and session middleware.
- `/signup` (name, email, password) and `/signin` (email, password); no email
  confirmation.
- Gate: browsing is free, but tapping **Start my free trial** requires sign-in,
  and the 7-day trial + subscription state move from `localStorage` to the
  user's record.
- `/api/paystack/webhook` — verifies Paystack events, updates `subscriptions`
  and `payments`.
- `/admin` — one password-protected screen: signups, active trials, trial→paid
  conversion, active subscribers, MRR, churn, and retention by cohort.

**#40 `nut-allergy-schema.sql`**: the nut allergy answer on the account (My details). Until it runs, the answer is kept on the device only.

**#41 `creator-partners-schema.sql`**: creator partners (codes, the people they bring, their earnings and payouts). Run 2026-11-07. Until it runs, creator links are page not found, no code box shows, and payments behave exactly as before.

**#42 `pharmacy-partners-schema.sql`**: pharmacy partners (a creator partner with `kind = 'pharmacy'`, plus branch, address and contact person) and `creator_link_visits` (one row per device the first time it opens a partner's link). Run AFTER #41. Until it runs, admin cannot add a pharmacy (it says so) and no visits are counted; creators work exactly as before.

**#43 `patient-free-days-schema.sql`**: a dietitian chooses her patients' free days, none or 7 (`hospitals.patient_free_days`, her setting; `hospital_patients.free_days`, one invite's own choice). Run AFTER #32. Until it runs, every new patient gets 7 free days and her choice does not save (the screen says so).

**#44 `patient-price-schema.sql`**: a dietitian's price for one patient (`hospital_patients.price`, null = her usual price), set when she adds them or on their page. Run AFTER #32. Until it runs, every patient pays her usual price and the per-patient price does not save (the screen says so).

**#45 `invite-earnings-schema.sql`**: invite a friend pays money, not days (`invite_earnings`, `user_bank_accounts`). Run AFTER #21. Until it runs, an inviter still gets the old 5 free days. **Run by the founder 2026-12-02.**

**#46 `emr-schema.sql`**: the hospital records-system (EMR) link: `hospital_patients.hospital_number / emr_share / emr_share_at`, `emr_keys`, `emr_access_log` (server only). Run AFTER #22. Until it runs, the copy-link button still works and nothing else shows. **Run by the founder 2026-12-08.**

**#47 `planned-meals-schema.sql`**: `planned_meals`, the meals a person chose for a day ("Choose this meal", the Planned meals tab), kept on the account. Until it runs, chosen meals are kept on the phone only and /admin shows "waiting for the database update". **Run by the founder 2026-12-18.**

**#48 `sugar-targets-emails-schema.sql`**: `profiles.sugar_targets` (a person's before-meal and after-meal targets) and `member_emails` (one row per person per day for the automatic 7am emails; its primary key is the one-a-day lock). Until it runs, targets stay on the phone and no automatic email is sent. **Run by the founder 2026-12-23.**

**#49 `rewards-schema.sql`**: points and rewards (`reward_devices`, `reward_prefs`, `reward_claims`, `hospitals.rewards_cash`, and the `rewards` switch in `app_settings`, OFF to begin with). Running it changes nothing for members: turn the rewards on in Admin > Rewards. Until it runs, that page says "waiting for the database update". **Run by the founder 2026-12-24.**

**#50 `feedback-invites-schema.sql`**: `member_feedback` (the feedback box and the one-tap answers in the "access has ended" email, read in Admin > Feedback) and `invite_link_visits` (one row per phone per inviter). Until it runs, feedback is emailed to glufloat@gmail.com instead and "Links opened" shows a dash.

**#51 `height-estimate-schema.sql`**: marks a height that is an estimate (My details, "I don't know my height"). Until it runs, the mark is kept on the person's own phone, so their care team would still see a BMI.

**#54 `trial-and-proof-schema.sql`**: the free trial can be started once (a person could move their own start date), and `email_proofs`, the 6-digit code asked before a reward is sent. Until it runs, no code is asked.

**#53 `own-email-block-schema.sql`**: the database refuses a new account, or a changed email, at @glufloat.com. A script of ours that must make one first sets `app_settings` key `own_accounts_open` to `{"until": "<2 minutes from now>"}` (see `scripts/emr-demo.mjs`).

**#52 `weight-tracking-schema.sql`**: marks a weight that is an estimate (My details, "I don't know my weight"), lets a click on the meals box in a blog post be kept, and adds `site_events` (home page, sign-up buttons and sign-up steps, before an account). **Run by the founder 2026-12-28.**
