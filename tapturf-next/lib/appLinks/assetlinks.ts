/**
 * Android App Links for the TapTurf Android app (the site owner, 18 Dec 2026: "Yes, start on it", links opening the
 * app). Served at /.well-known/assetlinks.json (app/.well-known/assetlinks.json/route.ts) as JSON. Android checks
 * this file once when the app is installed: if it names the app and the certificate the installed copy was signed
 * with, tapturf.in links to the app's pages (the same six kinds as lib/appLinks/aasa.ts, listed in the app's own
 * manifest) open the app; for everyone else they open the website as always. Pure (npm run test:account).
 *
 * Two certificates can sign the app, and both belong here:
 * - the upload key, which signs what EAS builds (Expo keeps it; its SHA-256 from Expo's credentials, 18 Dec 2026);
 * - the Play App Signing key, which signs every copy Google Play installs (Play Console, Test and release, App
 *   integrity, App signing key certificate, SHA-256). It exists once the first bundle is uploaded to Play.
 */

/** The app's package name in Play (app.json android.package); Play can never change it. */
export const ANDROID_PACKAGE = "in.tapturf.app";

/** SHA-256 certificate fingerprints, upper-case hex pairs with colons, as Play Console shows them. */
export const ANDROID_CERT_SHA256: string[] = [
  // Upload key (Expo, created 18 Dec 2026 with versionCode 2).
  "67:58:9F:55:3F:C9:8A:AB:12:67:0C:80:BD:56:7A:FF:1F:57:FD:D8:EF:DB:37:9B:97:C6:3C:4B:D7:77:0F:91",
];

export const FINGERPRINT_RE = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

export function assetLinks() {
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: ANDROID_CERT_SHA256 },
    },
  ];
}
