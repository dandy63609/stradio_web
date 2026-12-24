// The app release this site offers. After a new release on GitHub, change VERSION only.
export const VERSION = "v0.1.10";

const apk = (phone) =>
  `https://github.com/dandy63609/stradio_app/releases/download/${VERSION}/stradio-${VERSION}-${phone}.apk`;
export const APK = apk("arm64-v8a"); // modern 64-bit phones
export const APK_OLD_PHONES = apk("armeabi-v7a");
