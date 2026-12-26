---
order: 6
section: sp-announcement-countdown
title: Countdown bar
summary: An announcement bar that counts down to a deadline in the time zone you choose, then hides itself.
template: Header, or any page
---

## What it does

A bar with a message, an optional link and an optional countdown. The deadline is a real moment in the time zone you choose, the same for every shopper. When it passes, the bar goes away. It never starts again by itself.

With several dates, the bar shows the next one and moves on when it passes.

## Set it up

1. Add **Announcement countdown** to the header group, so it shows on every page.
2. For one deadline, fill in **Date** (`2027-12-12`) and **Time** (`23:59`), and choose the time zone.
3. For several, list them under **Several dates**, one per line:

   ```text
   2027-01-08 10:00
   2027-01-29 10:00
   ```

   Write `{date}` and `{time}` in the message and they follow the next date: "Sale ends {date}, {time}."

4. Choose the word before the deadline, such as "Ends" or "Opens".

## Good to know

- Clock changes are handled. 10:00 in New York is 10:00 in New York, in winter and in summer.
- The bar accepts any future date, however far away, so check the year.
- A page loaded after the last deadline never shows the bar, even from a cache. The after-deadline message is only for pages that were already open.
- If a deadline passes on an open page, the bar closes over 200 ms, and the page below moves up once.
- A shopper who dismisses the bar doesn't see it again in that visit. The next date shows again.
- Shoppers can point at the countdown to see the deadline in their own time zone.
- For developers: **Theme setting with the dates** takes the ID of a theme setting that holds the same kind of list, so a line in the header can share it.
- With JavaScript off, the message shows without a countdown.
