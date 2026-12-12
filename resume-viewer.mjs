// The document stays a PDF. PDF.js supplies the canvas, selection geometry and links.
import {getDocument,GlobalWorkerOptions,TextLayer} from './pdfjs/pdf.min.mjs';

const local = path => new URL('./pdfjs/'+path,import.meta.url).href;
GlobalWorkerOptions.workerSrc = local('pdf.worker.min.mjs');
// An editor preview is an about:srcdoc frame with a local base URL.
// Give PDF.js the same-origin worker directly so it doesn't build a blob script.
if(location.protocol==='about:'){
  GlobalWorkerOptions.workerPort=new Worker(GlobalWorkerOptions.workerSrc,{type:'module'});
}

export function createPDFViewer({closeDocument,icon,control,setupFullscreen}) {
  const dialog = document.createElement('dialog');
  dialog.className='viewer resume-reader';
  dialog.autofocus=true;
  dialog.setAttribute('aria-labelledby','reader-title');
  dialog.innerHTML =
    '<div class="viewer-bar">'+
      '<div class="viewer-album"><strong id="reader-title"></strong><div class="reader-pages">'+
        control('previous','Previous page',16)+'<span class="viewer-position" aria-live="polite"></span>'+
        control('next','Next page',16)+'</div></div>'+
      '<div class="reader-zoom">'+control('minus','Zoom out',19)+
        '<button class="reader-scale" type="button" title="Reset zoom" aria-label="Reset zoom"></button>'+
        control('plus','Zoom in',19)+'<i></i>'+control('fit','Fit page',20)+'</div>'+
      '<div class="viewer-actions">'+
        '<a class="reader-original" target="_blank" rel="noopener" aria-label="Open original PDF in a new tab" title="Open original PDF">'+icon('original',20)+'</a>'+
        '<a class="reader-download">'+icon('download',22)+'</a>'+
        control('full','Full screen',21)+control('close','Close viewer',25)+'</div></div>'+
    '<div class="reader-stage" tabindex="0" role="region" aria-labelledby="reader-title">'+
      '<div class="reader-paper"><div class="reader-sheet"></div></div>'+
    '</div>';
  const find=selector=>dialog.querySelector(selector);
  const stage=find('.reader-stage'),paper=find('.reader-paper'),sheet=find('.reader-sheet');
  const scale=find('.reader-scale'),minus=find('.viewer-minus'),plus=find('.viewer-plus'),fit=find('.viewer-fit');
  const counter=find('.viewer-position');
  const close=find('.viewer-close');
  close.classList.add('viewer-dismiss');
  close.onclick=closeDocument;
  const prev=find('.viewer-previous'),next=find('.viewer-next');
  prev.onclick=()=>goPage(pageNumber-1);
  next.onclick=()=>goPage(pageNumber+1);
  const exitFullscreen=setupFullscreen(find('.viewer-full'));
  dialog.addEventListener('cancel',event=>{event.preventDefault(); closeDocument()});
  stage.onclick=event=>{if(event.target===stage && !window.getSelection()?.toString())closeDocument()};
  document.body.append(dialog);

  let documentTask, pdf, opener, pageNumber=1, zoom=1, mode='reading', serial=0;
  let pageWidth=816,pageHeight=1056;
  let renderTask,paintTimer,activePage,paintedDensity=0;
  const steps=[.25,.33,.4,.5,.6,.75,.9,1,1.1,1.25,1.5,1.75,2,2.5,3];
  function layout(next,reset=false) {
    if (!dialog.open || !stage.clientWidth) return;
    const gutter=parseFloat(getComputedStyle(stage).paddingLeft);
    const available=(stage.clientWidth-gutter*2)/pageWidth;
    const fitPage=Math.min(available,(stage.clientHeight-gutter*2)/pageHeight);
    const x=(stage.scrollLeft+stage.clientWidth/2-paper.offsetLeft)/zoom;
    const y=(stage.scrollTop+stage.clientHeight/2-paper.offsetTop)/zoom;
    const atTop=stage.scrollTop<2;
    const readingWidth=pageWidth>pageHeight?fitPage:available;
    zoom=mode==='page'?fitPage:mode==='width'?available:mode==='reading'?Math.min(1,readingWidth):next;
    zoom=Math.max(.1,Math.min(3,zoom));
    paper.style.width=pageWidth*zoom+'px';
    paper.style.height=pageHeight*zoom+'px';
    sheet.style.transform='scale('+zoom+')';
    scale.textContent=Math.round(zoom*100)+'%';
    minus.disabled=zoom<=steps[0]+.001;
    plus.disabled=zoom>=3;
    const fitting=mode==='page'||(mode==='reading' && pageWidth>pageHeight && zoom===fitPage);
    fit.innerHTML=icon(fitting?'width':'fit',20);
    fit.title=fitting?'Fit width':'Fit page';
    fit.setAttribute('aria-label',fit.title);
    stage.scrollTop=reset||atTop?0:y*zoom+paper.offsetTop-stage.clientHeight/2;
    stage.scrollLeft=reset?(stage.scrollWidth-stage.clientWidth)/2:x*zoom+paper.offsetLeft-stage.clientWidth/2;
    clearTimeout(paintTimer);
    const version=serial;
    if (activePage) paintTimer=setTimeout(()=>paint(activePage,version).catch(e=>fallback(e,version)),120);
  }
  function step(direction) {
    const target=direction>0?steps.find(s=>s>zoom+.001):steps.findLast(s=>s<zoom-.001);
    if (!target) return;
    mode='custom';
    layout(target);
  }
  minus.onclick=()=>step(-1);
  plus.onclick=()=>step(1);
  scale.onclick=()=>{mode='reading';layout()};
  fit.onclick=()=>{mode=mode==='page'?'width':'page';layout()};
  new ResizeObserver(()=>layout(zoom)).observe(stage);
  dialog.addEventListener('keydown',e=>{
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const actions={
      '+':()=>step(1),'=':()=>step(1),'-':()=>step(-1),'0':()=>scale.click(),
      ArrowDown:()=>stage.scrollBy(0,48),ArrowUp:()=>stage.scrollBy(0,-48),
      PageDown:()=>stage.scrollBy(0,stage.clientHeight*.9),PageUp:()=>stage.scrollBy(0,-stage.clientHeight*.9),
      Home:()=>stage.scrollTop=0,End:()=>stage.scrollTop=stage.scrollHeight
    };
    if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      const d=e.key==='ArrowRight'?1:-1;
      if(stage.scrollWidth>stage.clientWidth)stage.scrollBy(d*60,0);
      else if(pdf?.numPages>1)goPage(pageNumber+d);
      e.preventDefault();
    } else if(Object.hasOwn(actions,e.key)) { e.preventDefault();actions[e.key](); }
  });
  // Repaint at display resolution after zooming. Keep the previous canvas in
  // place during rendering and limit the backing store for high-DPI screens.
  async function paint(page,version) {
    if (!dialog.open || version!==serial || !page) return;
    const density=Math.min(Math.sqrt(12500000/(pageWidth*pageHeight)), Math.max(1.5,devicePixelRatio*zoom));
    if (paintedDensity>=density-.01) return;
    const viewport=page.getViewport({scale:4/3});
    const canvas=document.createElement('canvas');
    canvas.width=Math.ceil(pageWidth*density);
    canvas.height=Math.ceil(pageHeight*density);
    canvas.setAttribute('aria-hidden','true');
    renderTask?.cancel();
    const task=renderTask=page.render({canvas,viewport,transform:[density,0,0,density,0,0]});
    try {await task.promise}
    catch(e){if(e.name==='RenderingCancelledException')return;throw e}
    if (version!==serial || task!==renderTask) return;
    sheet.querySelector('canvas')?.remove();
    sheet.prepend(canvas);
    paintedDensity=density;
    paper.removeAttribute('aria-busy');
  }
  function linkLayer(annotations,viewport,layer) {
    for (const annotation of annotations) {
      if (annotation.subtype!=='Link'||! /^(https?:|mailto:|tel:)/i.test(annotation.url||''))continue;
      const [left,bottom,right,top]=annotation.rect;
      const [x,y]=viewport.convertToViewportPoint(left,bottom);
      const [r,b]=viewport.convertToViewportPoint(right,top);
      const link=document.createElement('a');
      link.href=annotation.url;
      link.setAttribute('aria-label',annotation.url.replace(/^mailto:/,''));
      link.target='_blank';
      link.rel='noopener noreferrer';
      link.style.cssText='left:'+Math.min(x,r)+'px;top:'+Math.min(y,b)+'px;width:'+Math.abs(r-x)+'px;height:'+Math.abs(b-y)+'px';
      layer.append(link);
    }
  }
  async function draw(number,version) {
    pageNumber=number;
    activePage=null;
    paintedDensity=0;
    clearTimeout(paintTimer);
    renderTask?.cancel();
    paper.setAttribute('aria-busy','true');
    const page=await pdf.getPage(number);
    if(version!==serial||!dialog.open)return;
    const viewport=page.getViewport({scale:4/3});
    pageWidth=viewport.width;
    pageHeight=viewport.height;
    sheet.replaceChildren();
    sheet.style.width=pageWidth+'px';
    sheet.style.height=pageHeight+'px';
    counter.textContent=String(number).padStart(2,'0')+' / '+String(pdf.numPages).padStart(2,'0');
    prev.disabled=number===1;
    next.disabled=number===pdf.numPages;
    layout(zoom,true);
    await paint(page,version);
    if(version!==serial||!dialog.open)return;
    activePage=page;
    const text=document.createElement('div'),links=document.createElement('div');
    text.className='reader-text';
    text.style.setProperty('--total-scale-factor',viewport.scale*viewport.userUnit);
    links.className='reader-links';
    sheet.append(text,links);
    const layer=new TextLayer({textContentSource:page.streamTextContent(),container:text,viewport});
    await Promise.all([layer.render(),page.getAnnotations().then(a=>linkLayer(a,viewport,links))]);
  }
  function goPage(n) {
    if(!pdf||n<1||n>pdf.numPages)return;
    const version=++serial;
    draw(n,version).catch(e=>fallback(e,version));
  }
  function fallback(error,version) {
    if(!dialog.open || version!==serial)return;
    console.error(error);
    // The original PDF remains available if this browser cannot render it.
    location.assign(opener.href);
  }
  async function load(version) {
    documentTask=getDocument({url:opener.href,standardFontDataUrl:local('standard_fonts/'),
      cMapUrl:local('cmaps/'),cMapPacked:true,wasmUrl:local('wasm/'),iccUrl:local('iccs/')});
    const loaded=await documentTask.promise;
    if(version!==serial || !dialog.open)return;
    pdf=loaded;
    prev.hidden=next.hidden=pdf.numPages<2;
    await draw(1,version);
  }
  return {
    open({link,title,filename}){
      if(dialog.open && opener===link)return;
      this.close();
      opener=link;
      const heading=find('#reader-title'),download=find('.reader-download');
      heading.textContent=heading.title=title;
      find('.reader-original').href=download.href=link.href;
      download.download=filename;
      const isResume=link.matches('.resume-view');
      download.toggleAttribute('data-resume-download',isResume);
      download.title=isResume?'Download resume':'Download PDF';
      download.setAttribute('aria-label',download.title);
      prev.hidden=next.hidden=true;
      counter.textContent='';
      paper.setAttribute('aria-busy','true');
      mode='reading';
      dialog.showModal();
      dialog.focus({preventScroll:true});
      layout(1,true);
      const version=++serial;
      load(version).catch(e=>fallback(e,version));
    },
    close(){
      if(!dialog.open)return;
      serial++;
      clearTimeout(paintTimer);
      renderTask?.cancel();
      documentTask?.destroy().catch(()=>{});
      documentTask=pdf=renderTask=null;
      activePage=null;
      exitFullscreen();
      dialog.close();
      sheet.replaceChildren();
      if(!opener.closest('[hidden]'))opener.focus({preventScroll:true});
      opener=null;
    }
  };
}
