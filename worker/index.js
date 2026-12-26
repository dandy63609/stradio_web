// The only server code of this site: /api/release tells which app version is the newest.
//
// Visitors do not ask GitHub themselves, because GitHub answers only 60 questions an hour per
// internet address, and on mobile data or campus Wi-Fi many people share one address.
// Here one answer is shared by everybody for a few minutes (see `cache` in cloudflare.config.ts).
const REPO = "https://github.com/dandy63609/stradio_app";

// GitHub sends "latest" on to the page of the newest release, and an existing file on to its storage.
const forwardedTo = async (path) => {
  const answer = await fetch(`${REPO}/releases/${path}`, { method: "HEAD", redirect: "manual" });
  return answer.status === 302 ? answer.headers.get("location") : null;
};

async function newestRelease() {
  const page = await forwardedTo("latest");
  const version = page?.match(/\/releases\/tag\/(v\d+\.\d+\.\d+)$/)?.[1];
  if (!version) return null;
  const file = async (ending) => {
    const path = `download/${version}/stradio-${version}-${ending}`;
    return (await forwardedTo(path)) ? `${REPO}/releases/${path}` : null;
  };
  const [apk, apkOldPhones, iphone] = await Promise.all([
    file("arm64-v8a.apk"),
    file("armeabi-v7a.apk"),
    file("ios-unsigned.ipa"), // comes some minutes after the APKs, null until then
  ]);
  return apk && apkOldPhones ? { version, apk, apkOldPhones, iphone } : null;
}

export default {
  async fetch(request) {
    if (new URL(request.url).pathname !== "/api/release") {
      return new Response("Not found", { status: 404 });
    }
    const release = await newestRelease().catch(() => null);
    if (!release) {
      return Response.json({ error: "GitHub did not answer" }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }
    return Response.json(release, {
      headers: {
        // Browsers always ask again. Cloudflare keeps the answer: 5 minutes, or 1 while the
        // iPhone file is missing. If GitHub fails, the last answer is good for another day.
        "Cache-Control": `public, max-age=0, s-maxage=${release.iphone ? 300 : 60}, stale-if-error=86400`,
      },
    });
  },
};
