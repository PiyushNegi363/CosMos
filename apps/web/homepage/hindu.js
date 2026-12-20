// 14 Lokas Data
const lokas = [
  { name: "Satya Loka", level: "Higher Realm (Brahma)", type: "upper" },
  { name: "Tapa Loka", level: "Higher Realm", type: "upper" },
  { name: "Jana Loka", level: "Higher Realm", type: "upper" },
  { name: "Mahar Loka", level: "Higher Realm", type: "upper" },
  { name: "Svar Loka", level: "Higher Realm", type: "upper" },
  { name: "Bhuvar Loka", level: "Higher Realm", type: "upper" },
  { name: "Bhur Loka", level: "Earth Plane", type: "upper" },
  { name: "Atala", level: "Lower Realm", type: "lower" },
  { name: "Vitala", level: "Lower Realm", type: "lower" },
  { name: "Sutala", level: "Lower Realm", type: "lower" },
  { name: "Talatala", level: "Lower Realm", type: "lower" },
  { name: "Mahatala", level: "Lower Realm", type: "lower" },
  { name: "Rasatala", level: "Lower Realm", type: "lower" },
  { name: "Patala", level: "Lowest Realm", type: "lower" }
];

function populateLokas() {
  const stack = document.getElementById('lokaStack');
  if (!stack) return;

  lokas.forEach((loka) => {
    const item = document.createElement('div');
    item.className = `loka-item ${loka.type}`;
    item.innerHTML = `
      <span class="loka-name">${loka.name}</span>
      <span class="loka-level">${loka.level}</span>
    `;
    stack.appendChild(item);
  });
}

function updateCosmicDashboard() {
  const currentYear = new Date().getFullYear();
  const kaliYugaStart = -3101;
  const kaliDuration = 432000;

  const elapsedInKali = currentYear - kaliYugaStart;
  const kaliProgress = (elapsedInKali / kaliDuration) * 100;

  const kaliVal = document.getElementById('kaliProgressVal');
  const kaliFill = document.getElementById('kaliProgressFill');
  const ageVal = document.getElementById('cosmicAge');

  if (kaliVal) kaliVal.innerText = kaliProgress.toFixed(3) + "%";
  if (kaliFill) kaliFill.style.width = kaliProgress + "%";

  if (ageVal) {
    const creationStart = 1972949126;
    ageVal.innerText = (creationStart / 1e9).toFixed(3) + "B yrs";
  }
}

function initVisualizations() {
  populateLokas();
  updateCosmicDashboard();

  const wheel = document.getElementById('yugaWheel');
  if (wheel) {
    const labels = [
      { name: 'Satya', angle: 72 },
      { name: 'Treta', angle: 198 },
      { name: 'Dvapara', angle: 288 },
      { name: 'Kali', angle: 342 }
    ];

    const center = wheel.clientWidth / 2 || 130;
    const rad = center * 0.84;
    labels.forEach((l) => {
      const span = document.createElement('span');
      span.className = 'wheel-label';
      span.innerText = l.name;
      if (l.name === 'Kali') span.style.color = '#f4f4f5';
      const x = center + rad * Math.cos((l.angle - 90) * Math.PI / 180);
      const y = center + rad * Math.sin((l.angle - 90) * Math.PI / 180);
      span.style.left = x + 'px';
      span.style.top = y + 'px';
      wheel.appendChild(span);
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initVisualizations);
} else {
  initVisualizations();
}

const universeTrigger = document.querySelector('.hindu-universe');
if (universeTrigger) {
  universeTrigger.addEventListener('click', (e) => {
    e.preventDefault();
    const img = universeTrigger.querySelector('img');
    const lb = document.createElement('div');
    lb.className = 'lightbox active';
    lb.innerHTML = `
      <div class="lightbox-content">
        <img src="${img.src}" alt="Cosmological Diagram">
        <button class="close-btn" aria-label="Close">&times;</button>
      </div>
    `;
    document.body.appendChild(lb);
    lb.querySelector('.close-btn').onclick = () => lb.remove();
    lb.onclick = (e) => { if (e.target === lb) lb.remove(); };
  });
}
