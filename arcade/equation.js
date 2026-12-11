import {compileGuess,implicitCredit,familyCounts,makeBonusRound,isExactFit,bonusUnlocked,makeRound,evaluate,scoreRound,readScores,componentCredit,combinedAccuracy,hintForRound,equationHintForRound,applyHintPenalty} from './equation-engine.js?v=variety-1';
import {draw} from './equation-plot.js?v=variety-1';
const $=s=>document.querySelector(s),params=new URLSearchParams(location.search),difficulty=['easy','medium','hard'].includes(params.get('difficulty'))?params.get('difficulty'):'easy';
let round,index=0,guesses=[],results=[],start=0,ended=false,selected=-1,angle=-.65,tilt=.55,saved=false,hintUsed=false,bonus=false;
const familyCount=familyCounts[difficulty],families=Array.from({length:familyCount},(_,i)=>i);for(let i=families.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[families[i],families[j]]=[families[j],families[i]];}
const format=n=>Math.round(n).toLocaleString(),elapsed=()=>Math.max(0,(performance.now()-start)/1000);

$('#again').href='?difficulty='+difficulty+'&play=1';$('#prefix').textContent=difficulty==='hard'?'z =':'y =';$('#view-reset').hidden=difficulty!=='hard';if(difficulty==='hard')$('#notation').textContent='Use x and y for z = f(x,y), or a full equation with x, y, z, e.g. x^2+y^2+z^2=4. Functions: sin, cos, tan, abs, sqrt, cbrt, exp, ln, log10; constants pi, e. Angles are radians.';
function fitPlots(){
 const stage=$('.plot-stage'),w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
 const size=Math.max(0,Math.min(h,w));
 $('#graph').style.width=size+'px';$('#graph').style.height=size+'px';
}
$('#help-open').onclick=()=>$('#help').showModal();$('#help-close').onclick=()=>$('#help').close();
function render(){
 const guess=guesses[selected]?.fn;$('.workspace aside>.plot-heading .red').textContent=round.implicit||guess?.implicit?'Δ boundary distance':'Δ guess − target';fitPlots();draw($('#graph'),round,{guess,angle,tilt});
 for(const [i,card]of [...document.querySelectorAll('.guess-card')].entries()){
  draw(card.querySelector('.comparison'),round,{guess:guesses[i].fn,angle,tilt});
  draw(card.querySelector('.difference'),round,{guess:guesses[i].fn,difference:true,angle,tilt});
 }
 if(!$('#complete').hidden)for(const [i,card]of [...document.querySelectorAll('.round-summary')].entries()){
  const r=results[i];draw(card.querySelector('.comparison'),r.round,{guess:r.best.fn});draw(card.querySelector('.difference'),r.round,{guess:r.best.fn,difference:true});
 }
}
function begin(){round=bonus?makeBonusRound(difficulty):makeRound(difficulty,Math.random,families[index]);$('#prefix').hidden=!!round.implicit;$('#equation').placeholder=round.implicit?(round.dim===3?'x^2 + y^2 + z^2 = 4':'x^2 + y^2 = 4'):'Enter an equation';guesses=[];selected=-1;ended=false;hintUsed=false;$('#show-hint').disabled=false;$('#show-hint').innerHTML='Show hint <small>½ points</small>';$('#hint').textContent='';$('#clock').textContent='0:00';start=performance.now();angle=-.65;tilt=.55;$('#round-label').textContent=bonus?'BONUS':`0${index+1} / 03`;$('#round-result').textContent='';$('#target-label').textContent='';$('#domain').textContent=round.implicit?`x, y${round.dim===3?', z':''} ∈ [${round.domain.join(', ')}]`:`x ∈ [${round.domain.join(', ')}]`+(round.dim===3?` · y ∈ [${round.domain.join(', ')}]`:'');$('#interaction').textContent=round.dim===3?'Drag to rotate':'';$('#guesses').innerHTML='<div class="empty"><span>∅</span></div>';$('#equation').value='';$('#equation').disabled=false;$('#submit').disabled=false;$('#finish').disabled=true;$('#finish').textContent='Keep best & continue →';$('#remaining').textContent='5 guesses left';$('#error').textContent='';render();}
function addCard(g){if(guesses.length===1)$('#guesses').replaceChildren();const card=document.createElement('article');card.className='guess-card';card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-label',`Show guess ${guesses.length}: ${g.expression}`);const top=document.createElement('div');top.className='guess-top';const formula=document.createElement('span');formula.className='formula';formula.textContent=g.expression;const fit=document.createElement('span');fit.className='fit';fit.textContent=isExactFit(g)?'Exact':`${g.closeness.toFixed(1)}% fit`;top.append(formula,fit);const meta=document.createElement('div');meta.className='guess-meta';meta.textContent=`0${guesses.length}  /  RMS ${Number(g.rmse.toPrecision(3))} · algebraic credit ${format(g.components.points)} / 2,000 pts`;const pair=document.createElement('div');pair.className='graph-pair';for(const [cls,label]of [['comparison','Solid target and dotted guess'],['difference','Red difference']]){const canvas=document.createElement('canvas');canvas.className=cls;canvas.setAttribute('aria-label',`${label} for ${g.expression}`);pair.append(canvas);}const credit=document.createElement('div');credit.className='component-credit';credit.textContent=g.components.entries.filter(c=>c.matched).map(c=>`${c.label} +${format(c.points)}`).join(' · ')||'No component credit';card.append(top,meta,pair,credit);const idx=guesses.length-1;const select=()=>{selected=idx;for(const [i,c]of [...$('#guesses').children].entries()){c.classList.toggle('selected',i===idx);c.setAttribute('aria-pressed',String(i===idx));}render();};card.addEventListener('click',select);card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}});$('#guesses').append(card);select();$('#guesses').scrollTop=$('#guesses').scrollHeight;}
$('#guess-form').addEventListener('submit',e=>{e.preventDefault();if(ended)return;try{const expression=$('#equation').value.trim();if(!expression)throw Error('Enter an equation first.');const fn=compileGuess(expression,round),result=evaluate(round,fn);const components=result.geometric?implicitCredit(round,fn,result.error):componentCredit(round.fn,fn,round.dim,result.error);guesses.push({expression,fn,...result,components,structural:components.ratio});selected=guesses.length-1;addCard(guesses[selected]);$('#error').textContent='';$('#remaining').textContent=`${5-guesses.length} guesses left`;$('#finish').disabled=false;if(guesses.length===5||isExactFit(result))finish();else{$('#equation').focus({preventScroll:true});$('#equation').select();}}catch(err){$('#error').textContent=err.message;}});
function finish(){if(ended||!guesses.length)return;ended=true;const seconds=elapsed(),best=guesses.reduce((a,b)=>combinedAccuracy(a.error,a.structural)>combinedAccuracy(b.error,b.structural)?a:b),baseScore=scoreRound(best.error,guesses.length,seconds,best.structural),score=applyHintPenalty(baseScore,hintUsed);results.push({score,baseScore,seconds,closeness:best.closeness,round,best,guesses:[...guesses],hintUsed,bonus,exact:guesses.some(isExactFit)});$('#show-hint').disabled=true;$('#total').innerHTML=`${format(results.reduce((s,r)=>s+r.score,0))} <small>PTS</small>`;$('#round-result').textContent=round.implicit?round.expression:`${round.dim===3?'z':'y'} = ${round.expression}`;$('#target-label').textContent=`${format(score)} points · fit ${best.closeness.toFixed(1)}%`;$('#equation').disabled=true;$('#submit').disabled=true;$('#finish').textContent=bonus?'See total →':index===2?(bonusUnlocked(results)?'Bonus equation →':'See total →'):'Next equation →';$('#remaining').textContent=`${guesses.length} ${guesses.length===1?'guess':'guesses'} · ${Math.floor(seconds)}s`;}
$('#finish').addEventListener('click',()=>{if(!ended){finish();return;}if(!bonus&&index<2){index++;begin();$('#equation').focus({preventScroll:true});}else if(!bonus&&bonusUnlocked(results)){bonus=true;index=3;begin();$('#equation').focus({preventScroll:true});}else{ $('.workspace').hidden=true;$('#complete').hidden=false;document.body.classList.add('results-mode');$('#final-score').textContent=format(results.reduce((s,r)=>s+r.score,0));showSummary();$('#complete').scrollTop=0;$('#final-score').focus({preventScroll:true});}});

$('#show-hint').addEventListener('click',()=>{
 if(ended||hintUsed)return;hintUsed=true;const text=document.createElement('span'),formula=document.createElement('span');text.textContent=hintForRound(round);formula.className='hint-formula';formula.textContent=equationHintForRound(round);$('#hint').replaceChildren(text,formula);$('#show-hint').textContent='Hint shown · ½ points';$('#show-hint').disabled=true;
});
function showSummary(){
 const totalTime=results.reduce((s,r)=>s+r.seconds,0),count=results.reduce((s,r)=>s+r.guesses.length,0),hints=results.filter(r=>r.hintUsed).length;
 $('#session-summary').textContent=`${difficulty[0].toUpperCase()+difficulty.slice(1)} · ${count} guesses · ${Math.floor(totalTime/60)}m ${Math.floor(totalTime%60)}s · ${hints} ${hints===1?'hint':'hints'}${bonus?' · bonus round':''}`;
 $('#breakdown').replaceChildren(...results.map((r,i)=>{
  const card=document.createElement('article');card.className='round-summary'+(r.bonus?' bonus-summary':'');
  const heading=document.createElement('div');heading.className='summary-heading';heading.innerHTML=`<span>${r.bonus?'BONUS':'0'+(i+1)}</span><strong>${format(r.score)} <small>PTS</small></strong>`;
  const target=document.createElement('p');target.className='summary-equation';target.textContent=r.round.implicit?r.round.expression:`${r.round.dim===3?'z':'y'} = ${r.round.expression}`;
  const best=document.createElement('p');best.className='summary-best';best.textContent=`Best guess: ${r.best.expression}`;
  const stats=document.createElement('p');stats.className='summary-stats';stats.textContent=`${r.best.closeness.toFixed(1)}% fit · ${format(r.best.components.points)} / 2,000 algebraic pts · ${r.guesses.length} ${r.guesses.length===1?'guess':'guesses'} · ${Math.floor(r.seconds)}s`;
  const penalty=document.createElement('p');penalty.className='summary-penalty';penalty.textContent=r.hintUsed?`Hint used · ${format(r.baseScore)} × ½ = ${format(r.score)}`:'No hint';
  const pair=document.createElement('div');pair.className='graph-pair';for(const [cls,label]of [['comparison','Solid target and dotted best guess'],['difference','Red difference for best guess']]){const canvas=document.createElement('canvas');canvas.className=cls;canvas.setAttribute('aria-label',`Round ${i+1}: ${label}`);pair.append(canvas);}
  const history=document.createElement('details'),toggle=document.createElement('summary');toggle.textContent='Guess history';history.append(toggle);const list=document.createElement('ol');
  for(const g of r.guesses){const li=document.createElement('li');li.textContent=`${g.expression} · ${g.closeness.toFixed(1)}% fit · ${format(g.components.points)} algebraic pts${g===r.best?' · best':''}`;list.append(li);}history.append(list);
  const credit=document.createElement('p');credit.className='component-credit';credit.textContent=r.best.components.entries.map(c=>`${c.label} ${c.matched?'+':''}${format(c.points)}`).join(' · ');card.append(heading,target,best,stats,credit,penalty,pair,history);return card;
 }));render();
}
// A score or help dialog covers the graph. Keep that time off the round clock.
let coveredAt=null;
function updateClock(){
 const covered=document.hidden||$('#help').open||$('#scores').open;
 if(covered&&coveredAt===null)coveredAt=performance.now();
 if(!covered&&coveredAt!==null){start+=performance.now()-coveredAt;coveredAt=null;}
}
for(const modal of [$('#help'),$('#scores')]){
 new MutationObserver(updateClock).observe(modal,{attributeFilter:['open']});
}
document.addEventListener('visibilitychange',updateClock);
setInterval(()=>{if(!ended&&start&&coveredAt===null){const s=Math.floor(elapsed());$('#clock').textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;}},250);
function showBoard(mode){
 let rows=[];
 try{rows=readScores(localStorage).filter(s=>s.difficulty===mode).slice(0,10);}catch{}
 $('#scores-mode').value=mode;
 $('#score-list').replaceChildren(...rows.map(s=>{const li=document.createElement('li');li.textContent=`${s.initials} — ${format(s.score)}`;return li;}));if(!rows.length){const li=document.createElement('li');li.textContent='No scores yet.';$('#score-list').append(li);}}
$('#scores-mode').onchange=e=>showBoard(e.target.value);
function scores(){showBoard(difficulty);$('#scores').showModal();}
$('#scores-open').onclick=scores;$('#scores-close').onclick=()=>$('#scores').close();$('#initials').oninput=e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,3);};
$('#save-form').onsubmit=e=>{e.preventDefault();if(saved||$('#complete').hidden)return;const initials=$('#initials').value.trim().toUpperCase();if(!/^[A-Z]{3}$/.test(initials))return;try{const rows=readScores(localStorage);rows.push({initials,difficulty,score:results.reduce((s,r)=>s+r.score,0)});const kept=['easy','medium','hard'].flatMap(mode=>rows.filter(s=>s.difficulty===mode).sort((a,b)=>b.score-a.score).slice(0,10));localStorage.setItem('equation-scores-v1',JSON.stringify(kept));saved=true;$('#save-form').hidden=true;$('#save-status').textContent='Score saved.';scores();}catch{$('#save-status').textContent='Storage unavailable. Your score is shown above.';}};
let drag=null;$('#graph').addEventListener('pointerdown',e=>{if(round.dim!==3)return;drag={x:e.clientX,y:e.clientY};$('#graph').setPointerCapture(e.pointerId);});$('#graph').addEventListener('pointermove',e=>{if(!drag)return;angle+=(e.clientX-drag.x)*.01;tilt=Math.max(.15,Math.min(1.25,tilt+(e.clientY-drag.y)*.006));drag={x:e.clientX,y:e.clientY};render();});for(const event of ['pointerup','pointercancel','lostpointercapture'])$('#graph').addEventListener(event,()=>drag=null);$('#view-reset').onclick=()=>{angle=-.65;tilt=.55;render();};$('#graph').tabIndex=0;$('#graph').addEventListener('keydown',e=>{if(round.dim!==3||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();angle+=e.key==='ArrowLeft'?-.1:e.key==='ArrowRight'?.1:0;tilt=Math.max(.15,Math.min(1.25,tilt+(e.key==='ArrowUp'?.1:e.key==='ArrowDown'?-.1:0)));render();});const resize=new ResizeObserver(render);resize.observe($('.plot-stage'));resize.observe($('#breakdown'));
$('#equation').addEventListener('input',()=>$('#prefix').hidden=!!round.implicit||$('#equation').value.includes('='));
begin();if(params.has('scores'))scores();
