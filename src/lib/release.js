// The app files this site offers: always those of the newest release on GitHub.
import { useEffect, useState } from "react";

const REPO = "dandy63609/stradio_app";
const FILES = `https://github.com/${REPO}/releases/download/`;

// Offered until GitHub has answered, and when it does not answer.
const VERSION = "v0.1.11";
const KNOWN = {
  version: VERSION,
  apk: `${FILES}${VERSION}/stradio-${VERSION}-arm64-v8a.apk`, // modern 64-bit phones
  apkOldPhones: `${FILES}${VERSION}/stradio-${VERSION}-armeabi-v7a.apk`,
  iphone: `${FILES}${VERSION}/stradio-${VERSION}-ios-unsigned.ipa`,
};

async function newestRelease() {
  const answer = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`);
  if (!answer.ok) return KNOWN;
  const { tag_name: version, assets } = await answer.json();
  const file = (ending) =>
    assets.map((asset) => asset.browser_download_url).find((url) => url.startsWith(FILES) && url.endsWith(ending)) ?? null;
  const release = {
    version,
    apk: file("-arm64-v8a.apk"),
    apkOldPhones: file("-armeabi-v7a.apk"),
    // Comes some minutes after the APKs. Until then the known one is offered.
    iphone: file("-ios-unsigned.ipa") ?? KNOWN.iphone,
  };
  return release.apk && release.apkOldPhones ? release : KNOWN;
}

export function useRelease() {
  const [release, setRelease] = useState(KNOWN);
  useEffect(() => {
    let isCurrent = true;
    newestRelease()
      .then((newest) => isCurrent && setRelease(newest))
      .catch(() => {}); // Offline or blocked: keep the known release
    return () => {
      isCurrent = false;
    };
  }, []);
  return release;
}
