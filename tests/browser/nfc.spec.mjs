import {test, expect} from '@playwright/test';
import fs from 'node:fs/promises';

test('the NFC link offers the existing vCard over Work on a small phone', async ({page}) => {
  await page.setViewportSize({width:320, height:568});
  await page.goto('/?nfc=1&source=resume');
  const contact = page.locator('#view-contact .contact-card-download');
  const dialog = page.getByRole('dialog', {name:await contact.locator('strong').textContent()});
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL('/?source=resume');
  await expect(page.locator('#view-work')).toBeVisible();
  await expect(dialog.locator('img')).toHaveAttribute('src', await contact.locator('img').getAttribute('src'));
  for (const scheme of ['tel:', 'mailto:']) {
    const link = 'a[href^="' + scheme + '"]';
    await expect(dialog.locator(link)).toHaveAttribute('href', await contact.locator(link).getAttribute('href'));
  }
  expect(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth && d.scrollHeight <= d.clientHeight)).toBe(true);

  const save = dialog.getByRole('link', {name:'Save contact'});
  const file = await contact.locator('.contact-card-action').getAttribute('href');
  await expect(save).toHaveAttribute('href', file);
  expect(await save.getAttribute('download')).toBeNull();
  const download = page.waitForEvent('download');
  await save.click();
  expect(await fs.readFile(await (await download).path())).toEqual(await fs.readFile('.local/browser-dist/' + file));
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.locator('nav [data-section=contact]').click();
  await expect(contact.locator('.contact-card-action')).toHaveAttribute('download', 'Eli-Doggart.vcf');
  await expect(contact.locator('a[data-photo]')).toBeVisible();
});

test('visitors can skip saving and section links still open directly', async ({page}) => {
  for (const dismiss of [
    () => page.getByRole('button', {name:'View portfolio'}).click(),
    () => page.keyboard.press('Escape'),
    () => page.mouse.click(5, 5)
  ]) {
    await page.goto('/?nfc=1');
    await expect(page.getByRole('dialog')).toBeVisible();
    await dismiss();
    await expect(page.locator('#heading-work')).toBeFocused();
    await expect(page).toHaveURL('/');
  }
  for (const url of ['/', '/?nfc=0', '/?nfc=1#projects', '/#contact']) {
    await page.goto(url);
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.locator('#view-' + (url.split('#')[1] || 'work'))).toBeVisible();
  }
});
