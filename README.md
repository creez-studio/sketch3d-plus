# Sketch3D — Android wrapper

This is an Android Studio project that wraps the **Sketch3D** web app
(`notebysebas/sketchbook-v8`) in a native WebView shell, so it installs and runs
like a normal Android app.

## Opening it

1. Unzip the project.
2. Android Studio → **Open** → select the `Sketch3D` folder (the one with
   `settings.gradle.kts` in it).
3. Let Gradle sync. First sync will download the Android SDK platform/build
   tools it needs if you don't already have them — that can take a few minutes.
4. Run on a device or emulator (▶ button). **Emulator note:** pick an image with
   Play Store / Google APIs and a GPU-accelerated system image — this app draws
   in WebGL, and software-only emulator renderers can be very slow or refuse to
   show any 3D content. A physical device is the more reliable way to try it.

If Android Studio offers to upgrade the Android Gradle Plugin/Gradle version
when you open the project, that's safe to accept — this project intentionally
pins a slightly older (but fully current and Google-supported) toolchain
version rather than the bleeding-edge one, for reliability.

One honest caveat: this project was assembled without access to the Android
SDK or Google's Maven repository, so it hasn't been compiled end-to-end. Every
version number and API used was checked against current documentation, but
Android Studio's first sync/build is the real test — if something doesn't
line up, it's most likely a one-line fix (a dependency version bump, etc.),
and the error message from Gradle will point at it directly.

## What's actually here

`app/src/main/assets/www/` contains the original web app almost unchanged —
same `index.html`, same ~11,000 lines of app logic, same UI. Three changes
were made to it:

1. **Three.js and the "DM Mono" font are now bundled locally** instead of
   loaded from cdnjs.cloudflare.com / fonts.googleapis.com. This was the app's
   *only* two external dependencies — with them vendored, the app needs no
   internet access at all, works the same on a plane as on wifi, and the
   manifest requests **zero permissions**.
2. **`android-bridge.js`** — a small script that makes the app's export
   buttons (PNG / SVG / JSON / GLB / OBJ / USDA / USDZ) actually work. The web
   app saves files the normal browser way: a hidden `<a download>` link
   pointing at a `blob:`/`data:` URL. A bare Android WebView doesn't know
   what to do with that — clicking it does nothing. This script catches those
   clicks, reads the file contents in JS, and hands them to native Android
   code, which writes them to the device's **Downloads** folder. This is the
   one piece of real reverse-engineering-adjacent work here: nothing in the
   original 11,000-line app file was touched to make this work.
3. **`sw.js`** — dropped one line referencing the now-vendored Google Fonts
   URL, since a service worker's `cache.addAll()` fails entirely if even one
   URL in the list can't be fetched.

`app/src/main/java/com/notebysebas/sketch3d/` has the native Kotlin side:

- **`MainActivity.kt`** — creates the WebView, serves the app's files through
  `WebViewAssetLoader` (so the page runs on a real `https://` origin rather
  than `file://`, which is what makes IndexedDB/localStorage — and therefore
  the app's autosave — behave reliably), wires up the JSON file-import picker,
  handles the back button, and recovers if the WebView's renderer ever crashes
  (a real risk for a WebGL-heavy app on lower-end devices).
- **`AndroidSaver.kt`** — the native half of the export/download bridge
  described above.

## Design choices worth knowing about

- **`minSdk = 29`** (Android 10, 2019+): lets saving use the modern
  `MediaStore` API with no storage permission at all. Going lower would mean
  requesting `WRITE_EXTERNAL_STORAGE` and branching the save code for older
  devices — a real cost for very little reach at this point.
- **No permissions in the manifest, at all.** Genuinely nothing to review or
  worry about — no internet, no storage, no camera/mic.
- **`compileSdk` / `targetSdk = 36`**, AGP 8.9.2, Gradle 8.11.1, Kotlin 2.1.0 —
  current, mutually-compatible, and confirmed against live Android developer
  documentation while this was built (Aug 2026), rather than relied on from
  memory.
- The app icon, adaptive icon, and round icon were all generated from the web
  app's own `icon-512.png`, so the installed app looks like it belongs to the
  same product as the website.

## If you want to change the package name

It's currently `com.notebysebas.sketch3d` (`app/build.gradle.kts` →
`namespace`/`applicationId`, and the folder path under
`app/src/main/java/`). In Android Studio, right-click the
`com.notebysebas.sketch3d` package → **Refactor → Rename** is the easiest way
to change it everywhere consistently, rather than editing the folder and
files by hand.
