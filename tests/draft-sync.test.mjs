import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {draftReview,draftOrigin,restoreOrigin,withoutRetiredImages} from '../editor/draft-sync.mjs';
import {validate} from '../lib/schema.mjs';

const original=JSON.parse(fs.readFileSync('tests/fixtures/editor-content.json')).portfolio;
const media=original.media.find(m=>m.id==='photo-42');
const live=withoutRetiredImages(original,[media.src]);

test('retired images are removed only from a copy and user uploads or PDFs cannot be pruned',()=>{
 assert(live);
 assert.equal(JSON.stringify(live).includes('photo-42'),false);
 assert(JSON.stringify(original).includes('photo-42'));
 assert.deepEqual(validate(live),[]);
 for(const file of ['assets/images/upload-123456.png','assets/documents/resume.pdf'])
  assert.equal(withoutRetiredImages(original,[file]),null);
});
test('stale references are detected even for a legacy draft with no saved base',()=>{
 const review=draftReview(original,live,live,new Map());
 assert.deepEqual(review.missing,[media.src]);
 assert.equal(review.merged,null);
 assert.equal(draftReview(live,live,live,new Map()),null);
});
test('edits can be applied to a newer version without bringing a removed image or old wording back',()=>{
 const edited=structuredClone(original);
 edited.sections[1].entries[0].intro='An independent project edit.';
 const current=structuredClone(live);
 current.site.footer='Updated on another computer';
 const stored={portfolio:edited,...draftOrigin(edited,original)};
 const base=restoreOrigin(stored,current,current);
 assert.deepEqual(base,original);
 const {merged}=draftReview(edited,base,current,new Map());
 assert.equal(merged.sections[1].entries[0].intro,edited.sections[1].entries[0].intro);
 assert.equal(merged.site.footer,current.site.footer);
 assert.equal(JSON.stringify(merged).includes('photo-42'),false);
 assert.deepEqual(validate(merged),[]);
 assert.equal(draftOrigin(current,current).basedOn,'self');
 assert.deepEqual(restoreOrigin({portfolio:original,basedOn:'self'},current,current),original);
 assert.deepEqual(restoreOrigin({portfolio:original},original,current),original);
});
test('never guess which conflicting wording or deleted entry to keep',()=>{
 const local=structuredClone(original);
 local.sections[1].entries[0].intro='A local edit';
 for(const mutate of [d=>d.sections[1].entries[0].intro='Another edit',d=>d.sections[1].entries.shift()]){
  const current=structuredClone(live);
  mutate(current);
  assert.equal(draftReview(local,original,current,new Map()).merged,null);
 }
 assert.equal(restoreOrigin({portfolio:local},original,live),null);
 assert.equal(restoreOrigin({portfolio:local,basedOn:null},live,live),null);
 assert.equal(draftReview(local,null,live,new Map()).merged,null);
});
