# Owner to-do list

Things only you can do (accounts, secrets, consoles, commits). Do them all at the end, in this
order. Each item says why it matters and exactly what to run or click. Claude keeps this file
up to date as phases finish.

Last updated: 2026-12-25 (section 11: release 1.2.0 and the store listing). **Start there.**

---

## 1. Git (do first)

- [x] **Untrack the committed binaries** (optional but recommended). They are build output and
  bloat the repo; the new `.gitignore` keeps them out from now on. The files stay on disk.
  ```bash
  cd "/d/Project Apps/trainernearme/trainernearme"
  git rm --cached backend/bin/ironcoach.exe backend/main.exe
  ```
- [x] **Commit** the work (suggested messages are at the end of each phase in
  `docs/relaunch-plan.md`).
- [x] **Normalize line endings once**, right after committing, so git stores Go files with LF
  (the CI formatting check expects it), then commit that separately:
  ```bash
  git add --renormalize .
  git commit -m "Normalize line endings (LF for Go files)"
  ```
- [x] **Push.** The deploy workflow now runs tests first and only deploys if they pass.

## 2. GitHub repository settings

Settings -> Secrets and variables -> Actions.

- [ ] **Secret `USDA_API_KEY`**: free key from https://fdc.nal.usda.gov/api-key-signup.html.
  Without it production uses the heavily rate-limited `DEMO_KEY` and food search fails under load.
- [ ] **Secret `ORACLE_KNOWN_HOSTS`**: pins the server's SSH identity so the deploy cannot be
  tricked into talking to an impostor. From your own machine:
  ```bash
  ssh-keyscan -H <your-oracle-vm-ip>
  ```
  Paste the whole output as the secret value.
- [ ] *(Optional)* **Variables `MIN_APP_VERSION`, `LATEST_APP_VERSION`, `CRITICAL_UPDATE_AFTER`**:
  drive the in-app update screens. `MIN_APP_VERSION` blocks older builds with "Time to update".
  `LATEST_APP_VERSION` shows older builds a dismissible "update available" bar: set it to the new
  version only once that release is live on Play. `CRITICAL_UPDATE_AFTER` (ISO time, e.g.
  `2026-12-03T10:00:00Z`) makes phones running older code install a newer patch at once. Each
  change needs a backend redeploy. Leave unset until needed (versions default to 1.0.0).

## 3. Server (Oracle VM)

- [x] ~~Backup before Phase 3~~: not needed. The production database was cleared on 2026-10-13
  (fresh start, your decision); there is no data migration.
- [ ] **Nightly backups** (Atlas free tier has none). Claude will write the cron script and the
  restore steps when you are ready; you need to run it on the VM once.
- [ ] **Upgrade the Oracle tenancy to Pay-As-You-Go** (still free within Always Free limits).
  Always Free idle instances can be reclaimed; PAYG accounts are not.
- [ ] **Free uptime monitor**: create a check on https://uptimerobot.com for
  `https://ironcoach.duckdns.org/healthz` (keyword `ok`, every 5 minutes, email alert).

## 4. Google Play Console and Google Cloud (before the new app ships)

These come up in Phase 4/5; listed here so nothing is forgotten.

- [ ] Register the **Play App Signing SHA-1** and the **upload key SHA-1** on the Android OAuth
  client in Google Cloud Console (needed for native Google sign-in in store builds).
- [ ] Publish the **privacy policy** and **account deletion** pages (Claude will write them; you
  enable GitHub Pages) and paste both URLs into Play Console.
- [ ] Fill **Data safety**, **Health apps declaration** and **content rating** using the answers
  Claude prepares.
- [ ] Store listing: see section 11 (the older title idea was over the 30 character limit).

---

## 5. Phase 4 (app foundation): things only you can do

- [ ] **Install the new dependencies' native code by making a development build.** The new app uses
  native modules (secure storage, Google sign-in) that do not run in Expo Go. From
  `trainernearme/frontend` in PowerShell 5.1:
  ```powershell
  npm install
  npx eas-cli login
  npx eas-cli build --profile development --platform android
  ```
  Install the resulting APK on your phone, then run `npx expo start --dev-client`.
- [ ] **Google sign-in SHA-1 fingerprints.** In Google Cloud Console, on the Android OAuth client
  for `com.vaibhavbhardwaj.ironcoach`, add the SHA-1 of: the EAS upload key
  (`npx eas-cli credentials --platform android`) and, after the first Play upload, the Play App
  Signing key (Play Console, Setup, App signing). Without the second one, sign-in fails only in the
  store build with "not set up for this build".
- [x] **Legal pages published on Google Sites** (text in `docs/legal/`):
  `https://sites.google.com/view/trainernearme-privacy`, `.../trainernearme-terms`,
  `.../trainernearme-delete`. The app (app.config.js) now links to them; reaches users with the
  next store build.
- [x] **Replace `[SUPPORT EMAIL]`** still showing on the published privacy and delete pages, then
  publish both sites again.
- [x] **Trader status declared** for the account (Play Console, Account details now shows Trader).
- [ ] **Public developer email and phone** (optional, privacy): they are shown globally under
  "App support". Replace the personal Gmail and mobile in Account details, "Details shown as part
  of your Play developer profile", with a dedicated support email and ideally a business number.
- [ ] **Per-app trader status (deadline February 2027).** For each app,
  on Policy and programs, App content: confirm the app's trader status and add the Terms of
  Service link `https://sites.google.com/view/trainernearme-terms`. Also paste the privacy URL
  (App content, Privacy policy) and the delete URL (Data safety, data deletion). If skipped, the
  app can be removed from Google Play.
- [ ] **Set the version gate** (optional): when you release a build that requires the new backend,
  set the GitHub variable `MIN_APP_VERSION` to `1.1.0` so older builds show "Update needed".
- [ ] **Smoke test on the phone** (15 minutes): sign in as a trainer, add a client, create an invite,
  sign in as that client on a second Google account, join, log a workout and a meal, check the
  trainer sees them, leave coach, delete the test accounts.

---

## 6. Phase 5 (v1 screens, fees and attendance): things only you can do

- [x] **Delete the three replaced screens** (Claude did not delete them without your OK; nothing
  imports them any more). They are tracked in git, but their Phase 4 edits are not committed yet,
  so commit first if you want the Phase 4 versions in history. In PowerShell 5.1:
  ```powershell
  cd "D:\Project Apps\trainernearme\trainernearme\frontend\app\screens"
  Remove-Item DashboardScreen.tsx, ClientHomeScreen.tsx, TraineeDetailScreen.tsx
  ```
- [ ] **Rebuild the development build** because `expo-store-review` (the Play review prompt) is a
  new native module: `npx eas-cli build --profile development --platform android`, then install it.
- [ ] **Test on the phone** (these cannot be checked without a device):
  1. Trainer: Account, then open a client, Fees, "My UPI id for reminders", save your UPI id.
  2. Sell a "2 sessions, 1000 rupees" package, record a 400 rupee payment, tap "Remind on
     WhatsApp": WhatsApp must open with the message. WhatsApp often does not make the `upi://`
     link tappable; the message also contains the UPI id and amount in words, which is the fallback.
  3. Mark attendance on two days: the package shows "Used up"; unmark one: 1 session left.
  4. Client account: the Today card, quick log, Fees and Attendance (read only).
  5. Log a 4th workout as the client: the Play review prompt appears once (it only appears in
     builds installed from Play, so it may not show in a development build).
- [ ] **Privacy policy and Data safety**: fees, payments and attendance are now stored (amounts the
  trainer records, no card or bank details). Tell Claude when you reach the legal pages so the
  policy text and the Data safety answers include "financial information entered by the trainer".
- [ ] **Backend deploy**: the backend adds three MongoDB collections (`packages`, `payments`,
  `attendance`) and their indexes; they are created automatically at startup. No env vars changed.


---

## 7. UI redesign (navy and gold, dark mode): things only you can do

Plan: `docs/ui-redesign-plan.md`. Type-check, lint, 84 tests and the web build all pass; what is
below needs a real phone.

- [ ] **Dark mode needs a new build.** `userInterfaceStyle` changed from `light` to `automatic` in
  `app.config.js`; that is native config, so an over-the-air update alone keeps the app light.
  Everything else (fonts, colors, animations, haptics) works over the air on the current build.
  From `trainernearme/frontend` in PowerShell 5.1:
  ```powershell
  npm install
  npx eas-cli build --profile development --platform android
  ```
- [ ] **Look at it on the phone** (20 minutes). The app now opens in LIGHT whatever the phone's
  setting is; switch with Account > Settings > Appearance (Light / Dark / System). Check both:
  1. Sign in screen: light: warm cream, navy "Trainer" + amber "NearMe", solid navy Google
     button, dark status bar icons. Dark: navy, white button, white status bar icons.
  2. Trainer Today: cream header (navy in dark) with your Google photo, three white stat tiles,
     Slipping / Fees due / Trained today with avatars; pull down to refresh (no seam above the
     header). Status bar icons dark in light mode.
  2b. Appearance: pick Dark, close the app fully, reopen: it should open in dark straight away
     (no light flash). Pick System and change the phone's dark mode: the app follows.
  3. Tap around: buttons and cards shrink slightly on press; selecting chips and tabs gives a
     soft vibration. With Settings, Accessibility, "Remove animations" on, things fade instead.
  4. Open a client: the sliding pill tabs, Fees (big amount, progress bar), Attendance calendar,
     Workouts (set chips), Diet, Weight chart, Profile.
  5. Phone text size at the largest setting: nothing should overlap or cut off.
  6. Clients tab, Account, Coach profile (PIN Autofill and "Use my current location").
- [ ] **Delete `frontend/components/TodayRow.tsx`** if you agree: nothing uses it any more
  (replaced by `ListRow`). It is tracked in git, so it can be recovered. In PowerShell 5.1:
  ```powershell
  Remove-Item "D:\Project Apps\trainernearme\trainernearme\frontend\components\TodayRow.tsx"
  ```
- [ ] **New store screenshots** once you like it on the phone: the old ones show the cream design.
- [ ] **(Optional) Light splash screen.** The first second after tapping the app icon (the native
  splash, and the "restoring session" screen after it) stays navy, because
  `assets/images/trainernearme-logo.png` has the navy background baked into the image. For a
  light splash, export the logo with a transparent background (dark "Trainer" text), save it as
  `assets/images/trainernearme-logo-light.png`, and ask Claude to wire it up (needs a new build).

## 8. Server collision with Snookit, and web back button (2026-11-02)

- [ ] **Push the backend change** (Caddyfile, docker-compose.yml, deploy workflow). The deploy
  recreates Caddy with the new Caddyfile, which now also holds Snookit's route. Afterwards check
  both, in PowerShell 5.1:
  ```powershell
  curl.exe -s https://ironcoach.duckdns.org/
  curl.exe -s https://snookit.duckdns.org/healthz
  ```
  The first must say "Hello, TrainerNearMe!", the second "ok".
- [ ] **Redeploy the web app** so the back button fix reaches trainernearme.expo.app (same way you
  deployed it last time).
- [ ] **On the phone (web):** open a client, press the phone's back button: you should land on the
  Clients list, not leave the site. Back on the first screen still leaves the site (nothing to go
  back to).
- [ ] **(Optional, Snookit repo) Rename Snookit's compose service from `api` to `snookit-api`**
  (and the `docker compose ... api` commands in its deploy workflow). Not needed for the fix, but
  it stops the name `api` from pointing at two apps on TrainerNearMe's network.

## 9. FitNotes-style logging, body tracker, progress (2026-11-06)

Plan: `../plans/2026-11-06-fitnotes-style-logging/overview.md`. Backend build, vet and tests pass;
frontend type-check, lint and 129 tests pass; screens checked on web with mock data.

- [ ] **Deploy the backend first** (push; the deploy workflow runs tests). The new endpoints are
  additive and old app versions keep working. New indexes are created at start-up; check the log
  shows no index errors. Existing clients get the new Cardio category the first time their
  categories load.
- [ ] **Then ship the app over the air** (no new native libraries, so no new build is needed),
  the same way as the last update.
- [ ] **Run the integration tests once against a local MongoDB** (they skip without one). In
  PowerShell 5.1, from `trainernearme/backend`, with a local mongod on port 27017:
  ```powershell
  $env:MONGODB_TEST_URI = "mongodb://localhost:27017"
  go test ./services ./routes
  ```
- [ ] **On the phone (15 minutes):**
  1. Client Today: two big buttons (your activities), plus "Other activity" and "Edit activities".
  2. Log gym workout, Back, Seated Cable Row: the "Last time" line, steppers pre-filled, Save set,
     the rest timer counts down and buzzes, tap a set to edit, add a note or delete it.
  3. History and Graph tabs (ranges, tap a point, Personal records).
  4. Log cardio, Running (Treadmill): distance and time, the pace shows on the set.
  5. Client record: Workouts (calendar icon), Progress (Compare two dates), Body (each measurement).
  6. Trainer: the client form has "What they train"; Today shows "Wins this week" after a PR.
- [ ] **Delete three files nothing uses any more**, if you agree (all tracked in git, so they can
  be recovered): the old one-exercise log form, the old 9-chip quick log and the old Weight screen
  (replaced by Exercise, ActivityLogButtons and Body). In PowerShell 5.1:
  ```powershell
  Remove-Item "D:\Project Apps\trainernearme\trainernearme\frontend\app\screens\AddExerciseFormScreen.tsx"
  Remove-Item "D:\Project Apps\trainernearme\trainernearme\frontend\components\QuickLogChips.tsx"
  Remove-Item "D:\Project Apps\trainernearme\trainernearme\frontend\app\screens\ProgressScreen.tsx"
  ```
  Then ask Claude to remove the `AddExerciseForm` route from `RootNavigator.tsx` and
  `types/navigation.ts`.

## 10. UX walkthrough fixes: one style, safe areas, tablets (2026-11-29)

Every screen was walked on web (Playwright) as a new trainer and a new client, at 390 px, 320 px
and tablet 820 px, light and dark, against a throwaway local database. Backend build, vet and
tests pass; frontend type-check, lint and 138 tests pass.

- [ ] **Deploy the backend** (push; the deploy workflow runs tests). One rule changed: a client
  who logged anything today is no longer listed as "Slipping" on Today (before, an early-week
  score put them there even right after a workout). Old app versions keep working.
- [ ] **Ship the app over the air** (no new native libraries, so no new build is needed), the
  same way as the last update.
- [ ] **On a real Android phone (10 minutes), with gesture AND 3-button navigation if you can:**
  1. Add client, Coach profile, Sell package, onboarding: the bottom button sits fully above the
     navigation bar (web cannot show this; the fix adds the phone's bottom inset).
  2. Bottom tab labels (Today, Clients, Account) are not cut off.
  3. Date of birth / Start date / assessment date open the calendar sheet; "Choose a year" works.
  4. Coach profile: tap the photo to upload one (replaces the old "Photo link" field).
  5. A toast (e.g. after saving) appears below the status bar, not under the notch.
- [ ] **Optional clean-up, if you agree:** `@react-navigation/material-top-tabs`,
  `react-native-tab-view` and `react-native-pager-view` are no longer used by any screen (the
  Profile section now uses the app's own switcher). Removing them changes native code, so do it
  only together with your next store build. Ask Claude to remove them then.

## 11. Release 1.2.0: train on your own, sharing, new store listing (2026-12-25)

Plan: `../plans/2026-12-25-open-door-and-growth/overview.md`. Do these in order.

- [x] **1a. Commit and push 1.2.0** (55fb094). Its deploy failed in the tests, so nothing went live.
- [x] **1b. Fix pushed and deployed** (bf30cbe). TrainerNearMe, MetroWake and Snookit all answer ok. Keep the
  MetroWake block in `backend/Caddyfile`: a deploy without it takes MetroWake offline.
- [x] **2. Legal pages published** on 2026-12-25 with the new texts and the support email.
- [x] **3. Build 1.2.0** (version code 25), done on 2026-12-25:
  https://expo.dev/accounts/vaibhav07351/projects/IronCoach/builds/9480db6a-d930-49ab-97e8-d3be81707000
- [x] **4. Production release sent to Google** on 2026-12-26, full rollout, together with the new store
  listing, the new privacy policy link and the updated Data safety answers (UPI id and fee records). The
  app icon and banner are labelled as made with AI, because the logo came from ChatGPT.
- [ ] **5. Check on a real phone after updating.** A browser cannot show these:
  1. "Share this workout" sends a picture to WhatsApp.
  2. Account, Workout reminder: Android asks for permission; the reminder arrives at that hour (easiest
     to pick the next one), and does not arrive on a day already logged.
  3. As a trainer, invite a client. On a phone without the app, open the invite link from WhatsApp and
     install from Play: the code is filled in on "With my coach".
- [ ] **6. Check Play Console, Policy status** once 1.2.0 is live: "App must target Android 16" should be
  gone. Version 1.2.0 targets it on both Production and Internal testing.
- [ ] **7. Once 1.2.0 is live on Play:** set the GitHub variable `LATEST_APP_VERSION` to `1.2.0` and run
  the deploy workflow again, so older installs see "update available".
- [ ] **8. Show it to 10 trainers** (steps and message in `docs/store-listing.md`). This is what brings
  users.
- [ ] **(Optional) Redeploy the web app**, which still has the old version.

Changed for coaches: a new coach profile is private until the coach turns on "Show my profile to people
looking for a coach". Before, it was on from the start, which did not match the privacy policy.
Existing coaches keep their current setting.

## 12. Rename: Iron Coach is now TrainerNearMe everywhere (2026-12-26)

Done in the repo: Go module, imports, program name, photo folder, storage keys, app link prefix, docs.
Build, vet, backend tests (with `-race`), type-check, lint and 167 app tests pass.

- [x] **1. Commit and push** the rename.
- [x] **2. Rename the GitHub repo** to `trainernearme` (repo page, Settings, Repository name). GitHub
  forwards the old link, and secrets and variables stay.
- [x] **3. Rename the folders** with VS Code, Claude and terminals closed. The script also fixes the key
  path in metrowake, trading, snooker and platform, and points git at the new repo name:
  `../plans/2026-12-26-rename-to-trainernearme/rename-folders.ps1`
- [ ] **4. Create `trainernearme` on duckdns.org** pointing to 140.245.8.153. Then ask Claude to make the
  server answer both names and the next app version use the new one. Keep `ironcoach.duckdns.org` until
  every phone is past 1.2.0: versions 1.1.0 and 1.2.0 call it.

With the next store version, everyone signs in once more, because the saved data on the phone has new names.

Old name kept on purpose:
- `com.vaibhavbhardwaj.ironcoach`: Google never lets an app change its id.
- Expo project slug `IronCoach`: builds stop if it does not match the Expo project.
- Database `ironcoach`, server `ironcoach-api`, `~/ironcoach-backend` and its Docker network: only the
  owner sees them, and SnookIt and MetroWake are connected to that network.
