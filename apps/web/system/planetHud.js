(function initPlanetHud() {
  const WORLDS = [
    { slug: 'mercury', name: 'Mercury' },
    { slug: 'venus', name: 'Venus' },
    { slug: 'earth', name: 'Earth' },
    { slug: 'mars', name: 'Mars' },
    { slug: 'jupiter', name: 'Jupiter' },
    { slug: 'saturn', name: 'Saturn' },
    { slug: 'uranus', name: 'Uranus' },
    { slug: 'neptune', name: 'Neptune' }
  ];

  const uiPanel = document.getElementById('ui-panel');
  const exitBtn = document.querySelector('.exit-btn');

  // Identify current planet from path (supports both .html and clean URLs) or UI heading
  const pathSlug = (window.location.pathname.split('/').pop() || '').replace(/\.html$/i, '').toLowerCase();
  const headingText = (uiPanel?.querySelector('h2')?.textContent || '').trim().toLowerCase();
  const idx = WORLDS.findIndex((w) => w.slug === pathSlug || headingText.includes(w.slug));

  if (exitBtn) {
    const rail = document.createElement('nav');
    rail.className = 'hud-top-rail';
    rail.setAttribute('aria-label', 'Solar navigation');
    exitBtn.parentNode.insertBefore(rail, exitBtn);
    rail.appendChild(exitBtn);

    const worldsLink = document.createElement('a');
    worldsLink.href = '../homepage/main.html#planet-slider';
    worldsLink.className = 'hud-rail-link';
    worldsLink.textContent = 'Eight Worlds';
    rail.appendChild(worldsLink);

    const orreryLink = document.createElement('a');
    const worldSlug = idx >= 0 ? WORLDS[idx].slug : '';
    orreryLink.href = worldSlug ? `solar.html?focus=${worldSlug}#${worldSlug}` : 'solar.html';
    orreryLink.className = 'hud-rail-link hud-rail-accent';
    orreryLink.textContent = '3D Orrery ↗';
    rail.appendChild(orreryLink);
  }

  if (!uiPanel) return;

  if (idx >= 0) {
    const prev = WORLDS[(idx - 1 + WORLDS.length) % WORLDS.length];
    const next = WORLDS[(idx + 1) % WORLDS.length];

    const stepper = document.createElement('div');
    stepper.className = 'planet-stepper';

    const prevLink = document.createElement('a');
    prevLink.href = `${prev.slug}.html`;
    prevLink.className = 'stepper-link';
    prevLink.textContent = `← ${prev.name}`;

    const nextLink = document.createElement('a');
    nextLink.href = `${next.slug}.html`;
    nextLink.className = 'stepper-link';
    nextLink.textContent = `${next.name} →`;

    stepper.append(prevLink, nextLink);
    uiPanel.appendChild(stepper);
  }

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
