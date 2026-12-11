import {test,expect} from '@playwright/test';

for(const [album,count,width] of [['digital',20,1440],['film',22,390]]){
 test('photography viewer supports keyboard, deep links and focus return for '+album,async({page})=>{
  await page.setViewportSize({width,height:820});
  const route='/#passions/'+album;
  await page.goto(route);
  const links=page.locator('#details-'+album+' .photo-gallery a');
  await links.first().click();
  const viewer=page.locator('dialog[open]');
  await expect(viewer.locator('.viewer-rail button')).toHaveCount(count);
  async function check(i){
   const src=await links.nth(i).evaluate(a=>a.href);
   await expect(viewer.locator('.viewer-image')).toHaveAttribute('src',src);
   await viewer.locator('.viewer-image').evaluate(img=>img.decode());
  }
  await check(0);
  await page.keyboard.press('ArrowLeft');
  await check(count-1);
  await viewer.locator('.viewer-next').click();
  await check(0);
  await viewer.locator('.viewer-rail button').nth(2).click();
  await check(2);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(route);
  await expect(viewer).toHaveCount(0);
  await page.goForward();
  await check(2);
  await page.reload();
  await check(2);
  await viewer.locator('.viewer-close').click();
  await expect(page).toHaveURL(route);
 });
}

for(const width of [1440,390]){
 test('resume viewer loads on demand, zooms and preserves the original PDF at '+width,async({page})=>{
  await page.setViewportSize({width,height:844});
  const requests=[];
  page.on('request',r=>requests.push(r.url()));
  await page.goto('/#projects');
  await expect(page.locator('#view-projects')).toBeVisible();
  expect(requests.filter(url=>/resume-viewer|pdfjs|\.pdf/.test(url))).toEqual([]);
  const link=page.locator('#resume-view');
  const original=await link.evaluate(a=>a.href);
  await link.click();
  await expect(page).toHaveURL('/#projects/resume');
  const reader=page.locator('.resume-reader');
  await expect(reader.locator('canvas')).toHaveCount(1);
  await expect(reader.locator('.reader-text span').first()).toBeVisible();
  await expect(reader.locator('.reader-original')).toHaveJSProperty('href',original);
  await expect(reader.locator('.reader-download')).toHaveJSProperty('href',original);
  await expect(reader.locator('.reader-download')).toHaveAttribute('download',await page.locator('#resume-download').getAttribute('download'));
  const scale=reader.locator('.reader-scale');
  const zoom=async()=>parseInt(await scale.textContent(),10);
  const initial=await zoom();
  await reader.locator('.viewer-plus').click();
  await expect.poll(zoom).toBeGreaterThan(initial);
  await scale.click();
  await expect.poll(zoom).toBe(initial);
  await page.keyboard.press('Escape');
  await expect(reader).toBeHidden();
  await expect(page).toHaveURL('/#projects');
  await expect(link).toBeFocused();
 });
}
