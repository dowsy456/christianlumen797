# Android 2026.12.07

The release keeps package ID `app.chat.mobile` and uses version code `20261207`. The Android Sharesheet accepts text and images from other apps. Chat App shows joined rooms in sidebar order after sign-in and stages the selected import in the room draft. Users press Send themselves. The Android release certificate fingerprint is `b8e800152855525118f25dab29042cdd3f0216378cef12716a980f7af4139be4`.

Installed web apps can register the same destination through the hosted app's Web App Manifest and service worker. Publish the web app and its assets together at one HTTPS origin, then install it using a browser that supports the Web Share Target API. The system Share sheet presents Chat App once the browser registers it. Browsers that launch an opaque embedded copy cannot install a scoped share target from that copy.

## Enable Alerts When Closed

1. In Firebase project `chatappv6-e9da9`, register an Android app with package name `app.chat.mobile`. Copy the **App ID** from Project Settings → General → Your Apps (its format is `1:355141406495:android:…`). Enable the Firebase Cloud Messaging API. The APK reads the public ID when it registers.
2. Enable Cloud Firestore and create a **named** Native mode database called `chat-alerts` in a region available to the project. Its deployment rules deny client reads and writes. Only the Cloud Functions service account needs access to this database. The backend stores device registrations and generates its Web Push VAPID key pair there.
3. In a **local deployment checkout**, set `ANDROID_ALERTS_APP_ID` in `backend/functions/.env.chatappv6-e9da9` to the public Android App ID. If the web API key is restricted to browser clients, set `ANDROID_ALERTS_API_KEY` there to the public Android app API key from the Firebase Android configuration. Apply Android package/certificate restrictions to that key in Google Cloud. Keep local deployment environment files outside the shared ZIP.
4. With the project owner's Firebase CLI session and the required Functions billing plan, run `npm ci` in `backend/functions`. From `backend`, run `firebase deploy --project chatappv6-e9da9 --only firestore:chat-alerts,functions`. The deployed functions `closedAlerts`, `closedRing`, `closedRingAnswered` and `closedMention` connect the device registration to eligible rings and direct mentions. Assign the Functions runtime identity Firebase Cloud Messaging send permission, Cloud Datastore access to the named database and the same RTDB access as the existing calendar functions.
5. Install the signed APK on the phone. Enable Push Notifications in Settings → Preferences → Behavior, grant Android notification permission, then enable **Alerts When Closed**. The switch appears once the phone has Google Play services and the deployed backend advertises the registered Android app. Supported HTTPS browsers use the same switch with Web Push. Each device registers separately.

For acceptance on real devices, close Chat App normally, ring the phone, answer on PC, and check that the phone dismisses the ring. Open a mention and verify its original message. Opt out and switch accounts before retesting. Android may suspend delivery after a force-stop.

## Build

Use PowerShell 7, JDK 17, an Android SDK with Platform 35 and Build Tools 35.0.0, and Gradle 8.10.2. `build.ps1` stages a temporary Gradle project, merges the official Firebase Messaging SDK and resources, runs the archive safety and screen capture tests, bundles the shared assets, aligns the APK, and checks the existing certificate before delivery. Set `ANDROID_HOME` to the SDK root when the platform and build tools are installed in separate nonstandard locations.

```powershell
./android/build.ps1 `
  -Gradle 'C:/tools/gradle-8.10.2/bin/gradle.bat' `
  -JavaHome 'C:/tools/jdk-17' `
  -BuildTools 'C:/tools/android-sdk/build-tools/35.0.0' `
  -AndroidJar 'C:/tools/android-sdk/platforms/android-35/android.jar' `
  -SigningKey 'C:/private/chat-app-release.p12' `
  -SigningPasswordFile 'C:/private/password.txt' `
  -Destination '../release/Chat App.apk'
```

Use `-CompileOnly` in place of the signing arguments and destination to check compilation locally.

## Previous release

# Android 2026.11.30

The installed app ID is `app.chat.mobile`, with version code `20261130`. The baseline DEX compiled from the recovered source matched the uploaded APK byte for byte (SHA-256 `5adf890c483dfc8c281d3d0a3673400f6530958b159b670a7b439f750566c7d3`). The original Android release certificate signs upgrades. Its SHA-256 fingerprint is `b8e800152855525118f25dab29042cdd3f0216378cef12716a980f7af4139be4`.

MediaProjection now delivers frames at a target cadence of 30 fps. Capture preserves aspect ratio within 1280 × 720 in landscape or 720 × 1280 in portrait. Frames are JPEG-encoded on the capture thread with reusable image and encoding buffers. The bridge limits outstanding frames to keep slow WebViews from accumulating stale images. A recipient’s measured frame rate depends on the source, encoder, network and display. Android may redact protected windows.

Android starts the existing foreground call service for active calls. Backgrounding the activity flushes cookies without calling `web.onPause()` or `pauseTimers()`. Android, System WebView, hardware, battery policies and competing apps can interrupt audio. Test calls, recording permission, rotation and background media on physical devices for each native release.

## Build the APK

The Android folder lives beside `index.html` in the shared source. From the shared source directory, run PowerShell 7 with JDK 17, Android Platform 35 and Build Tools 35.0.0.

```powershell
./android/build.ps1 `
  -JavaHome 'C:/tools/jdk-17' `
  -BuildTools 'C:/tools/android-sdk/build-tools/35.0.0' `
  -AndroidJar 'C:/tools/android-sdk/platforms/android-35/android.jar' `
  -SigningKey 'C:/private/chat-app-release.p12' `
  -SigningPasswordFile 'C:/private/password.txt' `
  -Destination '../release/Chat App.apk'
```

Use `-CompileOnly` in place of the signing arguments and destination for a local native compilation check. The builder stages the APK in a unique temporary directory, verifies the signing identity and ZIP alignment, then copies the verified release to the destination. Shared runtime assets, the Calendar recurrence module and the app icon are included. Add any future runtime directory to the asset list in this script.

Each native release needs a higher Android manifest version code. Publish shared web updates through the existing repository update system. The native Android package is distributed separately to users upgrading their installed Android host. Keep signing material outside the source and release assets.
