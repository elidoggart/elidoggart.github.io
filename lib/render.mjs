import {fieldText,linksFor,isLinkLine} from './text-links.mjs';
import {contactUpload} from './contact-upload.mjs';
import {assertValid} from './schema.mjs';
export const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const chevron='<svg class="toggle-chevron" aria-hidden="true" viewBox="0 0 20 20" width="18" height="18"><path d="m4 7 6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
export function linkedText(owner,field){
 const text=fieldText(owner,field);
 const links=linksFor(owner,field);
 let output='',cursor=0;
 for(const [i,link] of links.entries()){
  const attributes=link.newTab?' target="_blank" rel="noopener noreferrer"':'';
  output+=escape(text.slice(cursor,link.start))+'<a data-text-link="'+i+'" href="'+escape(link.url)+'"'+attributes+'>'+escape(text.slice(link.start,link.end))+'</a>';
  cursor=link.end;
 }
 return output+escape(text.slice(cursor));
}
export function render(data,{base='',mediaURL=src=>src,stats=false,editPaths=false,variants=null,uploadEndpoint=''}={}){
 assertValid(data);const E=escape,T=linkedText,s=data.site;const media=new Map(data.media.map(m=>[m.id,m]));const resources=new Map(data.resources.map(r=>[r.id,r]));
 const firstCover=data.sections.find(s=>s.id==='work')?.entries[0]?.image[0];
 function figure(i,cls='',cover=false){
  const m=media.get(i.media),src=E(mediaURL(m.src));
  const sizes=cover
    ? '(max-width:640px) 150px, (max-width:828px) 174px, (max-width:1143px) 21vw, 240px'
    : 'auto, (max-width:640px) 100vw, 720px';
  const set=variants?.get(i.media);
  const responsive=set ? ' srcset="'+E(set)+'" sizes="'+sizes+'"' : '';
  const priority=cover && firstCover===i ? ' fetchpriority="high"' : ' loading="lazy"';
  let image=`<img src="${src}"${responsive} alt="${E(i.alt)}" width="${m.width}" height="${m.height}"${priority} decoding="async">`;
  if(i.linked||i.linkLabel)image=`<a href="${src}" target="_blank" rel="noopener" aria-label="${E(i.linkLabel||'Open image: '+i.alt)}">${image}</a>`;
  return `<figure${editPaths?` data-preview-path="${paths.get(i)}"`:""}${cls?` class="${cls}"`:''}>${image}${i.caption||i.credit?`<figcaption>${E(i.caption)}${i.credit?`${i.caption?' · ':''}${E(i.credit)}`:''}</figcaption>`:''}</figure>`;
 }
 function resource(id){
  const r=resources.get(id);
  // Draft files use blob URLs. Keep the stable ID and preferred filename for
  // the viewer even when the actual link has no file extension.
  const attributes=/^assets\/.*\.pdf$/i.test(r.url)
   ? ` data-pdf-id="${E(id)}" data-pdf-filename="${E(r.download||r.url.split('/').pop())}"`
   : r.download?` download="${E(r.download)}"`:'';
  if(/^assets\/media\/[A-Za-z0-9][A-Za-z0-9._-]*\.mp4$/.test(r.url))return `<figure class="project-video"><video controls playsinline preload="none" aria-label="${E(r.label)}"><source data-src="${E(mediaURL(r.url))}" type="video/mp4"></video><figcaption><a href="${E(mediaURL(r.url))}" target="_blank" rel="noopener noreferrer">${E(r.label)}</a>${r.note?` · ${E(r.note)}`:''}</figcaption></figure>`;
  return `<p class="resource-link"><a href="${E(mediaURL(r.url))}"${attributes}${r.newTab?' target="_blank" rel="noopener noreferrer"':''}>${E(r.label)}${r.newTab?'<span class="visually-hidden"> (opens in a new tab)</span>':''}</a>${r.note?`<span class="resource-note">${E(r.note)}</span>`:''}</p>`;
 }
 const paths=new WeakMap();
 if(editPaths){const walk=(value,path)=>{if(!value||typeof value!=='object')return;paths.set(value,path);for(const [key,child] of Object.entries(value))walk(child,Array.isArray(value)?path+'['+key+']':path+'.'+key);};walk(data,'portfolio');}
 function blocks(items){return items.map(b=>{const html=(()=>{
  switch(b.type){
   case 'section':{const isMedia=x=>['gallery','figure'].includes(x.type);const content=b.layout==='split'?`<div class="section-split"><div class="section-copy">${blocks(b.blocks.filter(x=>!isMedia(x)))}</div><div class="section-media">${blocks(b.blocks.filter(isMedia))}</div></div>`:blocks(b.blocks);return `<section class="archive-section${b.chapter?' chapter':''}"><h${b.level}>${T(b,'title')}</h${b.level}>${content}</section>`;}
   case 'citation':return `<p><em>${T(b,'title')}</em>${E(b.suffix)}</p>`;
   case 'text':{const cls=isLinkLine(b)?'text-links':{note:'empty-note',source:'source-note',context:'detail-context'}[b.style];return `<p${cls?` class="${cls}"`:''}>${b.style==='italic'?`<em>${T(b,'text')}</em>`:T(b,'text')}</p>`;}
   case 'gallery':return `<div class="${{photos:'photo-gallery archive-gallery',single:'section-images single-image',grid:'section-images'}[b.layout]}">${b.images.map(i=>figure(i)).join('')}</div>`;
   case 'figure':return b.layout==='code'?`<div class="archive-code">${figure(b.image)}</div>`:figure(b.image,b.layout==='chart'?'recovered-chart':'');
   case 'resources':return `<div class="project-resources">${blocks(b.blocks)}</div>`;
   case 'resource':return resource(b.resource);
   case 'heading':return `<h${b.level}>${T(b,'title')}</h${b.level}>`;
   case 'list':return `<ul class="certifications">${b.items.map((x,index)=>`<li${editPaths?` data-preview-path="${paths.get(b)}.items[${index}]"`:""}>${T(b,'items['+index+']')}</li>`).join('')}</ul>`;
  }
 })();return editPaths&&!/^<[^>]*data-preview-path=/.test(html)?html.replace(/^(<[a-z0-9]+)/i,'$1 data-preview-path="'+paths.get(b)+'"'):html;}).join('');}
 function entry(e,work){
  const many=e.roles.length>1;
  const button=r=>{
   const label=work?[e.title,r.label,r.role,r.date].filter(Boolean).join(' — '):(r.label||e.title);
   return `<button class="expand-button" type="button" aria-expanded="false" aria-controls="details-${r.id}" data-expand="${r.id}"${work||many||r.label?` data-disclosure-label="${E(label)}"`:''} aria-label="Expand ${E(label)} details"><span data-label>Expand</span>${chevron}</button>`;
  };
  const controls=e.roles.map(r=>work||many||r.id!==e.id||r.label||r.role||r.date?`<div class="${many?'nimbus-role ':''}work-role-control"><div class="role-meta">${r.label?`<h4${r.id!==e.id?` id="title-${r.id}"`:""}>${T(r,'label')}</h4>`:r.id!==e.id?`<h4 id="title-${r.id}" class="visually-hidden">${E(e.title)}</h4>`:''}${r.role?`<p class="role">${T(r,'role')}</p>`:''}${r.date?`<span class="date">${T(r,'date')}</span>`:''}</div>${button(r)}</div>`:`<div class="entry-actions">${button(r)}</div>`).join('');
  return `${e.divider?`<div class="subsection-heading section-heading"><h3>${T(e,'divider')}</h3></div>`:''}<article class="portfolio-entry${many?' nimbus-entry':''}" id="entry-${e.id}" aria-labelledby="title-${e.id}"><div class="entry-summary${e.image.length||e.placeholder?' with-image':''}"><div><div class="company-line"><h3 id="title-${e.id}">${T(e,'title')}</h3>${e.date?`<span class="date">${T(e,'date')}</span>`:''}</div>${e.role?`<p class="role">${T(e,'role')}</p>`:''}${e.intro?`<p class="entry-intro">${T(e,'intro')}</p>`:''}</div>${e.image.length||e.placeholder?`<div class="entry-photo">${e.image.length?figure(e.image[0],'',true):`<div class="photo-placeholder" role="img" aria-label="Placeholder: ${E(e.placeholder.toLowerCase())} to come"><span>${E(e.placeholder)}<br><strong>to come</strong></span></div>`}</div>`:''}</div>${many?`<div class="nimbus-controls">${controls}</div>`:controls}${e.roles.map(r=>`<div class="entry-details" tabindex="-1" id="details-${r.id}" role="region" aria-labelledby="title-${r.id}" hidden>${blocks(r.blocks)}<button type="button" class="collapse-button" aria-controls="details-${r.id}" data-collapse="${r.id}">Collapse ${E(r.label||e.title)} details ${chevron}</button></div>`).join('')}</article>`;
 }
 const names=['work','projects','skills','passions','contact'];const title=id=>id[0].toUpperCase()+id.slice(1);
 const sections=data.sections.map(section=>`<section class="view" id="view-${section.id}" data-view="${section.id}" aria-labelledby="heading-${section.id}"${section.id!=='work'?' hidden':''}>${section.id==='work'?`<p class="introduction">${T(s,'introduction')}</p>`:''}<div class="${section.id==='work'?'':'view-heading '}section-heading"><h2 id="heading-${section.id}" tabindex="-1">${title(section.id)}</h2>${section.subtitle?`<p>${T(section,'subtitle')}</p>`:''}</div>${section.entries.map(e=>entry(e,section.id==='work')).join('')}${section.blocks?.length?'<div class="page-text">'+blocks(section.blocks)+'</div>':''}${section.id==='skills'?`<div class="subsection-heading section-heading"><h3>${T(data.education,'heading')}</h3></div><div class="education"><div class="company-line"><h4>${T(data.education,'school')}</h4><span class="date">${T(data.education,'date')}</span></div><p>${T(data.education,'degree')}</p></div>`:''}</section>`).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${E(s.description)}"><title>Work | ${E(s.name)}</title>${base?`<base href="${E(base)}">`:''}<link rel="icon" href="favicon.ico?v=resume-20261011" sizes="16x16 32x32 48x48"><link rel="icon" type="image/png" href="favicon-32.png?v=resume-20261011" sizes="32x32"><link rel="icon" type="image/svg+xml" href="favicon-flow.svg?v=resume-20261011" sizes="any"><link rel="apple-touch-icon" href="apple-touch-icon.png?v=resume-20261011" sizes="180x180"><link rel="stylesheet" href="style.css"><link rel="preload" href="assets/fonts/nimbus-sans-l-regular.woff2" as="font" type="font/woff2" crossorigin><script src="app.js" defer></script>${uploadEndpoint?'<script type="module" src="contact-upload.mjs"></script>':''}${stats&&!base?'<script type="module" src="stats-client.mjs"></script>':''}</head><body><a class="skip" href="#main">Skip to content</a><header class="site-header"><div class="wrap"><h1 class="site-name"><span class="name">${T(s,'name')}</span></h1><p class="profession">${T(s,'profession')}</p></div></header><div class="site-toolbar"><div class="wrap header-bottom"><nav aria-label="Main navigation">${names.map(id=>`<a href="#${id}" data-section="${id}"${id==='work'?' aria-current="page"':''}>${title(id)}</a>`).join('')}<label class="visually-hidden" for="section-select">Section</label><select class="compact-nav" id="section-select" aria-label="Section">${names.map(id=>`<option value="${id}">${title(id)}</option>`).join('')}</select></nav><div class="resume-actions" role="navigation" aria-labelledby="resume-view resume-download"><a id="resume-view" class="resume-view" href="${E(mediaURL(s.resume))}" target="_blank" rel="noopener" aria-label="View resume (opens in a new tab)">View resume</a><a id="resume-download" class="resume-download" href="${E(mediaURL(s.resume))}" download="${E(s.resumeFilename)}" aria-label="${E(s.resumeLabel)}">Download resume <svg class="download-icon" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></a></div></div></div><main class="wrap" id="main" tabindex="-1">${sections}<section class="view" id="view-contact" data-view="contact" aria-labelledby="heading-contact" hidden><div class="view-heading section-heading"><h2 id="heading-contact" tabindex="-1">Contact</h2></div><div class="contact-content"><div class="contact-card-download"><span class="contact-card-preview"><img src="assets/images/contact-portrait.jpg" alt="" width="80" height="80" loading="lazy" decoding="async"><span class="contact-card-info"><strong>${T(s,'name')}</strong><a href="mailto:${E(s.email)}">${E(s.email)}</a><a href="${E(s.phoneLink)}">${E(s.phone)}</a><a href="https://www.elidoggart.com/">www.elidoggart.com</a></span></span><a class="contact-card-action" href="assets/documents/eli-doggart.vcf" download="Eli-Doggart.vcf">Download contact <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></a></div>${contactUpload(uploadEndpoint,E)}</div></section><noscript><p class="empty-note">Enable JavaScript to switch sections and expand the work entries in this preview.</p></noscript></main><footer class="wrap"><p class="preview-note">${T(s,'footer')}</p></footer></body></html>`;
}
