# Grand Theft Imperial — South Kensington, London SW7

An open-world 3D sandbox set across **Imperial College London & South Kensington (SW7)**, built with **Blender 5.3** and **Three.js / WebGL2**, packaged for one-command **Docker** deployment.

## Highlights
- **Blender 5.3 South Kensington Open World:** Queen's Tower (87 m + 54 m Belfry BASE-Jump lift), Queen's Lawn, Sherfield, Library, City & Guilds (55 m Rooftop Helipad), Business School, Royal School of Mines, Beit Quad & Imperial Union Bar, enterable **Royal Albert Hall** arena (ribbed glass dome + 17-pipe gilded organ), **Hyde Park** & Albert Memorial, enterable **NHM Hintze Hall** (Hope the 25 m Blue Whale skeleton), Science Museum, V&A, **South Ken Customs Garage**, and **South Kensington Underground Tube Station** with a rideable Piccadilly Line train.
- **Full London Vehicle Fleet & Crash Physics:** Imperial V12 GT, Pfister Comet Coupe, LEVC Black Cab, Met Police ARV Interceptor, TfL Route 70 Double-Decker Bus, Range SUV, Logistics Van, Ducati Superbike, Santander Cycle, and Flyable EC135 Helicopter — featuring real-time vertex crumpling, breakaway hoods/doors/bumpers, shattered windshields, tyre blowouts, barrel rolls, and visible seated drivers through tinted glass.
- **GTA V / VI Gameplay Systems:** 7-mission campaign (*The Albertopolis Chronicles* + multi-stage *SW7 Vault Heist* finale), walk-up in-world mission rings, turn-by-turn A* GPS minimap routing, 5-star Met Police pursuit AI + dismounted SCO19 armed officers + NPAS helicopter + spike strips, slow-mo Weapon Wheel (`Carbine`, `Sticky C4`, `EMP Launcher`, melee), Interactive Imperial Smartphone (`SW7Gram`, Jobs, Garage, Estate, Wardrobe), South Ken Customs, Speed Traps & Drift Zones, Photo Mode, and Gamepad + Rumble support.
- **Next-Gen WebGL2 Rendering:** 4× MSAA Half-Float HDR bloom, 16× anisotropic filtering, 360° illuminated cityscape IBL reflections, GLSL 3D parallax window interiors, wet street puddle reflections with raindrop ripples, volumetric streetlamp mist halos, screen-space sun god-rays, and CAS sharpening.

## Quick Start with Docker

```bash
# Option 1: Docker Compose
docker compose up --build

# Option 2: Plain Docker
docker build -t grand-theft-imperial .
docker run -p 8080:8080 grand-theft-imperial
```

Open **http://localhost:8080** (health check at `http://localhost:8080/healthz`).
The container respects the `PORT` environment variable (`PORT=8080` by default) for direct deployment on Cloud Run, Railway, Render, Fly.io, or Kubernetes.

## Local Development

```bash
npm install
npm run dev
```

To regenerate the Blender 3D `.glb` assets (requires Blender 5.x):

```bash
npm run build:blender
```

## Controls
- **WASD / Arrows:** Move & Drive
- **F:** Enter / Carjack / Exit Vehicle / Board Tube Train
- **Space:** Drift / Jump / Deploy Parachute / Heli Climb
- **Shift:** Nitro Boost / Sprint
- **C:** Crouch (on foot) / Live 24h Day-Night Cycle (in car)
- **Z / 1–4 / Scroll:** Weapon Wheel (`Unarmed`, `SW7 Carbine`, `Sticky C4`, `EMP Launcher`)
- **LMB / B:** Fire or Punch / Detonate Sticky C4
- **Right-Click Drag:** Orbit Camera
- **P:** Imperial Smartphone (`SW7Gram`, Jobs, Garage, Estate, Wardrobe, GPS)
- **G:** Repair / Fresh Supercar | **V:** Camera / Cockpit | **T:** Weather | **R:** Radio | **N:** Mute | **K:** Photo Mode | **M:** Map, Missions & Camera Settings
