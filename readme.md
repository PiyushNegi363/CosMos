# CosMos — Astronomical Almanac & Interactive 3D Orrery

A static web application pairing interactive Three.js planetary and astrophysics visualizations with live orbital telemetry, spaceflight chronology, cosmic scale plates, and Vedic cosmological timescales.

## Modules

| Module | File | Description |
|---|---|---|
| Entry | `apps/web/index.html` | Instant redirect to `homepage/main.html` |
| Main Hub | `apps/web/homepage/main.html` | Hero 3D Solar System, formation chronology, 4×2 planetary plates, Bento directory |
| Telemetry | `apps/web/homepage/dashboard.html` | NASA APOD (with Image Library & archive fallback), live ISS coordinates, Voyager status |
| Deep Space | `apps/web/homepage/deepspace.html` | Interactive 3D Black Hole, Emission Nebula, and Millisecond Pulsar |
| Missions | `apps/web/homepage/missions.html` | Spaceflight chronology (1969–2026) from Apollo 11 to Artemis II & Rubin Observatory |
| Exoplanets | `apps/web/homepage/exoplanets.html` | ~6,500 confirmed exoplanets archive & benchmark worlds (`55 Cancri e`, `Gliese 436 b`, `TrES-2b`) |
| Cosmic Scale | `apps/web/homepage/scale.html` | Five orders of magnitude from Earth to the Observable Universe |
| Future Concepts | `apps/web/homepage/future.html` | 2026 architecture shifts + interactive 3D Martian dome, generation ship, and Dyson swarm |
| Vedic Cosmology | `apps/web/homepage/hindu.html` | Cyclical Yugas, Brahmanda 14 Lokas, and Siddhantic astronomy |
| Knowledge Check | `apps/web/homepage/quiz.html` | Eight-question assessment on astrophysics and 2026 milestones |
| 3D Orrery & Planets | `apps/web/system/solar.html` | Full-viewport 3D Solar System and individual planet inspection scenes (`mercury.html`–`neptune.html`) |

## Local Development

```bash
npm install
npm run dev
```

Serves `apps/web/` locally via `npx serve .` (typically `http://localhost:3000`).

## Netlify Deployment

Configured via root [netlify.toml](netlify.toml):
- `base = "apps/web"`
- `publish = "."`
- `command = ""` (zero-build static deploy)
- Includes root `/` -> `/homepage/main.html` redirect, security headers (`X-Frame-Options = "SAMEORIGIN"` for the hero iframe), and cache headers for static assets.

## Project Structure

```text
CosMos/
├── netlify.toml
├── package.json
├── readme.md
└── apps/
    └── web/
        ├── index.html
        ├── 404.html
        ├── assets/
        │   └── js/           # components.js, modelViewer.js, seo.js
        ├── homepage/         # Almanac pages, CSS, 3D scene scripts, image/
        └── system/           # solar.html, solar.js, planetHud.js, planet views
```
