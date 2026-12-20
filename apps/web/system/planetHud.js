(function initPlanetHudToggle() {
  const uiPanel = document.getElementById('ui-panel');
  if (!uiPanel) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'hud-mobile-toggle';
  btn.textContent = 'Hide HUD';
  btn.setAttribute('aria-label', 'Toggle Planet HUD');

  btn.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('hud-collapsed');
    btn.textContent = collapsed ? 'Show HUD' : 'Hide HUD';
  });

  document.body.appendChild(btn);
})();
