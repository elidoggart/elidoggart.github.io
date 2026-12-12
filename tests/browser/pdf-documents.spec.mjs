import {test,expect} from '@playwright/test';
import {PDFDocument} from 'pdf-lib';
import fs from 'node:fs';
import {render} from '../../lib/render.mjs';

const fixture=JSON.parse(fs.readFileSync('tests/fixtures/editor-content.json')).portfolio;
const route='/#skills/certifications';
async function twoPages(){
 const pdf=await PDFDocument.create();
 for(const text of ['First page','Second page'])pdf.addPage([540,350]).drawText(text);
 return Buffer.from(await pdf.save());
}
async function certificates(page){
 const data=structuredClone(fixture);
 const section=data.sections[2].entries.find(e=>e.id==='certifications').roles[0].blocks[0];
 section.title='Example training with a very long certificate name';
 const link={id:'training',label:'View certificate (PDF)',url:'assets/documents/test-training.pdf',download:'Original.pdf',newTab:true,note:''};
 data.resources.push(link,{...link,id:'offsite',url:'https://example.com/certificate.pdf',download:''});
 section.blocks.push({type:'resource',resource:'training'},{type:'resource',resource:'offsite'},
  {type:'text',style:'body',text:'Read details',inlineLinks:[{field:'text',start:0,end:12,url:'/'+data.site.resume+'?version=1',newTab:false}]});
 const body=await twoPages();
 await page.route('**/assets/documents/test-training.pdf',r=>r.fulfill({body,contentType:'application/pdf'}));
 await page.route(url=>url.pathname==='/',r=>r.fulfill({body:render(data),contentType:'text/html'}));
 await page.goto(route);
}
test('PDF links share the reader and restore the right document, history, buttons and focus',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await certificates(page);
 const link=page.locator('a[data-pdf-id="training"]'),reader=page.locator('.resume-reader');
 await expect(link).toHaveAttribute('aria-haspopup','dialog');
 await expect(link).not.toHaveAccessibleName(/opens in a new tab/);
 await expect(page.locator('a[href^="https://example.com/certificate"]')).not.toHaveAttribute('aria-haspopup');
 await expect(page.locator('#resume-download')).not.toHaveAttribute('aria-haspopup');
 await expect(page.locator('a[download$=".csv"]').first()).not.toHaveAttribute('aria-haspopup');
 await link.click();
 await expect(page).toHaveURL(route+'/pdf/training');
 await expect(reader.locator('#reader-title')).toContainText('Example training');
 await expect(reader.locator('.reader-text')).toContainText('First page');
 await expect(reader.locator('.reader-download')).toHaveAttribute('download','Original.pdf');
 await expect(reader.locator('.reader-original')).toHaveJSProperty('href',await link.evaluate(a=>a.href));
 for(const width of [320,390,768,1024,1440]){
  await page.setViewportSize({width,height:844});
  expect(await reader.locator('.viewer-bar').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 }
 await reader.getByRole('button',{name:'Next page'}).click();
 await expect(reader.locator('.reader-text')).toContainText('Second page');
 await expect(reader.getByRole('button',{name:'Next page'})).toBeDisabled();
 await page.goBack();
 await expect(link).toBeFocused();
 await page.goForward();
 await expect(reader.locator('.reader-text')).toContainText('First page');
 await page.reload();
 await expect(reader.locator('.reader-text')).toContainText('First page');
 await reader.locator('.viewer-close').click();
 await expect(page).toHaveURL(route);
 await expect(link).toBeFocused();
 await page.getByRole('link',{name:'Read details'}).click();
 await expect(reader.locator('#reader-title')).toHaveText('Read details');
 await expect(reader.locator('canvas')).toHaveCount(1);
 await expect(reader.locator('.viewer-next')).toBeHidden();
 await page.keyboard.press('Escape');
 await expect(page).toHaveURL(route);
 await page.locator('#resume-view').click();
 await expect(reader.locator('#reader-title')).toHaveText('Resume');
 await expect(reader.locator('canvas')).toHaveCount(1);
 await expect(reader.locator('.reader-download')).toHaveAttribute('download',fixture.site.resumeFilename);
});
test('an editor PDF can be named, placed, undone, saved, reloaded and viewed without publishing',async({page})=>{
 await page.goto('/editor/');
 const frame=page.frameLocator('#preview');
 const jump=title=>page.locator('.jump[title="'+title+'"]').click();
 await jump('Skills');
 await jump('Certifications');
 const before=fixture.resources.length;
 const file={name:'Training-Certificate.pdf',mimeType:'application/pdf',buffer:await twoPages()};
 async function add(){
  await page.locator('#insert').click();
  const chooser=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Add PDF',exact:true}).click();
  await (await chooser).setFiles(file);
  const text=page.getByRole('textbox',{name:'Link text',exact:true});
  await expect(text).toHaveValue('Training Certificate');
  await text.fill('');
  await expect(page.getByRole('button',{name:'Use this PDF in draft'})).toBeDisabled();
  await text.fill('Read my certificate');
 }
 await add();
 await page.getByRole('dialog').getByRole('button',{name:'Cancel'}).click();
 const placed=frame.locator('#details-certifications a[data-pdf-id]');
 await expect(placed).toHaveCount(0);
 await add();
 await page.getByRole('button',{name:'Use this PDF in draft'}).click();
 await expect(placed).toBeVisible();
 await page.locator('#undo').click();
 await expect(placed).toHaveCount(0);
 await page.locator('#redo').click();
 await expect(placed).toHaveCount(1);
 await page.locator('#save').click();
 await expect(page.locator('#draft-state')).toHaveText('Saved locally');
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('eli-portfolio-draft-v1')).portfolio);
 expect(saved.resources).toHaveLength(before+1);
 expect(saved.site.resume).toBe(fixture.site.resume);
 expect(saved.resources.at(-1)).toMatchObject({download:file.name,label:'Read my certificate'});
 await page.reload();
 await jump('Skills');
 await jump('Certifications');
 await page.locator('#canvas-preview').click();
 await expect(frame.locator('[data-edit-path]')).toHaveCount(0);
 const toggle=frame.locator('[data-expand=certifications]');
 if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
 await expect(placed).toHaveAttribute('href',/^blob:/);
 await placed.click();
 const reader=frame.locator('.resume-reader');
 await expect(reader.locator('#reader-title')).toHaveText('Read my certificate');
 await expect(reader.locator('.reader-text')).toContainText('First page');
 await expect(reader.locator('.reader-download')).toHaveAttribute('download',file.name);
 await reader.getByRole('button',{name:'Next page'}).click();
 await expect(reader.locator('.reader-text')).toContainText('Second page');
 await reader.locator('.viewer-close').click();
 await expect(placed).toBeFocused();
 await placed.click();
 await expect(reader.locator('.reader-text')).toContainText('First page');
});
