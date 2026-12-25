/* Local section routing and nested disclosures; no server rewrites required. */
(() => {
  'use strict';
  const sectionNames = ['work', 'projects', 'skills', 'passions', 'contact'];
  const views = Array.from(document.querySelectorAll('[data-view]'));
  const navigation = Array.from(document.querySelectorAll('nav [data-section]'));
  const sectionSelect = document.getElementById('section-select');
  const masthead = document.querySelector('.site-header');
  const toolbar = document.querySelector('.site-toolbar');
  const triggers = Array.from(document.querySelectorAll('[data-expand]'));
  const buttonsById = new Map(triggers.map(button => [button.dataset.expand, button]));
  const videos = Array.from(document.querySelectorAll('main video'));
  let currentRoute;
  history.scrollRestoration = 'manual';

  function syncMedia() {
    for (const video of videos) {
      if (document.hidden || video.closest('[hidden]')) video.pause();
      // preload is only a browser hint: withhold URLs until the details open.
      else if (video.preload === 'none') {
        video.preload = 'metadata';
        const sources = video.querySelectorAll('source[data-src]');
        for (const source of sources) {
          source.src = source.dataset.src;
          delete source.dataset.src;
        }
        // Reopening keeps the loaded resource and playback position intact.
        if (sources.length) video.load();
      }
    }
  }

  function revealTarget(target) {
    const anchor = target.closest('.work-role-control, .entry-actions') || target;
    window.scrollTo({
      top: Math.max(0, window.scrollY + anchor.getBoundingClientRect().top - toolbar.offsetHeight - 18),
      behavior: 'instant'
    });
  }

  // In a two-role entry the second panel can be much farther down than its control.
  function showDetails(button, fromLink = false) {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    const distance = panel.getBoundingClientRect().top - button.getBoundingClientRect().bottom;
    if (distance > Math.max(150, innerHeight / 3)) {
      panel.focus({preventScroll:true});
      revealTarget(panel);
    } else if (fromLink) {
      revealTarget(button);
    }
  }

  function setExpanded(id, expanded, returnFocus = false) {
    const button = buttonsById.get(id);
    if (!button) return;
    const content = document.getElementById(button.getAttribute('aria-controls'));
    if (expanded) {
      // A direct nested link must also reveal every enclosing disclosure.
      let parent = content.parentElement.closest('[role="region"]');
      while (parent) {
        const parentButton = triggers.find(item => item.getAttribute('aria-controls') === parent.id);
        if (parentButton) setExpanded(parentButton.dataset.expand, true);
        parent = parent.parentElement.closest('[role="region"]');
      }
    }
    content.hidden = !expanded;
    button.setAttribute('aria-expanded', String(expanded));
    button.querySelector('[data-label]').textContent = expanded ? 'Collapse' : 'Expand';
    const wrapper = button.closest('.portfolio-entry');
    if (wrapper) wrapper.classList.toggle('is-open',
      Array.from(wrapper.querySelectorAll('[data-expand]')).some(item => item.getAttribute('aria-expanded') === 'true'));
    const title = button.dataset.disclosureLabel || document.getElementById('title-' + id).textContent;
    button.setAttribute('aria-label', `${expanded ? 'Collapse' : 'Expand'} ${title} details`);
    syncMedia();
    if (returnFocus) {
      button.focus({ preventScroll: true });
      const rect = (button.closest('.work-role-control, .entry-actions') || button).getBoundingClientRect();
      const headerBottom = toolbar.getBoundingClientRect().bottom;
      if (rect.top < headerBottom + 12 || rect.bottom > innerHeight - 12) {
        revealTarget(button);
      }
    }
  }

  function readRoute() {
    const [requested, ...entries] = location.hash.slice(1).replace(/\/(?:pdf|view)\/[^/]+$/, '').toLowerCase().split('/');
    const section = sectionNames.includes(requested) ? requested : 'work';
    return { section, entries: entries.filter(id => triggers.some(button =>
      button.dataset.expand === id && button.closest('[data-view]').dataset.view === section)) };
  }

  // Keep the masthead at its current height. When the toolbar is pinned,
  // start the new section below it without moving the navigation.
  function sectionPosition() {
    return Math.min(window.scrollY, masthead.offsetHeight);
  }

  function renderRoute({ initial = false, restoreY } = {}) {
    const route = readRoute();
    const key = route.section + '/' + route.entries.join('/');
    if (!initial && key === currentRoute) return;
    const top = sectionPosition();
    currentRoute = key;
    views.forEach(view => { view.hidden = view.dataset.view !== route.section; });
    navigation.forEach(link => {
      if (link.dataset.section === route.section) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    sectionSelect.value = route.section;
    document.title = route.section[0].toUpperCase() + route.section.slice(1) + ' | ' + document.querySelector('.name').textContent;
    route.entries.forEach(id => setExpanded(id, true));
    syncMedia();
    const lastEntry = route.entries[route.entries.length - 1];
    const target = lastEntry ? triggers.find(button => button.dataset.expand === lastEntry)
      : document.getElementById('heading-' + route.section);
    if (!initial && Number.isFinite(restoreY)) {
      target.focus({preventScroll:true});
      window.scrollTo({top:restoreY, behavior:'instant'});
    } else if (lastEntry) {
      if (!initial) target.focus({preventScroll:true});
      if (initial) requestAnimationFrame(() => showDetails(target, true));
      else showDetails(target, true);
    } else if (!initial) {
      target.focus({ preventScroll: true });
      if (window.scrollY !== top) window.scrollTo({top, behavior:'instant'});
    }
  }

  function navigate(section) {
    if (section === readRoute().section) {
      const heading = document.getElementById('heading-' + section);
      heading.focus({ preventScroll: true });
      const top = sectionPosition();
      if (window.scrollY !== top) window.scrollTo({top, behavior:'instant'});
      return;
    }
    if (window.top === window.self) {
      history.replaceState({...history.state, portfolioY:window.scrollY}, '');
    }
    history.pushState(null, '', location.href.split('#')[0] + '#' + section);
    renderRoute();
  }

  document.querySelectorAll('[data-section]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigate(link.dataset.section);
    });
  });
  sectionSelect.addEventListener('change', () => navigate(sectionSelect.value));
  // The section stays one history entry. Its URL reflects the details in view.
  function toggleDetails(button, open, returnFocus = false) {
    const id = button.dataset.expand;
    setExpanded(id, open, returnFocus);
    if (open) showDetails(button);
    if (window.top !== window.self || location.protocol === 'file:') return;
    const view = button.closest('[data-view]');
    const ids = triggers.filter(item => item !== button && view.contains(item)
      && item.getAttribute('aria-expanded') === 'true').map(item => item.dataset.expand);
    if (open) ids.push(id);
    currentRoute = view.dataset.view + '/' + ids.join('/');
    history.replaceState(history.state, '', '#' + [view.dataset.view, ...ids].join('/'));
  }
  triggers.forEach(button => button.addEventListener('click', () =>
    toggleDetails(button, button.getAttribute('aria-expanded') !== 'true')));
  document.querySelectorAll('[data-collapse]').forEach(button => button.addEventListener('click', () =>
    toggleDetails(buttonsById.get(button.dataset.collapse), false, true)));
  document.querySelector('.skip').addEventListener('click', event => {
    event.preventDefault();
    document.getElementById('main').focus({ preventScroll: true });
    revealTarget(document.getElementById('main'));
  });
  window.addEventListener('popstate', event => renderRoute({restoreY:event.state?.portfolioY}));
  window.addEventListener('hashchange', () => renderRoute());
  document.addEventListener('visibilitychange', syncMedia);
  // Keep the focus indicator clear of the sticky navigation, including at
  // large text sizes where the toolbar can wrap onto an additional line.
  const main = document.getElementById('main');
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(() => {
      document.documentElement.style.setProperty('--toolbar-clearance', (toolbar.offsetHeight + 12) + 'px');
    });
    observer.observe(toolbar);
  }
  main.addEventListener('focusin', event => {
    const target = event.target;
    if (!target.matches('a:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible,video:focus-visible')) return;
    requestAnimationFrame(() => {
      if (document.activeElement !== target || target.closest('[hidden]')) return;
      const top = target.getBoundingClientRect().top;
      const clearance = toolbar.offsetHeight + 10;
      if (top < clearance) window.scrollBy(0, top - clearance);
    });
  });

  // Escape closes the current disclosure and restores its initiating button.
  main.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.key !== 'Escape' || event.altKey || event.metaKey ||
        event.ctrlKey || document.fullscreenElement || event.target.closest('video, input, textarea, select, [contenteditable]')) return;
    const panel = event.target.closest('.entry-details');
    const button = event.target.closest('[data-expand][aria-expanded="true"]') ||
      (panel && buttonsById.get(panel.id.slice('details-'.length)));
    if (!button) return;
    event.preventDefault();
    toggleDetails(button, false, true);
  });
  renderRoute({ initial: true });
})();

// A card tap lands on Work. Consume the marker so refreshes and shared
// section links behave like ordinary portfolio visits.
(() => {
  if (window.top !== window.self) return;
  const url = new URL(location.href);
  if (url.searchParams.get('nfc') !== '1') return;
  url.searchParams.delete('nfc');
  if (/^https?:$/.test(url.protocol)) history.replaceState(history.state, '', url);
  if (url.hash) return;

  const dialog = document.createElement('dialog');
  if (!dialog.showModal) {
    location.hash = 'contact';
    return;
  }
  dialog.className = 'nfc-contact';
  dialog.setAttribute('aria-labelledby', 'nfc-name');

  // Copy the published card before the gallery makes its portrait a link.
  const card = document.querySelector('.contact-card-download').cloneNode(true);
  const name = card.querySelector('strong');
  name.id = 'nfc-name';
  name.tabIndex = -1;
  name.autofocus = true;
  card.querySelector('img').loading = 'eager';
  // The portfolio button below replaces the link back to this same page.
  card.querySelector('a[href^="https:"]')?.remove();
  const save = card.querySelector('.contact-card-action');
  // Let the phone handle the vCard directly, including the iOS contact preview.
  save.removeAttribute('download');
  save.innerHTML = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="9" cy="7" r="4"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2m3-14v6m-3-3h6"/></svg> Save contact';
  const browse = document.createElement('button');
  browse.type = 'button';
  browse.className = 'nfc-browse';
  browse.innerHTML = 'View portfolio <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>';
  card.append(browse);
  dialog.append(card);
  document.body.append(dialog);
  dialog.addEventListener('click', event => {
    if (event.target === dialog || save.contains(event.target) || browse.contains(event.target)) dialog.close();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    document.getElementById('heading-work').focus({preventScroll:true});
  });
  dialog.showModal();
})();

// The arcade is a separate page: no game code or audio loads on the portfolio.
(() => {
  if (window.top !== window.self) return;
  const sequence = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight'];
  let recent = [], lastKey = 0;
  const reset = () => { recent = []; lastKey = 0; };
  window.addEventListener('keydown', event => {
    if (event.repeat) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.target.closest('input,textarea,select,button,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="slider"],[role="menu"],dialog') || document.querySelector('dialog[open]')) { reset(); return; }
    const now = performance.now();
    if (now - lastKey > 2500) recent = [];
    lastKey = now;
    recent.push(event.code);
    recent = recent.slice(-sequence.length);
    if (recent.length === sequence.length && recent.every((key, i) => key === sequence[i])) {
      reset();
      location.assign(new URL('arcade/', document.baseURI).href);
    }
  });
  window.addEventListener('blur', reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
})();

// Without dialog support, document and photo links still open the original files.
(() => {
  'use strict';
  const root = document.getElementById('main');
  if (!root || !window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return;
  const selector = 'a[data-photo]';
  const keyFor = link => encodeURIComponent(new URL(link.href).pathname.split('/').pop().replace(/\.[^.]*$/, ''));
  const galleryPath = () => location.hash.split('/view/')[0] || '#work';
  // Older drafts can contain bare images. Give every portfolio photo the
  // same keyboard-accessible link without touching captions or video links.
  for (const img of root.querySelectorAll('figure img, .contact-card-preview > img')) {
    let link=img.closest('a');
    if (!link) {
      link=document.createElement('a');
      link.href=img.src;
      link.target='_blank';
      link.rel='noopener';
      link.setAttribute('aria-label','Open image: '+(img.alt || document.querySelector('.name').textContent));
      img.before(link);
      link.append(img);
    }
    link.dataset.photo='';
    link.setAttribute('aria-haspopup','dialog');
  }
  // Keep each role or photo album separate. A cover repeated inside its
  // details opens at that picture and gets just one thumbnail in the rail.
  const albums=new Map();
  function registerAlbum(group,members) {
    const seen=new Set();
    const items=members.filter(link=>{
      if(seen.has(link.href))return false;
      seen.add(link.href);
      return true;
    });
    const album={group,items,members};
    for (const member of members) albums.set(member,album);
  }
  for (const entry of root.querySelectorAll('.portfolio-entry')) {
    const cover=entry.querySelector('.entry-photo '+selector);
    const panels=entry.querySelectorAll('.entry-details');
    for (const panel of panels) {
      // Keep an explicit photo collection separate from nearby illustrations.
      const photos=[],illustrations=[];
      for (const link of panel.querySelectorAll(selector)) {
        (link.closest('.photo-gallery')?photos:illustrations).push(link);
      }
      if (cover && !albums.has(cover)) {
        const same=[photos,illustrations].find(list=>list.some(link=>link.href===cover.href));
        if(same)same.push(cover);
        else if(panels.length===1)(photos.length?photos:illustrations).unshift(cover);
      }
      if(photos.length)registerAlbum(panel,photos);
      if(illustrations.length)registerAlbum(panel,illustrations);
    }
    if (cover && !albums.has(cover)) registerAlbum(entry,[cover]);
  }
  for (const link of root.querySelectorAll(selector)) {
    if (!albums.has(link)) registerAlbum(link.closest('[data-view]'),[link]);
  }
  function writePhotoURL(link,source,push=false) {
    const url=galleryPath()+'/view/'+albums.get(source).group.id+'~'+keyFor(link);
    // Rapid swiping can exhaust WebKit's history budget. Keep showing the
    // selected image even when the browser declines a new history entry.
    try {
      if(push)history.pushState({viewer:true},'',url);
      else history.replaceState(history.state,'',url);
    } catch(error) {
      if(error.name!=='SecurityError')throw error;
    }
  }
  let dialog, rail, title, position, full, original, image, stage;
  let links = [], index = -1, opener, leavePhotoFullscreen;
  const icons = {
    minus:'M5 12h14', plus:'M5 12h14M12 5v14',
    fit:'M5 3h14v18H5zM8 9V6h3m2 12h3v-3',
    width:'M2 5v14M22 5v14M5 12h14m-11-3-3 3 3 3m8-6 3 3-3 3',
    download:'M12 3v12M7 10l5 5 5-5M4 15v5h16v-5',
    close: 'M5 5l14 14M19 5 5 19',
    next: 'm9 4 8 8-8 8', previous: 'm15 4-8 8 8 8',
    original: 'M10 5H4v15h15v-6M13 3h8v8M21 3 10 14',
    full: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
    shrink: 'M9 3v6H3M21 9h-6V3M15 21v-6h6M3 15h6v6'
  };
  const icon = (name, size=22) => '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
  function control(kind, label, size) {
    return '<button type="button" class="viewer-'+kind+'" aria-label="'+label+'" title="'+label+'">'+icon(kind,size)+'</button>';
  }
  function setupFullscreen(full) {
    // Fullscreen the contents. WebKit can place a fullscreen root above the dialog.
    const container = full.closest('dialog');
    const frame = document.createElement('div');
    frame.className = 'viewer-frame';
    frame.append(...container.childNodes);
    container.append(frame);
    let enteredFullscreen = false;
    full.hidden = !document.fullscreenEnabled || !frame.requestFullscreen;
    full.onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else { await frame.requestFullscreen(); enteredFullscreen = true; }
      } catch { full.hidden = true; }
    };
    function syncFullscreen() {
      const active = Boolean(document.fullscreenElement);
      if (!active) enteredFullscreen = false;
      full.innerHTML = icon(active ? 'shrink' : 'full',21);
      full.title = active ? 'Exit full screen' : 'Full screen';
      full.setAttribute('aria-label', full.title);
    }
    document.addEventListener('fullscreenchange', syncFullscreen);
    syncFullscreen();
    return () => {
      if (enteredFullscreen && document.fullscreenElement) document.exitFullscreen().catch(()=>{});
    };
  }

  const base = new URL(document.baseURI);
  if (/^https?:$/.test(base.protocol)) {
    const moduleURL = new URL('resume-viewer.mjs?v=2',base);
    const standalone = window.top===window.self;
    const documents = [];
    let viewer, pending;
    // Resolve shared links against the actual page. Never fetch an arbitrary
    // URL supplied in a hash, or intercept downloads and off-site PDFs.
    const suffix = /(?:#|\/)(resume|pdf\/[^/]+)$/;
    function closeDocument() {
      if (standalone && history.state?.pdfViewer) history.back();
      else {
        if (standalone) history.replaceState(history.state,'',location.href.replace(suffix,''));
        viewer?.close();
      }
    }
    async function showDocument(doc) {
      pending=doc;
      if (!doc) { viewer?.close(); return; }
      try {
        const {createPDFViewer} = await import(moduleURL.href);
        if (pending!==doc) return;
        viewer ??= createPDFViewer({closeDocument, icon, control, setupFullscreen});
        viewer.open(doc);
      } catch {
        if (pending===doc) location.assign(doc.link.href);
      }
    }
    for (const link of document.querySelectorAll('a[href]:not([download])')) {
      let url;
      try { url=new URL(link.href,base); } catch { continue; }
      const resume=link.matches('.resume-view');
      if (url.origin!==base.origin) continue;
      const draft=url.protocol==='blob:' && (resume || link.hasAttribute('data-pdf-id'));
      if (!draft && (!/^https?:$/.test(url.protocol) || !/\.pdf$/i.test(url.pathname))) continue;
      const key=resume?'resume':'pdf/'+(link.dataset.pdfId || encodeURIComponent(url.pathname+url.search));
      const filename=resume?document.querySelector('.resume-download').download:
        link.dataset.pdfFilename || url.pathname.split('/').pop();
      link.querySelector('.visually-hidden')?.remove();
      const label=link.textContent.trim();
      const heading=link.closest('.archive-section')?.querySelector('h4,h5,h6')?.textContent.trim();
      const title=resume?'Resume':(/^view certificate/i.test(label) && heading) || label || filename;
      const doc={link,key,filename,title};
      documents.push(doc);
      link.setAttribute('aria-haspopup','dialog');
      if (resume) link.removeAttribute('aria-label');
      else if (title!==label) link.setAttribute('aria-label',label+' — '+title);
      link.addEventListener('click',event=>{
        if (event.defaultPrevented || event.button!==0 || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        if (standalone) history.pushState({pdfViewer:true},'',(location.hash?location.hash+'/':'#')+key);
        showDocument(doc);
      });
    }
    if (standalone) {
      function syncDocument() {
        const key=location.hash.match(suffix)?.[1];
        showDocument(documents.find(doc=>doc.key===key && !doc.link.closest('[hidden]')));
      }
      window.addEventListener('popstate',syncDocument);
      window.addEventListener('hashchange',syncDocument);
      syncDocument();
    }
  }

  function buildViewer() {
    dialog = document.createElement('dialog');
    dialog.className = 'viewer';
    dialog.setAttribute('aria-labelledby','viewer-title');
    dialog.innerHTML = '<div class="viewer-bar"><div class="viewer-album"><strong id="viewer-title"></strong>'+
      '<span class="viewer-position" aria-live="polite" aria-atomic="true"></span></div>'+
      '<div class="viewer-actions"><a target="_blank" rel="noopener" aria-label="Open original image in a new tab" title="Open original image">'+icon('original',20)+'</a>'+
      control('full','Full screen',21)+control('close','Close viewer',25)+'</div></div>'+
      '<div class="viewer-stage">'+control('previous','Previous photo',31)+
      '<img class="viewer-image" alt="" draggable="false">'+control('next','Next photo',31)+'</div>'+
      '<div class="viewer-rail" role="group" aria-label="Photo thumbnails"></div>';
    document.body.append(dialog);
    const get = name => dialog.querySelector('.viewer-'+name);
    const close = get('close'), prev = get('previous');
    close.classList.add('viewer-dismiss');
    prev.classList.add('viewer-nav','viewer-prev');
    get('next').classList.add('viewer-nav');
    title = dialog.querySelector('strong');
    position = get('position');
    original = dialog.querySelector('a');
    full = get('full');
    image = get('image');
    stage = get('stage');
    rail = get('rail');
    dialog.autofocus = true;
    close.onclick = dismiss;
    prev.onclick = () => select(index-1);
    get('next').onclick = () => select(index+1);
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    dialog.onclick = event => {
      if (event.target === stage || event.target === dialog) dismiss();
    };
    dialog.onkeydown = event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const targets = {ArrowRight:index+1, ArrowLeft:index-1, Home:0, End:links.length-1};
      if (!Object.hasOwn(targets,event.key)) return;
      event.preventDefault();
      select(targets[event.key]);
    };
    leavePhotoFullscreen = setupFullscreen(full);
    let start;
    stage.addEventListener('touchstart', e => {
      start = e.touches.length === 1 && !e.target.closest('button') ? e.touches[0] : null;
    }, {passive:true});
    stage.addEventListener('touchcancel', () => { start=null; });
    stage.addEventListener('touchend', e => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.clientX;
      const dy = e.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx)>48 && Math.abs(dx)>1.5*Math.abs(dy)) {
        if (e.cancelable) e.preventDefault();
        select(index+(dx<0 ? 1 : -1));
      }
    }, {passive:false});
    window.addEventListener('resize', () => { if (dialog.open) centerThumb(); });
  }
  function centerThumb() {
    const thumb = rail.children[index];
    if (!thumb || rail.scrollWidth <= rail.clientWidth) return;
    const offset = thumb.getBoundingClientRect().left - rail.getBoundingClientRect().left;
    rail.scrollLeft += offset + (thumb.offsetWidth-rail.clientWidth)/2;
  }
  function select(next, updateURL=true) {
    index = (next+links.length)%links.length;
    const link = links[index];
    const img = link.querySelector('img');
    image.src = original.href = link.href;
    image.alt = img.alt || link.getAttribute('aria-label');
    position.textContent = String(index+1).padStart(2,'0')+' / '+String(links.length).padStart(2,'0');
    position.setAttribute('role','status');
    position.setAttribute('aria-label', position.textContent+' — '+image.alt);
    const focusThumb = rail.contains(document.activeElement);
    for (const [i,button] of Array.from(rail.children).entries()) {
      button.tabIndex = i===index ? 0 : -1;
      if (i===index) button.setAttribute('aria-current','true');
      else button.removeAttribute('aria-current');
    }
    centerThumb();
    if (focusThumb) rail.children[index].focus({preventScroll:true});
    if (updateURL && window.top===window.self && location.hash.includes('/view/')) writePhotoURL(link,opener);
  }
  function openPhoto(link,source=link) {
    if (!dialog) buildViewer();
    const {group,items}=albums.get(source);
    links=items;
    opener=source;
    title.textContent=title.title=document.getElementById(group.getAttribute('aria-labelledby')).textContent;
    const single=links.length===1;
    dialog.classList.toggle('single-photo',single);
    for(const button of dialog.querySelectorAll('.viewer-nav'))button.hidden=single;
    rail.hidden=position.hidden=single;
    rail.style.setProperty('--count',links.length);
    rail.replaceChildren(...(single?[]:links).map((source,i) => {
      const button = document.createElement('button');
      const img = source.querySelector('img');
      button.type = 'button';
      button.setAttribute('aria-label', (i+1)+' — '+img.alt);
      const thumb = new Image();
      thumb.alt = '';
      thumb.draggable = false;
      thumb.loading = 'lazy';
      thumb.decoding = 'async';
      thumb.fetchPriority = 'low';
      thumb.src = img.srcset ? img.srcset.split(' ')[0] : img.src;
      button.append(thumb);
      button.onclick = () => select(i);
      return button;
    }));
    if(!dialog.open)dialog.showModal();
    select(links.findIndex(item=>item.href===link.href),false);
  }
  function hidePhoto() {
    if (!dialog?.open) return;
    leavePhotoFullscreen();
    dialog.close();
    if (!opener.closest('[hidden]')) {
      opener.focus({preventScroll:true});
      const rect=opener.getBoundingClientRect();
      if (rect.top>=innerHeight || rect.bottom<=0) opener.scrollIntoView({block:'center'});
    }
  }
  function dismiss() {
    if (window.top!==window.self) { hidePhoto(); return; }
    if (history.state?.viewer) history.back();
    else {
      if (location.hash.includes('/view/')) history.replaceState(history.state,'',galleryPath());
      hidePhoto();
    }
  }
  root.addEventListener('click',event=>{
    const link=event.target.closest(selector);
    if (!link || event.defaultPrevented || event.button!==0 || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (window.top===window.self && /^https?:$/.test(location.protocol)) {
      writePhotoURL(link,link,true);
    }
    openPhoto(link);
  });
  function syncViewer() {
    if (window.top!==window.self) return;
    const key=location.hash.split('/view/')[1];
    if (key) {
      for(const album of new Set(albums.values())) {
        // Old photography links used just the filename. The group ID also
        // distinguishes the same photo reused in different entries.
        const link=album.items.find(item=>album.group.id+'~'+keyFor(item)===key || keyFor(item)===key);
        if (!link) continue;
        const source=link.closest('[hidden]') ? album.members.find(a=>!a.closest('[hidden]')) : link;
        if (!source) continue;
        if (!dialog?.open || links[index]!==link) openPhoto(link,source);
        return;
      }
    }
    hidePhoto();
  }
  // Back and Forward already emit hashchange for these routes. Closing on
  // both events can dismiss a new photo opened between the two callbacks.
  window.addEventListener('hashchange',syncViewer);
  if (location.hash.includes('/view/')) requestAnimationFrame(syncViewer);
})();
