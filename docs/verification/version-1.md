# Version 1 verification

## Automated journey

`pnpm e2e` (see the README) covers: sign in with an emailed code, add a top, a bottom and shoes, create an outfit, wear it, choose an occasion and temperature, log the suggestion, and see the wear in Insights.

It passed on 30 December 2026 on an Android 15 (API 35) Pixel 6 emulator on an Apple silicon Mac, once with default settings and with dark mode and 2× text. CI uses the x86_64 image of the same version.

It does not cover real weather, the camera or the quality of background removal.

## Emulator checks

| Check                | How                                                                                                                                                                                                       | Result                                                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Screen reader labels | Every clickable control in the accessibility tree of Today, Closet, item details, edit item, add item, Outfits, outfit, outfit builder, Insights, History, Settings, delete account, location and sign-in | All have a label. TalkBack itself was not run                                                                                              |
| Touch targets        | The same trees                                                                                                                                                                                            | No control under 48dp, apart from ones cut off by a screen edge                                                                            |
| Large text           | Journey and screenshots at font scale 2.0                                                                                                                                                                 | Usable after the fixes below. Tab bar labels do not grow                                                                                   |
| Dark mode            | Journey and screenshots                                                                                                                                                                                   | All text readable                                                                                                                          |
| No connection        | Airplane mode after using the app, then restarting it                                                                                                                                                     | Today, Closet, item details, Outfits and Insights show saved data. Wearing or saving an outfit says "Not saved" and keeps what was entered |

## Problems found

| Problem                                                                                                                                   | State                         |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Edit item: the current photo stretched over the screen and hid the form                                                                   | Fixed                         |
| 2× text: "Swap" broke in the middle of the word                                                                                           | Fixed                         |
| 2× text: a two-line button label was not centred                                                                                          | Fixed                         |
| No connection after a restart: the outfit builder could not offer saved clothes                                                           | Fixed                         |
| No connection after a restart: searching or filtering the Closet tab shows an error and no clothes, although the unfiltered list is saved | Open, to be filed or accepted |

## On a real phone

Not done yet. Connect the phone by USB, run `pnpm phone`, then record the date, phone and Android version here with a result for each line.

- [ ] Sign in with a new email address; the code is at `http://127.0.0.1:54324`
- [ ] Add at least three garments with the camera, including the cutout preview
- [ ] Create an outfit, then wear it from the Outfits tab
- [ ] Choose a location, get a suggestion for today's weather and tap "Wearing this"
- [ ] Check that Insights shows what you wore
- [ ] With TalkBack on, repeat adding an item, building an outfit and logging a suggestion
- [ ] With font size and display size at their largest, look through every tab and Settings
- [ ] In dark mode, look through every tab and Settings
- [ ] In airplane mode, close and reopen the app, view your clothes and try to save a change

Report each problem as a GitHub issue.
