# Background removal

**Status: decided on 29 December 2026.** Version 1 uses `@six33/react-native-bg-removal` 1.3.4 for cutouts. See [Decision](#decision).

## Libraries compared

Checked on 28 December 2026 against the published npm packages and their Android source. Maintenance is judged from npm release history only; repository activity and issue trackers were not reviewed. Licences are those declared in each `package.json`.

| Library                                     | ML Kit model      | Latest release               | Licence | Notes from the Android source                                                                                                              |
| ------------------------------------------- | ----------------- | ---------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `@six33/react-native-bg-removal`            | Subject           | 1.3.4, 9 January 2026        | MIT     | Applies photo rotation on Android 9 and newer, shrinks to 4 megapixels, returns a trimmed PNG, requests the model at install               |
| `@nitro-mlkit/subject-segmentation`         | Subject           | 0.1.0-beta.0, 19 August 2026 | MIT     | One beta release, ignores photo rotation, decodes at full size, needs `react-native-nitro-modules`                                         |
| `rn-remove-image-bg`                        | Subject           | 0.0.33, 9 June 2026          | MIT     | Pre-1.0, ignores photo rotation, waits and retries while the model downloads, needs Nitro and two more Expo packages, runs a `postinstall` |
| `expo-background-remover`                   | Subject           | 1.3.1, 11 April 2026         | MIT     | All releases within two days, shrinks photos towards 512 pixels before segmenting                                                          |
| `react-native-background-remover`           | Selfie (not fit)  | 0.3.2, 17 December 2024      | MIT     | Made for people, saves JPEG so transparency is lost                                                                                        |
| `@jacobjmc/react-native-background-remover` | Selfie on Android | 1.0.2, 5 August 2025         | MIT     | Same Android code as the row above                                                                                                         |

The four subject libraries call the same Google model, `play-services-mlkit-subject-segmentation:16.0.0-beta1`, so cutout quality should be similar. They differ in how they prepare the photo and in upkeep.

## Why this library

It is the only subject library found that has a stable version number, handles rotation, limits memory use and adds no further dependencies.

Risks:

- No release for almost a year.
- It uses a React Native package class that is deprecated, and declares old Android build defaults.
- ML Kit subject segmentation is [in beta](https://developers.google.com/ml-kit/vision/subject-segmentation/android), with no service guarantee, and is covered by the [ML Kit terms](https://developers.google.com/ml-kit/terms), not the MIT licence.
- The model is downloaded by Google Play services. A phone without Play services, or one that has not finished downloading, gets no cutout.

## How the app uses it

`createCutout(photoUri)` in `apps/mobile/src/cutout/createCutout.ts` is the only code that touches the library. It returns `{ status: 'cutout', uri }` or `{ status: 'unavailable' }`, including after 30 seconds without an answer. When the library finds nothing to keep, it reports success with a blank 1x1 image, so `createCutout` reads the size of the result and treats that as unavailable. Replacing the library means changing that file.

For issue 6: the cutout is a PNG trimmed to the subject, saved in the app's files folder under the photo's file name, and nothing deletes it. The library handles one photo at a time.

The app resizes the photo to 1600px before cutting it out, and saves the cutout as WebP to keep its transparency.

`apps/mobile/plugins/withMlKitModels.js` merges the model list with the one the development launcher declares (`barcode_ui`). Without it the two values conflict when Android manifests are merged.

## Run the test

1. Follow the [README](../../README.md#run-the-app) to start the database and API, then run `pnpm android` with a real phone connected. If the build fails, record the error here.
2. Sign in, open Settings, then "Test background removal". Keep the phone online. If the first attempt says "Cutout unavailable", wait a minute and try again while the model downloads. Do not count that attempt.
3. Photograph each garment once with "Take photo". Use a plain background for half and a cluttered one for the other half, as listed.
4. Record the time shown and rate the cutout:
   - **Good:** the whole garment, with clean edges.
   - **Usable:** small flaws that you would accept in your own closet.
   - **Unusable:** part of the garment is missing, background remains that you would not accept, or no cutout.
5. After the run, try one photo from the gallery, and one in aeroplane mode.

## Results

Phone and Android version: OnePlus CPH2653, Android 16

The project owner ran the test on this phone and reported that it passed: at least 14 of the 20 garments were Good or Usable. The rating, time and notes for each garment were not written down, so those columns are empty. The owner did not report on the empty surface, the gallery photo or aeroplane mode.

| #   | Garment                 | Group     | Background | Quality | Time (ms) | Notes |
| --- | ----------------------- | --------- | ---------- | ------- | --------- | ----- |
| 1   | Black T-shirt           | Dark      | Plain      |         |           |       |
| 2   | Navy trousers           | Dark      | Cluttered  |         |           |       |
| 3   | Dark jacket             | Dark      | Plain      |         |           |       |
| 4   | Black dress or jumper   | Dark      | Cluttered  |         |           |       |
| 5   | White shirt             | White     | Plain      |         |           |       |
| 6   | White T-shirt           | White     | Cluttered  |         |           |       |
| 7   | White trousers or skirt | White     | Plain      |         |           |       |
| 8   | White knitwear          | White     | Cluttered  |         |           |       |
| 9   | Striped top             | Patterned | Plain      |         |           |       |
| 10  | Checked shirt           | Patterned | Cluttered  |         |           |       |
| 11  | Floral dress or top     | Patterned | Plain      |         |           |       |
| 12  | Printed T-shirt         | Patterned | Cluttered  |         |           |       |
| 13  | Trainers                | Shoes     | Plain      |         |           |       |
| 14  | Boots                   | Shoes     | Cluttered  |         |           |       |
| 15  | Formal shoes            | Shoes     | Plain      |         |           |       |
| 16  | Sandals                 | Shoes     | Cluttered  |         |           |       |
| 17  | Belt                    | Accessory | Plain      |         |           |       |
| 18  | Bag                     | Accessory | Cluttered  |         |           |       |
| 19  | Hat                     | Accessory | Plain      |         |           |       |
| 20  | Scarf, watch or glasses | Accessory | Cluttered  |         |           |       |

## Decision

Keep `@six33/react-native-bg-removal` 1.3.4 and ship version 1 with cutouts. The rule set before the test was that 14 or more Good or Usable garments out of 20 (at least 70%) keeps the library, and fewer means shipping without cutouts.

Reconsider if cutouts often fail or feel slow in daily use, or if the library stops building with a new Expo version. Only `createCutout` would need to change.
