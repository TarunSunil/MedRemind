# MedReminder

MedReminder is an installable, offline-first medication reminder web app. Medication schedules, dose history, theme, and reminder settings are stored on the device in IndexedDB.

## Run locally

```sh
npm install
npm run dev
```

## Check the app

```sh
npm test
npm run build
npm run preview
```

## Install on a phone

Open the deployed HTTPS site in your mobile browser, choose **Add to Home screen** or **Install app**, then open MedReminder from the home screen. Enable notifications and sound in the setup card.

## Back up your data

Open **Settings** to export or import a `medreminder-backup.json` file. Data is kept on the current device unless you export it.

## Reminder limitation

A web app can only ring while the page or installed app is running. Phones may suspend a closed page, so reminders are not guaranteed when the app is closed or the phone is locked. Reliable background alarms need a native Android app or a push server.
