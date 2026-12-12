const portfolioLink = document.querySelector('.portfolio-return');
const returnHint = portfolioLink.querySelector('kbd');
const idleHint = returnHint.textContent;
const returnHoldDuration = 1000;
portfolioLink.title = 'Hold Escape for one second, then release to return to the portfolio';
portfolioLink.style.setProperty("--return-hold-duration", `${returnHoldDuration}ms`);
let returnTimer;
function cancelReturn() {
  if (returnTimer === undefined) return;
  clearTimeout(returnTimer);
  returnTimer = undefined;
  portfolioLink.classList.remove('holding', 'return-ready');
  returnHint.textContent = idleHint;
}
addEventListener('keydown', event => {
  if (event.code !== 'Escape') return;
  // Let Escape dismiss a native dialog without starting portfolio navigation.
  if (document.querySelector('dialog[open]')) return cancelReturn();
  event.preventDefault();
  if (event.repeat || returnTimer !== undefined) return;
  portfolioLink.classList.add('holding');
  returnTimer = setTimeout(() => {
    if (document.querySelector('dialog[open]')) return cancelReturn();
    portfolioLink.classList.add('return-ready');
    returnHint.textContent = 'Release Esc';
  }, returnHoldDuration);
});
addEventListener('keyup', event => {
  if (event.code !== 'Escape' || returnTimer === undefined) return;
  // Navigating while Escape is repeating can stop Safari loading the next page.
  const ready = portfolioLink.classList.contains('return-ready');
  cancelReturn();
  if (ready && !document.hidden && !document.querySelector('dialog[open]')) {
    location.assign(portfolioLink.href);
  }
});
addEventListener('blur', cancelReturn);
addEventListener('pagehide', cancelReturn);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelReturn();
});

// Tapping a card reveals the same overlay as hover and keyboard focus.
for(const card of document.querySelectorAll(".game-card"))card.addEventListener("click",event=>{if(!event.target.closest("a"))card.focus({preventScroll:true});});
