# Google Play listing

Everything to paste into Play Console, Grow users, Store presence, Main store listing. Text is plain
ASCII and inside Google's limits. Publish it together with version 1.2.0: training
on your own is new in that version, and Google removes listings that promise features the app does not
have.

## Why it changes

On 2026-12-25 the live title said "Find Coaches" and the text sold coach search
and blood tests, which the app does not have. Trainers searching for a tool never saw it, and clients
who installed it to find a coach had nothing to find. Small apps rank for trainer searches, so those
words can be won; "workout log" alone is owned by apps with millions of installs.

## App name (30 max)

```
TrainerNearMe: Client Manager
```

## Short description (80 max)

```
Personal trainer app for clients, workouts, diet and fees. Or train on your own.
```

## Full description (4000 max)

```
TrainerNearMe is a free client manager for personal trainers, and a simple workout log for anyone who trains on their own.

FOR PERSONAL TRAINERS AND GYM COACHES

Run your whole client list from your phone, without a notebook or a spreadsheet.

- Clients: add a client in seconds. They do not need the app; you can log everything for them.
- Today: see who trained, who is slipping and who owes fees, on one screen.
- Fees: sell session or monthly packages, record payments and send a WhatsApp reminder with your UPI id.
- Attendance: tap a day to mark it. Sessions left in the package are counted for you.
- Workouts: log sets, reps and weight for each client, with last time in view.
- Diet: log meals with calories, protein, carbs and fat.
- Progress: records, strength graphs, body measurements, and this month against last month.
- Fitness tests and a health questionnaire for each client.
- Invites: send a client a code on WhatsApp. Once they join, you both see the same record.

TRAIN ON YOUR OWN

No coach? Start straight away.

- Log gym workouts, running, swimming, yoga, badminton, cricket, boxing, MMA and more.
- See your last session while you log, with a rest timer between sets.
- Track personal records, estimated one rep max and strength graphs.
- Log meals, calories and protein.
- Track weight, waist and other body measurements.
- Keep a streak, with an optional reminder on days you have not trained.
- Share your workout as a picture.
- Join a coach later with their code. Your history comes with you.

PRIVATE BY DESIGN

- No ads and no tracking.
- Your record is seen only by you, and by your coach if you join one.
- Delete your account and your data from inside the app at any time.

Good for personal trainers, gym trainers, strength coaches, yoga teachers, sports coaches and online coaches.

TrainerNearMe keeps records. It does not give medical or nutrition advice. You must be 18 or older. The app does not process payments; it records the amounts a trainer enters.
```

## Pictures

In `docs/store/`, made from the real app with made-up people:

- Feature graphic: `feature-graphic-1024x500.png`
- Phone screenshots, in this order: `01-today`, `02-fees`, `03-attendance`, `04-clients`, `05-log`,
  `06-graph`, `07-meals`, `08-share`

Remove the old feature graphic: it shows a map of "verified trainers near you", which is not in the app.

## Category and tags

- Category: Health and Fitness
- Tags: pick the closest that Play offers to personal training, workout tracking and fitness

## Release 1.2.0

Release name: `1.2.0`

```
<en-US>
- Train on your own: log workouts, meals and progress without a coach. Join one later and keep your history.
- Coaches: clients who install from your invite link get the code filled in.
- Share a workout as a picture.
- Optional workout reminders.
- Edit your own details.
- Fixes: full calorie totals, a fairer "slipping" list, and clearer records.
</en-US>
```

## Getting the first users

A good listing helps people who search. It does not bring the first users by itself: Google ranks
apps by installs, use and ratings, and the app has almost none yet. Trainers are the way in, because
one trainer brings 10 to 20 clients through invites.

1. Pick 10 trainers you can talk to in person (your gym first).
2. Sit with each one for 10 minutes and add three of their real clients together.
3. Ask them to invite one client in front of you.
4. After two weeks, ask the ones still using it for an honest Play review. Never pay for reviews or
   write them yourself; Google removes apps for that.

Message to send a trainer on WhatsApp:

```
Hi! I built a free app for personal trainers. It keeps your clients, attendance, workouts and fees in one place, and sends the fee reminder on WhatsApp for you. Your clients do not need to install anything.

Can I show you in 10 minutes? I will add your first clients with you.

https://play.google.com/store/apps/details?id=com.vaibhavbhardwaj.ironcoach&referrer=utm_source%3Dtrainer_outreach
```

Where installs come from: Play Console, Grow users, Store performance, Acquisition reports, by UTM
source. `trainer_outreach` is this message, `coach_invite` a client invite, `workout_card` a shared
workout, `friend` the "Tell a friend" row.
