import { test, expect } from '@playwright/test';

const LATEST = 'https://api.github.com/repos/dandy63609/stradio_app/releases/latest';
const FILES = 'https://github.com/dandy63609/stradio_app/releases/download/';

const release = (version, endings) => ({
  tag_name: version,
  assets: endings.map((ending) => ({ browser_download_url: `${FILES}${version}/stradio-${version}-${ending}` })),
});

async function openDownload(page, answer, siteAnswer) {
  await page.route('**/api/release', (route) =>
    siteAnswer ? route.fulfill({ json: siteAnswer }) : route.fulfill({ status: 502, json: {} }),
  );
  await page.route(LATEST, (route) => (answer ? route.fulfill({ json: answer }) : route.abort()));
  const downloads = [];
  await page.route(`${FILES}**`, (route) => {
    downloads.push(route.request().url().split('-').pop());
    return route.fulfill({ body: 'app', headers: { 'content-disposition': 'attachment; filename=app' } });
  });
  await page.goto('/?scroll=1');
  await page.getByRole('button', { name: /Download App|Get the App/ }).locator('visible=true').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return { dialog, downloads, button: dialog.getByRole('link', { name: 'Download for Android' }) };
}

test.describe('The download window offers the newest release', () => {
  test('Also when GitHub does not answer the visitor', async ({ page }) => {
    const file = (ending) => `${FILES}v9.9.9/stradio-v9.9.9-${ending}`;
    const { dialog, button } = await openDownload(page, null, {
      version: 'v9.9.9',
      apk: file('arm64-v8a.apk'),
      apkOldPhones: file('armeabi-v7a.apk'),
      iphone: null,
    });
    await expect(dialog).toContainText('v9.9.9');
    await expect(button).toHaveAttribute('href', file('arm64-v8a.apk'));
    await expect(dialog.getByRole('link', { name: 'Download for iPhone' })).toHaveAttribute('href', /v0\.[\d.]+-ios-unsigned\.ipa$/);
  });

  test('Android and iPhone files of a new release', async ({ page }) => {
    const { dialog, button } = await openDownload(
      page,
      release('v9.9.9', ['arm64-v8a.apk', 'armeabi-v7a.apk', 'ios-unsigned.ipa']),
    );
    await expect(dialog).toContainText('v9.9.9');
    await expect(button).toHaveAttribute('href', `${FILES}v9.9.9/stradio-v9.9.9-arm64-v8a.apk`);
    // The phone project visits as an iPhone, which starts with the iPhone guide
    await button.click();
    await expect(dialog.getByRole('link', { name: 'Use this file' })).toHaveAttribute('href', /v9\.9\.9-armeabi-v7a\.apk$/);
    await expect(dialog.getByRole('link', { name: 'Download for iPhone' })).toHaveAttribute('href', /v9\.9\.9-ios-unsigned\.ipa$/);
  });

  test('The last iPhone file until the new one is ready', async ({ page }) => {
    const { dialog } = await openDownload(page, release('v9.9.9', ['arm64-v8a.apk', 'armeabi-v7a.apk']));
    await expect(dialog).toContainText('v9.9.9');
    await expect(dialog.getByRole('link', { name: 'Download for iPhone' })).toHaveAttribute('href', /v0\.[\d.]+-ios-unsigned\.ipa$/);
  });

  test('The guide follows the button', async ({ page }) => {
    const { dialog, button, downloads } = await openDownload(page, null);
    await dialog.getByRole('link', { name: 'Download for iPhone' }).click();
    await expect(dialog).toContainText('iPhone Install Guide');
    await button.click();
    await expect(dialog).toContainText('Android Sideloading Guide');
    await expect.poll(() => downloads).toEqual(['unsigned.ipa', 'v8a.apk']);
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
