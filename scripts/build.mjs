import {shipArcadeFile} from './arcade-files.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {copyResumeViewer} from './resume-viewer.mjs';
import {imageVariants} from './image-variants.mjs';
import {render} from '../lib/render.mjs';
import {createContact} from '../lib/contact.mjs';
import {assertValid,schema} from '../lib/schema.mjs';
import {validateAssets} from './assets.mjs';
import {documentPaths} from '../lib/pdf.mjs';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const browserTest=process.argv.includes('--browser-test');
// UI examples must never replace the actual portfolio deployment artifact.
const input=browserTest?path.join(root,'tests/fixtures/editor-content.json'):process.env.PORTFOLIO_CONTENT||path.join(root,'content/portfolio.json');
const raw=await fs.readFile(input);if(raw.length>2_000_000)throw Error('Content file exceeds 2 MB.');
const wrapper=JSON.parse(raw);if(Object.keys(wrapper).join()!=='portfolio')throw Error('Content file must contain only portfolio.');
const data=assertValid(wrapper.portfolio);await validateAssets(data,root);
if(process.argv.includes('--validate')){console.log(`Validated ${data.sections.flatMap(s=>s.entries).length} entries, ${data.media.length} media, ${data.resources.length} resources.`);process.exit(0);}
const output=path.join(root,browserTest?'.local/browser-dist':'dist');await fs.rm(output,{recursive:true,force:true});await fs.mkdir(output,{recursive:true});
// Retain historical resumes for repository history and test fixtures, but do not
// publish obsolete claims at unused PDF URLs. An explicitly referenced PDF wins.
const retiredResumes=new Set(['assets/documents/Eli-Doggart-Resume.pdf','assets/documents/resume-68597ad7e549c03f98bd.pdf','assets/documents/resume-0232d025924d450c9098.pdf']);
const currentDocuments=new Set(documentPaths(data));
const publishAsset=source=>{const relative=path.relative(root,source).split(path.sep).join('/');return browserTest||!retiredResumes.has(relative)||currentDocuments.has(relative);};
for(const f of ['assets','style.css','app.js','stats-client.mjs','contact-upload.mjs','contact-privacy.html','l','CNAME','.nojekyll','README.txt','accelerate.html','mott.html','nimbus.html','favicon-flow.svg','favicon-32.png','favicon.ico','apple-touch-icon.png','editor','lib','content'])await fs.cp(path.join(root,f),path.join(output,f),{recursive:true,filter:publishAsset});
await fs.cp(path.join(root,'arcade'),path.join(output,'arcade'),{recursive:true,filter:shipArcadeFile});
// Keep regression coverage for the shared form and canvas modules and the
// archived game. These test hosts never go into the Pages artifact.
if(browserTest){
 for(const type of ['form','forms','visual']){
  const file=type+'-host.html';
  await fs.copyFile(path.join(root,'tests/fixtures',file),path.join(output,'editor',file));
 }
 for(const file of await fs.readdir(path.join(root,'arcade'))){
  if(/^still[.-]/.test(file))await fs.copyFile(path.join(root,'arcade',file),path.join(output,'arcade',file));
 }
}
await fs.cp(path.join(root,'tools'),path.join(output,'tools'),{recursive:true,filter:source=>!['tests','components','lib','main.jsx','README.md'].includes(path.basename(source))});
await fs.copyFile(path.join(root,'tools/weekend/lib/open.json'),path.join(output,'tools/weekend/open.json'));
await fs.writeFile(path.join(output,'content/portfolio.json'),raw);

await copyResumeViewer(root,output);
const variants = await imageVariants(data, output);
const homepage=render(data,{variants,stats:true,uploadEndpoint:process.env.CONTACT_UPLOAD_ENDPOINT||''});
await fs.writeFile(path.join(output,'index.html'),homepage);
// Regenerate the contact whenever the published email or phone changes.
const portrait=await fs.readFile(path.join(root,'assets/images/contact-portrait.jpg'));
const [firstName,...lastName]=data.site.name.trim().split(/\s+/);
const contact=createContact({firstName,lastName:lastName.join(' '),email:data.site.email,phone:data.site.phoneLink.replace(/^tel:/,''),website:'https://'+(await fs.readFile(path.join(root,'CNAME'),'utf8')).trim()+'/',photo:portrait});
await fs.mkdir(path.join(output,'assets/documents'),{recursive:true});
await fs.writeFile(path.join(output,'assets/documents/eli-doggart.vcf'),contact);

await fs.writeFile(path.join(output,'content/schema.json'),JSON.stringify(schema,null,2)+'\n');
// Build the narrow, pinned Decap backend from source; no prebuilt CMS bundle/CDN.
const {build}=await import('esbuild');
await build({entryPoints:[path.join(root,'tools/credit-cards/main.jsx')],outfile:path.join(output,'tools/credit-cards/bundle.js'),bundle:true,format:'esm',platform:'browser',minify:true,legalComments:'eof',define:{'process.env.NODE_ENV':'\"production\"'}});
const concertEndpoint=process.env.WEEKEND_CONCERT_ENDPOINT||'';
if(concertEndpoint){
 const url=new URL(concertEndpoint);
 if(url.protocol!=='https:'||url.pathname!=='/events'||url.search||url.hash||url.username||url.password)throw Error('Use a public HTTPS concert endpoint ending in /events.');
}
await build({define:{__CONCERT_ENDPOINT__:JSON.stringify(concertEndpoint)},entryPoints:[path.join(root,'tools/weekend/main.jsx')],outfile:path.join(output,'tools/weekend/bundle.js'),bundle:true,format:'esm',platform:'browser',minify:true,legalComments:'eof',loader:{'.png':'dataurl'}});
await fs.copyFile(path.join(root,'node_modules/leaflet/LICENSE'),path.join(output,'tools/weekend/leaflet-license.txt'));
const bundled=await build({entryPoints:[path.join(root,'build/decap-api.mjs')],outfile:path.join(output,'editor/vendor/decap-api.mjs'),bundle:true,format:'esm',platform:'browser',minify:true,metafile:true,legalComments:'eof',define:{'process.env.NODE_ENV':'"production"'}});
await build({entryPoints:[path.join(root,'lib/pdf.mjs')],outfile:path.join(output,'lib/pdf.mjs'),bundle:true,format:'esm',platform:'browser',minify:true,legalComments:'eof'});
await fs.mkdir(path.join(root,'.local'),{recursive:true});
await fs.writeFile(path.join(root,'.local/backend-metafile.json'),JSON.stringify(bundled.metafile,null,2));
for(const banned of ['@platejs/','/trim/','/sprintf-js/','/uuid/','decap-cms-core/','decap-cms-lib-auth/','decap-cms-widget-'])if(Object.keys(bundled.metafile.inputs).some(p=>p.includes(banned)))throw Error('Unexpected editor dependency in backend bundle: '+banned);
await fs.writeFile(path.join(output,'build.json'),JSON.stringify({contentVersion:data.version,revision:process.env.GITHUB_SHA||'local-preview'})+'\n');
console.log('Built '+(browserTest?'.local/browser-dist/':'dist/')+' deterministically. No publication or Git writes.');
