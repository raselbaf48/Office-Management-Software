# Office Management Android — manual build notes

- App: `baf.officemanagement.app`, label "Office Management"
- Current release: **versionCode 2 / versionName 1.1** (`OfficeManagement-v11.apk`,
  copy at `~/workspace/OfficeManagement.apk`)
- Shell: Capacitor 7.6.11, loads live site `https://office-management-app.pages.dev`
  (`server.url` in `capacitor.config.json`); web deploys act as in-app updates.
- Bridge: `window.OfficeMateDownloader` (name intentionally identical to
  OfficeMate) — `saveBase64File`, `getVersionCode`, `getVersionName`,
  `downloadUpdate`, `getDistributionChannel`. `PLAY_BUILD = false`.

## Signing keystore — REUSE FOREVER

`android/manual-build/debug.keystore` (alias `androiddebugkey`) is this app's
own keystore, generated for v1.0. **Every future APK must be signed with this
same keystore** or updates will not install over the installed app. It is
git-ignored — never push it to the public repo; keep a private backup.
Cert SHA-256 (for `/.well-known/assetlinks.json`):
`C9:95:F0:DF:58:86:8E:13:1B:DA:3E:7F:2A:5B:56:97:A8:F9:FB:C1:C2:00:7E:3C:E8:56:EB:5D:A2:1C:E3:8A`

## Rebuild steps (sandbox manual pipeline)

Gradle daemon/worker loopback sockets fail in this sandbox, so only the
resource-link step runs through Gradle; the rest is manual.

1. Bump `versionCode`/`versionName` in `android/app/build.gradle`.
2. Resource link (JDK 17, Gradle 8.11.1; matching JVM args avoid the
   single-use-daemon fork that cannot connect):
   `GRADLE_OPTS="-Xms64m -Xmx1536m" gradle --no-daemon -Dorg.gradle.jvmargs="-Xms64m -Xmx1536m" -I manual-build/redirect-capacitor.init.gradle :app:processDebugResources`
   The init script points `:capacitor-android` at the local copy in
   `manual-build/capacitor-android/` (from `@capacitor/android` 7.6.11) so no
   npm install is needed in this repo. Output: linked `.ap_` +
   not-namespaced `R.jar` under `app/build/intermediates/`.
3. Compile Capacitor sources (59 files, `cap-sources.txt`) and app sources
   with `javac -encoding UTF-8 -source 17 -target 17`, classpath = android.jar
   + AAR transform `classes.jar`s + Capacitor library `R.jar`
   (`compile-classpath.txt` records the list used for v1.0).
4. Dex with `d8 --min-api 23` over `dex-inputs.txt`: `app.jar`, `cap.jar`,
   app not-namespaced `R.jar`, **all** AAR transform `classes.jar`s and the
   runtime JAR artifacts from the Gradle modules-2 cache (androidx
   annotation/arch-core/collection/concurrent/lifecycle-common, kotlin
   stdlib 1.9.25 + jdk7/jdk8, coroutines 1.6.4, jetbrains annotations,
   listenablefuture). Missing any of these crashes the app on launch.
5. Package **from the linked `.ap_`** (copy it, append `classes.dex` +
   `stage/assets/**` — `capacitor.config.json`, `capacitor.plugins.json`,
   `native-bridge.js`, stub `public/index.html`). Never unzip/rezip:
   `resources.arsc` must stay Stored (compress_type 0) or installs are
   rejected as a "compatibility issue".
6. `zipalign -p -f 4`, then `apksigner sign` with `debug.keystore`.
7. Verify before shipping: `aapt2 dump badging`, `apksigner verify`,
   `resources.arsc` Stored, `assets/capacitor.config.json` server.url, and a
   dex class-def diff against the last working APK (0 missing classes;
   v1.0 diffed against OfficeMate v1.8: 5082 classes each, only the 12
   app-package classes differ).

## v1.0 verification record (2026-12-07)

- APK size 5,968,000 bytes, MD5 `423f169e45950477f5f0619f58c33e95`
- Badging: `baf.officemanagement.app` v1/1.0, minSdk 23, targetSdk 35,
  label "Office Management"
- apksigner: v1+v2+v3 true, 1 signer (CN=Android Debug)
- `resources.arsc` compress_type 0 (Stored); manifest autoVerify host
  `office-management-app.pages.dev`, `.UpdateReceiver` declared

## v1.1 (2026-12-07) — launcher identity fix

- versionCode 2 / versionName 1.1, `OfficeManagement-v11.apk`,
  size 6,346,547 bytes, MD5 `0710f759fec526bb15694e9e7bf4de68`,
  same keystore/cert as v1.0.
- Generic launcher icon: BAF crest on white background (all densities,
  round + adaptive `mipmap-anydpi-v26`, `ic_launcher_background` = #FFFFFF).
- Dynamic launcher identity via activity-alias: `.MainActivity` no longer
  has MAIN/LAUNCHER (autoVerify VIEW kept); `.LauncherGeneric` (enabled,
  "Office Management", white crest) and `.Launcher155` (disabled,
  "155 UASU BAF", shield on navy #0A1A3A) both target `.MainActivity`.
  Bridge method `setLauncherOffice("155")` swaps the enabled alias
  (PackageManager + DONT_KILL_APP); any other value restores generic.
  Web app must call it after office selection/login.
- Verified: badging v2/1.1, apksigner v1+v2+v3, cert matches v1.0,
  `resources.arsc` Stored, dex class-def diff vs v1.0 = 5082/5082,
  0 missing / 0 extra, both aliases in manifest with correct enabled
  flags, generic icon corner pixel white.
- Build note: use build-tools **35.0.0** d8 with `--lib android.jar`
  (34.0.0 d8 NPEs on appcompat-resources); set TMPDIR under manual-build
  if /tmp is full.

## v1.2 (2026-12-15) — no visible side scrollbar
- versionCode 3 / versionName 1.2, `OfficeManagement-v12.apk`, size 6,346,547,
  MD5 `82569bbfd149069ad3efbf6c9eb6a5cd`, same keystore/cert.
- MainActivity disables WebView vertical/horizontal scrollbars (CSS alone
  cannot hide Android WebView overlay scrollbar user saw on Parade State).
- Verified: badging v3/1.2, cert SHA-256 matches, resources.arsc Stored,
  dex class-def diff vs v1.1 = 5082/5082, 0 missing/extra; live APK MD5 matched.
- Compile classpath needs android.jar + cap.jar prepended to compile-classpath.txt.

## v1.5 (2026-12-17) — version bump per update rule
- versionCode 4 / versionName 1.5, `OfficeManagement-v15.apk`, size 6,346,547,
  MD5 `e9f04ff6b826d508f8b472a6a8fb109d`, same keystore/cert.
- No native code change; web content loads live site (web was 1.4, this
  release is 1.5 per +0.1-per-update rule).
- Verified: badging v4/1.5, cert SHA-256 matches, resources.arsc Stored,
  dex class-def diff vs v1.2 = 5082/5082, 0 missing/extra.

## v1.6 (2026-12-17) — version bump per update rule
- versionCode 5 / versionName 1.6, `OfficeManagement-v16.apk`, size 6,346,547,
  MD5 `2e3ad6b4a7d7a0e116a897ca39a2cb96`, same keystore/cert.
- No native code change; web content loads live site (web 1.6, allocated =
  target fix; this release keeps Android version in step per +0.1 rule).
- Verified: badging v5/1.6, cert SHA-256 matches, resources.arsc Stored,
  dex class-def diff vs v1.5 = 5082/5082, 0 missing/extra.

## v1.7 (2026-12-17) — version bump per update rule
- versionCode 6 / versionName 1.7, `OfficeManagement-v17.apk`, size 6,346,547,
  MD5 `39c54b6f4a787b24ad731a9812966abf`, same keystore/cert.
- No native code change; web content loads live site (web 1.7, single-gap and
  daily-balance fix; this release keeps Android version in step per +0.1 rule).
- Verified: badging v6/1.7, cert SHA-256 matches, resources.arsc Stored,
  dex class-def diff vs v1.6 = 5082/5082, 0 missing/extra.

## v1.8 (2026-12-28) — native Share bridge + login Version label
- versionCode 7 / versionName 1.8, `OfficeManagement-v18.apk`, size 6,346,547,
  MD5 `1e4f759b0d5c7e0f98b471708dd966b5`, same keystore/cert.
- Bridge `shareFile(base64, filename, mimeType)`: writes cacheDir/shared/,
  FileProvider URI (provider already in manifest), ACTION_SEND chooser.
  Web Downloads/Preview Share uses it first (shareFileNative), then Web Share.
- Login portal shows Version label again (native getVersionName, else
  app-version.json).
- Verified: badging v7/1.8, cert SHA-256 matches, resources.arsc Stored,
  dex class-def diff vs v1.7 = 5082 -> 5083, 0 missing (1 extra lambda).
