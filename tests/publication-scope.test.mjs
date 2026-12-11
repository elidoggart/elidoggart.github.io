import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onlyCopy,textOnly} from '../scripts/publication-scope.mjs';

const before=JSON.parse(readFileSync('tests/fixtures/editor-content.json'));
const edited=structuredClone(before);
edited.portfolio.sections[1].entries[0].intro+=' Off-grid.';
const base='a'.repeat(40),file='content/portfolio.json',change='M\0'+file+'\0';
const pull={pull_request:{base:{sha:base}}};
function git(diff=change){
 return (command,...args)=>{
  if(command==='rev-parse'){assert.equal(args[0],'HEAD^1');return base+'\n';}
  if(command==='diff'){assert.deepEqual(args,['--name-status','--no-renames','-z',base,'HEAD','--']);return diff;}
  assert.equal(command,'show');
  return JSON.stringify(args[0]===base+':'+file?before:edited);
 };
}
test('a prose edit uses focused validation on the PR and deployment',()=>{
 assert(textOnly('pull_request',pull,git()));
 assert(textOnly('push',{before:base},git()));
});
test('manual runs, mismatched parents, additions, renames, code and mixed changes use full validation',()=>{
 assert(!textOnly('workflow_dispatch',{},git()));
 assert(!textOnly('push',{before:'b'.repeat(40)},git()));
 for(const diff of ['','A\0'+file+'\0','D\0'+file+'\0','M\0app.js\0',change+'M\0editor/editor.mjs\0',change+'A\0assets/file\0'])
  assert(!textOnly('pull_request',pull,git(diff)));
});
test('only existing copy fields are eligible, including in nested content',()=>{
 const check=(mutate,allowed=false)=>{
  const copy=structuredClone(edited);
  mutate(copy.portfolio);
  assert.equal(onlyCopy(before,copy),allowed,String(mutate));
 };
 check(d=>d.sections[0].entries[0].title+='!',true);
 check(d=>d.sections[0].entries.reverse());
 check(d=>d.sections[0].entries.pop());
 check(d=>d.sections[3].blocks[0].inlineLinks[0].url='tools/');
 check(d=>d.sections[3].blocks[0].style='italic');
 check(d=>d.resources[0].url='https://example.org');
 check(d=>d.media[0].src='assets/images/changed.webp');
 check(d=>d.site.resume='assets/documents/new.pdf');
 check(d=>d.sections[0].entries[0].id='different');
 check(d=>d.site.profession=null);
 check(d=>d.site.unknown='new');
});
