import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import {render} from '../../lib/render.mjs';

test('a repeated cover opens its photo within the right album without expanding the page',async({page})=>{
 await page.goto('/');
 const cover=page.locator('#entry-ecpm .entry-photo a');
 const viewer=page.locator('dialog[open]');
 await cover.focus();
 await page.keyboard.press('Enter');
 await expect(viewer.locator('.viewer-image')).toHaveAttribute('src',await cover.evaluate(a=>a.href));
 await expect(viewer.locator('.viewer-position')).toHaveText('03 / 11');
 await expect(viewer.locator('.viewer-rail button')).toHaveCount(11);
 await page.keyboard.press('ArrowRight');
 const next=await viewer.locator('.viewer-image').getAttribute('src');
 await expect(viewer.locator('.viewer-position')).toHaveText('04 / 11');
 await expect(page).toHaveURL(/#work\/view\//);
 await page.reload();
 await expect(viewer.locator('.viewer-image')).toHaveAttribute('src',next);
 await expect(viewer.locator('.viewer-actions a')).toHaveJSProperty('href',next);
 await page.keyboard.press('Escape');
 await expect(cover).toBeFocused();
 await expect(page.locator('#details-ecpm')).toBeHidden();
 await expect(page).toHaveURL('/');
 await page.locator('[data-expand=ecpm]').click();
 const item=page.locator('#details-ecpm figure a').first();
 await item.click();
 await expect(viewer.locator('.viewer-image')).toHaveAttribute('src',await item.evaluate(a=>a.href));
 await page.goBack();
 await expect(item).toBeFocused();
 await expect(page).toHaveURL('/#work/ecpm');
});

test('future images and old unlinked photos share the viewer, while single photos hide gallery controls',async({page})=>{
 const data=JSON.parse(fs.readFileSync('tests/fixtures/editor-content.json')).portfolio;
 const image={...data.sections[0].entries[0].image[0],linked:false,linkLabel:'',alt:'A new skill photo'};
 const role=data.sections[2].entries.at(-1).roles[0];
 role.blocks.push({type:'figure',layout:'plain',image});
 await page.route(url=>url.pathname==='/',r=>r.fulfill({contentType:'text/html',body:render(data)}));
 await page.setViewportSize({width:320,height:780});
 await page.goto('/#skills/certifications');
 const viewer=page.locator('dialog[open]');
 for (const section of ['#details-certifications','.contact-card-preview']){
  if(section.startsWith('.'))await page.goto('/#contact');
  const photo=page.locator(section+' img').first();
  await photo.click();
  await expect(viewer.locator('.viewer-image')).toHaveAttribute('src',await photo.evaluate(i=>i.src));
  await expect(viewer.locator('.viewer-rail')).toBeHidden();
  await expect(viewer.locator('.viewer-next')).toBeHidden();
  await expect(viewer.locator('.viewer-image')).toBeVisible();
  await viewer.locator('.viewer-close').click();
  await expect(page.locator(section+' a[data-photo]').first()).toBeFocused();
 }
 await page.goto('/#passions/digital');
 const first=page.locator('#details-digital .photo-gallery img').first();
 const url=await first.evaluate(i=>i.src);
 await page.goto('/#passions/digital/view/'+url.split('/').at(-1).replace(/\.[^.]+$/,''));
 await expect(viewer.locator('.viewer-image')).toHaveAttribute('src',url);
});

test('a browser history limit does not break viewing or closing photos',async({page})=>{
 await page.goto('/#work/mott');
 await page.evaluate(()=>{history.pushState=()=>{throw new DOMException('History limit','SecurityError')};});
 const link=page.locator('#details-mott figure a').first();
 await link.click();
 const viewer=page.locator('dialog[open]');
 await viewer.locator('.viewer-next').click();
 await expect(viewer.locator('.viewer-position')).toHaveText('02 / 40');
 await viewer.locator('.viewer-close').click();
 await expect(link).toBeFocused();
 await expect(page).toHaveURL('/#work/mott');
});

test('a new editor upload opens in the viewer after saving without a link setting',async({page})=>{
 await page.goto('/editor/');
 const frame=page.frameLocator('#preview');
 await page.locator('.jump[title="Projects"]').click();
 await frame.locator('#entry-mqp .entry-intro').click();
 await page.locator('#insert').click();
 await page.locator('#add-image').click();
 await page.getByLabel('Choose image file',{exact:true}).setInputFiles('assets/media/mott-permeability-chart.jpg');
 const alt='Uploaded project cover';
 await page.getByLabel('Image description (alt text)',{exact:true}).fill(alt);
 await page.getByRole('button',{name:'Use image',exact:true}).click();
 await expect(frame.getByAltText(alt,{exact:true})).toBeVisible();
 await page.locator('#save').click();
 await expect(page.locator('#draft-state')).toHaveText('Saved locally');
 await page.reload();
 await page.locator('.jump[title="Projects"]').click();
 await page.locator('#canvas-preview').click();
 await expect(frame.locator('[data-edit-path]')).toHaveCount(0);
 const cover=frame.locator('#entry-mqp .entry-photo img');
 await expect(cover).toHaveAttribute('src',/^blob:/);
 await cover.click();
 const shown=frame.locator('dialog[open] .viewer-image');
 await expect(shown).toHaveAttribute('alt',alt);
 await shown.evaluate(img=>img.decode());
 await frame.locator('.viewer-close').click();
 await expect(frame.locator('#entry-mqp .entry-photo a')).toBeFocused();
});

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
