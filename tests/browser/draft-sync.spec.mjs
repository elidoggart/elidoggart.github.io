import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {withoutRetiredImages} from '../../editor/draft-sync.mjs';

const old=JSON.parse(readFileSync('tests/fixtures/editor-content.json')).portfolio;
const live=withoutRetiredImages(old,['assets/images/photo-42.webp']);
live.site.footer='Current website';
const saved=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('eli-portfolio-draft-v1')));
const review=page=>page.getByRole('button',{name:'Review draft'});
const edited=()=>{const d=structuredClone(old);d.site.name='Unpublished edit';return d;};

async function restore(page,stored){
 await page.route('**/content/portfolio.json',route=>route.fulfill({json:{portfolio:live}}));
 await page.addInitScript(stored=>{
  const key='eli-portfolio-draft-v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(stored));
 },stored);
 await page.goto('/editor/');
 await expect(page.locator('#save')).toBeEnabled();
}

test('an unchanged saved copy opens the latest site without resurrecting old files',async({page})=>{
 await restore(page,{portfolio:old,basedOn:'self'});
 await expect(page.frameLocator('#preview').locator('footer')).toContainText('Current website');
 await expect(review(page)).toHaveCount(0);
});

test('a legacy draft can remove retired references and keep unrelated edits, even after Undo',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await restore(page,{portfolio:edited()});
 await review(page).click();
 const dialog=page.getByRole('dialog');
 await expect(dialog).toContainText('photo-42.webp');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await dialog.getByText('Keep editing').click();
 await expect(review(page)).toBeVisible();
 expect((await saved(page)).portfolio).toEqual(edited());
 await review(page).click();
 await dialog.getByText('Remove old images').click();
 await expect(review(page)).toHaveCount(0);
 const cleaned=structuredClone(live);
 cleaned.site.name='Unpublished edit';cleaned.site.footer=old.site.footer;
 await expect.poll(async()=>(await saved(page)).portfolio).toEqual(cleaned);
 await page.locator('#undo').click();
 await expect(review(page)).toBeVisible();
 await expect.poll(async()=>(await saved(page)).portfolio).toEqual(edited());
 await review(page).click();
 await dialog.getByText('Use live version').click();
 await expect.poll(async()=>(await saved(page)).portfolio).toEqual(live);
 await page.reload();
 await expect(page.getByText(/Recovered edits are available/)).toBeVisible();
 await expect(page.frameLocator('#preview').locator('.name')).toHaveText(live.site.name);
});

test('Publish pauses for review and allows a safe combination before GitHub receives any changes',async({page})=>{
 await page.route('**/editor/remote.mjs',r=>r.fulfill({contentType:'text/javascript',body:
  'export const publishingReady=()=>true;export function createRemote(){throw Error("Unexpected remote request")}' }));
 await page.route('**/editor/auth-client.mjs',r=>r.fulfill({contentType:'text/javascript',body:
  'export function signIn(){window.signInCalled=true;throw Error("Unexpected login")}' }));
 await restore(page,{portfolio:edited(),basedOn:old});
 await page.locator('#publish').click();
 await page.getByRole('button',{name:'Combine edits'}).click();
 await expect(review(page)).toHaveCount(0);
 const result=structuredClone(live);result.site.name='Unpublished edit';
 await expect.poll(async()=>(await saved(page)).portfolio).toEqual(result);
 expect(await page.evaluate(()=>window.signInCalled)).toBeUndefined();
 await page.reload();
 await expect(page.frameLocator('#preview').locator('.name')).toHaveText('Unpublished edit');
 await expect(review(page)).toHaveCount(0);
});
