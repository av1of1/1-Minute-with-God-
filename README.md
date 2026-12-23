# 1 Minute with God / 1 minuto con Dios

One Bible verse a day, what it means, and how to live it. It takes about a minute.

- **366 days of content:** one for every date, plus February 29. Christmas, New Year's and other dates have fitting verses.
- **For men and women:** same verse and meaning, with a different "Live it today" for each.
- **English or Spanish**, switchable at any time.
- **A daily notification** at the time each person picks, in their own time zone.
- **Listen:** the phone's own voice reads the day aloud, in either language.
- **Yesterday's verse** and **saved verses.** Saved verses stay on that phone only.
- **No sign-up.** The only things stored are a phone's notification address, language, time and time zone.

## Put it online (free, no credit card needed for the free plan)

Everything runs on one free Cloudflare account: the app, the database and the timer.

1. Create an account at [dash.cloudflare.com](https://dash.cloudflare.com/sign-up) and stay on the **Free** plan.
2. Open **Workers & Pages → Create application**, choose **GitHub**, and pick this repository.
3. Set the project name to exactly `1-minute-with-god`. It must match the name in `wrangler.jsonc` or the build fails.
4. Leave the other settings alone (deploy command: `npx wrangler deploy`) and choose **Save and Deploy**.

The database is created on the first deploy, and the notification keys on the first sign-up. You'll get a link like `https://1-minute-with-god.yourname.workers.dev`. That is the app: share it with anyone.

Prefer a terminal? `npm install`, then `npx wrangler login`, then `npm run deploy`.

**Keep the same web address.** Notifications are tied to it, so if it changes, people have to sign up again.

## Using it on a phone

- **Android:** open the link in Chrome, pick your options, tap **Start** and allow notifications.
- **iPhone (iOS 16.4 or newer):** open the link in Safari, tap **Share → Add to Home Screen**, and open it from there. Apple only allows notifications from apps on the Home Screen. The app explains this on screen.

## Limits of the free plan

The app sends up to 10 notifications a minute to stay inside Cloudflare's free limits. If 100 people all choose 7:00, the last ones arrive around 7:10. To raise it, change `BATCH` in `worker/index.js` (this may need Cloudflare's paid plan).

## Changing the content

All the text is in `public/devotionals.js`, in calendar order. Edit it and push; the site updates by itself.

Verses are from the World English Bible and the Reina-Valera 1909, both in the public domain. The Spanish spelling and accents were modernized; the words were not changed. Some long verses are shortened. The meanings and applications were written with AI, so have a pastor or a trusted reader review them.

## For developers

    npm install
    npm run dev      # http://localhost:8787
    npm test

`public/` is the app, `worker/` stores reminders and sends notifications every minute. `public/day.js` picks the day's entry for both.
