# iOS app & App Store release

The iOS app wraps the offline Learn Tłı̨chǫ experience (the same bundle as the
Android APK, built from `mobile/`) in a native Capacitor shell. It needs no
server, account or network connection, except to stream pronunciation audio.

| Item               | Value                                |
| ------------------ | ------------------------------------ |
| Bundle ID          | `ca.tlicho.learning`                 |
| Home-screen name   | Learn Tłı̨chǫ                         |
| Devices            | iPhone (portrait) and iPad           |
| Minimum iOS        | 15.0                                 |
| Toolchain          | Xcode 26+, Node 22+, pnpm            |
| Native plugins     | Haptics, Status Bar, Splash Screen   |
| Dependency manager | Swift Package Manager (no CocoaPods) |

## Before a public release: content licensing

`AUDIO_LICENSE_STATUS.md` says the dictionary text and audio are **not yet
cleared for public redistribution**. An App Store release distributes that
content publicly, so get written permission from the rights holder (or
replace the content with authorized material) before you submit for review.
Apple can also remove apps over content-rights complaints (Guideline 5.2).
TestFlight internal testing is fine meanwhile.

## Project layout

```
capacitor.config.ts          shared native config (iOS + Android)
ios/App/App.xcodeproj        Xcode project (open this)
ios/App/App/Info.plist       display name, orientations, export compliance
ios/App/App/PrivacyInfo.xcprivacy   Apple privacy manifest (no tracking/data)
ios/App/App/Assets.xcassets  app icon + launch images (generated)
ios/App/ExportOptions.plist  App Store Connect upload settings
resources/app-icon.svg       icon source artwork
resources/splash.svg         launch-screen source artwork
lib/native.ts                haptics/status-bar bridge (no-op on the web)
```

## Commands

```bash
pnpm ios:sync         # build mobile/out and copy it into the Xcode project
pnpm ios:open         # open the project in Xcode (macOS)
pnpm ios:assets       # re-render icon + splash PNGs from resources/*.svg
pnpm ios:screenshots  # App Store screenshots → dist/app-store-screenshots/
```

Run `pnpm ios:sync` after any web change; the Xcode project serves the copied
bundle in `ios/App/App/public` (git-ignored).

## Run on a simulator or device (macOS)

1. `pnpm install && pnpm ios:sync && pnpm ios:open`
2. In Xcode select the **App** target → _Signing & Capabilities_ → choose your
   Team. Automatic signing creates the profile.
3. Pick a simulator or a connected iPhone and press ⌘R.

## One-time Apple setup

1. Enrol in the [Apple Developer Program](https://developer.apple.com/programs/)
   (US$99/year). For a band, school or organization, enrol as an organization
   so the seller name on the App Store matches.
2. In [App Store Connect](https://appstoreconnect.apple.com) → _Apps_ → **+**
   → _New App_: platform iOS, name **Learn Tłı̨chǫ** (or available variant),
   primary language English (Canada), bundle ID `ca.tlicho.learning`
   (register it under _Certificates, IDs & Profiles_ if it isn't listed), SKU
   e.g. `tlicho-learning`.
3. _Users and Access_ → _Integrations_ → _App Store Connect API_ → generate a
   key with the **App Manager** role. Download the `.p8` file (one chance) and
   note the Key ID and Issuer ID.

## Upload a build

### Option A: GitHub Actions (no Mac needed)

Add these repository secrets (_Settings → Secrets and variables → Actions_):

| Secret                        | Value                            |
| ----------------------------- | -------------------------------- |
| `APPLE_TEAM_ID`               | Team ID from developer.apple.com |
| `APP_STORE_CONNECT_KEY_ID`    | API key ID                       |
| `APP_STORE_CONNECT_ISSUER_ID` | API issuer ID                    |
| `APP_STORE_CONNECT_KEY_P8`    | Full text of `AuthKey_XXXX.p8`   |

Then run **Actions → iOS → TestFlight → Run workflow**, or push a tag such
as `ios-v1.0.1`. The workflow checks the code, builds the bundle, archives
with automatic signing and uploads to App Store Connect. The version comes from
`package.json` and the build number from the workflow run number.

### Option B: Xcode on a Mac

`pnpm ios:sync && pnpm ios:open`, then _Product → Archive_ (destination
_Any iOS Device_), then _Distribute App → App Store Connect → Upload_. Bump the
build number (target → _General → Build_) for every upload.

Builds show up in TestFlight after processing (about 10–30 minutes).

## App Store listing checklist

| Field                           | Suggested value                                                       |
| ------------------------------- | --------------------------------------------------------------------- |
| Subtitle (30 chars)             | Words, sounds & daily practice                                        |
| Category                        | Education (secondary: Reference)                                      |
| Price                           | Free                                                                  |
| Privacy Policy URL              | `https://learntlicho.ca/privacy` (deploy the website first)           |
| Support URL                     | `https://learntlicho.ca/about`                                        |
| App Privacy ("nutrition label") | **Data Not Collected**                                                |
| Age rating                      | 4+ (answer "None" to every content question)                          |
| Export compliance               | Already declared in Info.plist (`ITSAppUsesNonExemptEncryption = NO`) |
| Screenshots                     | `pnpm ios:screenshots` → upload `iphone-6.9/` and `ipad-13/`          |
| Sign-in for review              | Not required (no accounts in the app)                                 |

Suggested description:

> Learn Tłı̨chǫ, one word at a time. Follow a playful lesson trail through
> people, home, land, body and everyday conversation. Hear pronunciation,
> check your answers, and keep words fresh with spaced-repetition Practice
> that brings each word back right before you'd forget it.
>
> • 100 real Tłı̨chǫ words with English meanings and examples
> • Short lessons with hearts, streaks and XP
> • Smart review schedule that adapts to you
> • Searchable word library
> • Works offline. No account, no ads, no tracking.

Review notes to paste in _App Review Information_:

> The app needs no login. Progress is stored on the device. Tap
> "Continue learning" to start a lesson; after finishing one, Practice
> unlocks spaced-repetition reviews. Pronunciation audio streams from
> dictionary.tlicho.biz when the speaker button is tapped.

## Updating the app

1. Make web changes, bump `version` in `package.json`.
2. Push an `ios-v<version>` tag (or run the workflow).
3. In App Store Connect create the new version, pick the build, submit.

## Notes

- Progress lives in the web view's local storage inside the app container. It
  survives updates but is removed if the app is deleted.
- Haptic feedback (correct, incorrect, lesson complete, tab changes) is native
  on iOS and Android and does nothing in browsers.
- If you change the bundle ID, update `capacitor.config.ts` _and_ the Xcode
  target, and create a new App Store Connect record.
