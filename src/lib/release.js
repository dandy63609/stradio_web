// The app files this site offers: always those of the newest release on GitHub.
import { useEffect, useState } from "react";

const REPO = "dandy63609/stradio_app";
const FILES = `https://github.com/${REPO}/releases/download/`;

// Offered until the newest one is known, and when nobody answers.
const VERSION = "v0.1.14";
const KNOWN = {
  version: VERSION,
  apk: `${FILES}${VERSION}/stradio-${VERSION}-arm64-v8a.apk`, // modern 64-bit phones
  apkOldPhones: `${FILES}${VERSION}/stradio-${VERSION}-armeabi-v7a.apk`,
  iphone: `${FILES}${VERSION}/stradio-${VERSION}-ios-unsigned.ipa`,
};

const askJson = async (url) => {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
  return answer.json();
};

// This site's own answer, shared by all visitors (worker/index.js).
const fromSite = () => askJson("/api/release");

// GitHub directly. It stops answering after 60 questions an hour from one internet address.
async function fromGitHub() {
  const { tag_name: version, assets } = await askJson(`https://api.github.com/repos/${REPO}/releases/latest`);
  const file = (ending) =>
    assets.map((asset) => asset.browser_download_url).find((url) => url.startsWith(FILES) && url.endsWith(ending)) ?? null;
  return {
    version,
    apk: file("-arm64-v8a.apk"),
    apkOldPhones: file("-armeabi-v7a.apk"),
    iphone: file("-ios-unsigned.ipa"),
  };
}

async function newestRelease() {
  const release = await fromSite().catch(fromGitHub);
  if (!release.apk || !release.apkOldPhones) return KNOWN;
  // The iPhone file comes some minutes after the APKs. Until then the known one is offered.
  return { ...release, iphone: release.iphone ?? KNOWN.iphone };
}

export function useRelease() {
  const [release, setRelease] = useState(KNOWN);
  useEffect(() => {
    let isCurrent = true;
    newestRelease()
      .then((newest) => isCurrent && setRelease(newest))
      .catch(() => {}); // Offline: keep the known release
    return () => {
      isCurrent = false;
    };
  }, []);
  return release;
}
