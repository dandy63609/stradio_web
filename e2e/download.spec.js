import { test, expect } from '@playwright/test';

const LATEST = 'https://api.github.com/repos/dandy63609/stradio_app/releases/latest';
const FILES = 'https://github.com/dandy63609/stradio_app/releases/download/';

const release = (version, endings) => ({
  tag_name: version,
  assets: endings.map((ending) => ({ browser_download_url: `${FILES}${version}/stradio-${version}-${ending}` })),
});

async function openDownload(page, answer) {
  await page.route(LATEST, (route) => (answer ? route.fulfill({ json: answer }) : route.abort()));
  await page.goto('/?scroll=1');
  await page.getByRole('button', { name: /Download App|Get the App/ }).locator('visible=true').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return { dialog, button: dialog.getByRole('link', { name: 'Download STRADIO APK (Free)' }) };
}

test.describe('The download window offers the newest release', () => {
  test('Android and iPhone files of a new release', async ({ page }) => {
    const { dialog, button } = await openDownload(
      page,
      release('v9.9.9', ['arm64-v8a.apk', 'armeabi-v7a.apk', 'ios-unsigned.ipa']),
    );
    await expect(dialog).toContainText('v9.9.9');
    await expect(button).toHaveAttribute('href', `${FILES}v9.9.9/stradio-v9.9.9-arm64-v8a.apk`);
    await expect(dialog.getByRole('link', { name: 'Use this file' })).toHaveAttribute('href', /v9\.9\.9-armeabi-v7a\.apk$/);
    await expect(dialog.getByRole('link', { name: 'get the file' })).toHaveAttribute('href', /v9\.9\.9-ios-unsigned\.ipa$/);
  });

  test('No iPhone line without an iPhone file', async ({ page }) => {
    const { dialog } = await openDownload(page, release('v9.9.9', ['arm64-v8a.apk', 'armeabi-v7a.apk']));
    await expect(dialog).toContainText('v9.9.9');
    await expect(dialog).not.toContainText('iPhone');
  });

  for (const [name, answer] of [
    ['GitHub does not answer', null],
    ['the new release has no files yet', release('v9.9.9', [])],
  ]) {
    test(`The known release when ${name}`, async ({ page }) => {
      const { button } = await openDownload(page, answer);
      await expect(button).toHaveAttribute('href', /\/v\d+\.\d+\.\d+\/stradio-v[\d.]+-arm64-v8a\.apk$/);
      await expect(button).not.toHaveAttribute('href', /v9\.9\.9/);
    });
  }
});
