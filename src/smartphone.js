/**
 * GTA VI INTERACTIVE IMPERIAL SMARTPHONE (Toggle with [P])
 * Non-blocking bottom-right smartphone overlay with 4 live apps:
 *  1. SW7Gram — Live viral social media feed reacting to your stunts, crashes, chases & landmarks!
 *  2. Contacts — Instant mission launch & Black Cab dispatch
 *  3. Garage — Summon any London vehicle straight to your location
 *  4. World / GPS — Set custom GPS route waypoints, toggle Live Day-Night Cycle & Weather!
 */

import { CAMPAIGN_MISSIONS } from './missions.js';

const STARTER_POSTS = [
  {
    handle: '@ImperialMemeSoc',
    text: "Someone just parked a V12 GT right on Queen's Lawn outside Sherfield Building 💀🔥 #ImperialCollege #SW7",
    likes: 1284,
    time: '2m ago',
  },
  {
    handle: '@SouthKenSpotter',
    text: "Blue Whale skeleton inside Natural History Museum Hintze Hall is OPEN today — plus South Ken Customs just opened off Exhibition Rd! 🐋🔧",
    likes: 842,
    time: '5m ago',
  },
];

export class ImperialSmartphone {
  constructor(manifest, callbacks) {
    this.manifest = manifest;
    this.cb = callbacks;
    this.isOpen = false;
    this.activeTab = 'feed';
    this.posts = [...STARTER_POSTS];
    this.unreadCount = 0;
    this.gpsWaypoint = null;

    this.panelEl = document.getElementById('smartphone-panel');
    this.clockEl = document.getElementById('phone-clock');
    this.bodyEl = document.getElementById('phone-body');
    this.toastEl = document.getElementById('phone-toast');
    this.toastTimer = 0;

    this._bindTabs();
    this._renderTab();
  }

  _bindTabs() {
    if (!this.panelEl) return;
    this.panelEl.querySelectorAll('.phone-tab').forEach((btn) => {
      btn.onclick = () => {
        this.activeTab = btn.dataset.tab;
        if (this.activeTab === 'feed') this.unreadCount = 0;
        this.panelEl.querySelectorAll('.phone-tab').forEach((b) => b.classList.toggle('active', b === btn));
        this._renderTab();
      };
    });
    const closeBtn = document.getElementById('btn-phone-close');
    if (closeBtn) closeBtn.onclick = () => this.setOpen(false);
  }

  toggle() {
    this.setOpen(!this.isOpen);
    return this.isOpen;
  }

  setOpen(open) {
    this.isOpen = open;
    if (!this.panelEl) return;
    this.panelEl.classList.toggle('hidden', !open);
    if (open) {
      if (this.activeTab === 'feed') this.unreadCount = 0;
      this._renderTab();
    }
  }

  /** Push a live viral post onto SW7Gram and flash a sleek notification pill! */
  pushViralPost(handle, text, likes = 350) {
    this.posts.unshift({ handle, text, likes, time: 'Just now' });
    if (this.posts.length > 18) this.posts.pop();
    if (!this.isOpen || this.activeTab !== 'feed') {
      this.unreadCount++;
      this._showToast(`${handle}: ${text.slice(0, 62)}${text.length > 62 ? '…' : ''}`);
    } else {
      this._renderTab();
    }
  }

  _showToast(msg) {
    if (!this.toastEl) return;
    this.toastEl.textContent = `📱 SW7Gram • ${msg}  [P]`;
    this.toastEl.classList.remove('hidden');
    this.toastTimer = 4.6;
  }

  update(dt, clockLabel) {
    if (this.clockEl) this.clockEl.textContent = clockLabel.split(' ')[0] || '19:45';
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0 && this.toastEl) this.toastEl.classList.add('hidden');
    }
  }

  _renderTab() {
    if (!this.bodyEl) return;
    this.bodyEl.innerHTML = '';

    if (this.activeTab === 'feed') {
      const hdr = document.createElement('div');
      hdr.className = 'phone-section-hdr';
      hdr.textContent = 'SW7GRAM LIVE — SOUTH KENSINGTON TRENDING';
      this.bodyEl.appendChild(hdr);

      for (const p of this.posts) {
        const card = document.createElement('div');
        card.className = 'viral-card';
        card.innerHTML = `
          <div class="viral-top"><span class="viral-handle">${p.handle}</span><span class="viral-time">${p.time}</span></div>
          <div class="viral-text">${p.text}</div>
          <div class="viral-likes">❤ ${p.likes.toLocaleString()} &nbsp;&bull;&nbsp; 💬 ${Math.floor(p.likes * 0.08)}</div>
        `;
        this.bodyEl.appendChild(card);
      }
    } else if (this.activeTab === 'contacts') {
      const hdr = document.createElement('div');
      hdr.className = 'phone-section-hdr';
      hdr.textContent = 'ALBERTOPOLIS CONTACTS & JOBS';
      this.bodyEl.appendChild(hdr);

      for (const m of CAMPAIGN_MISSIONS) {
        const btn = document.createElement('button');
        btn.className = 'phone-action-btn';
        btn.innerHTML = `<div><b>${m.id}. ${m.title}</b><div class="sub">${m.subtitle}</div></div><span class="badge">£${m.reward}</span>`;
        btn.onclick = () => { this.cb.onStartMission(m.id); this.setOpen(false); };
        this.bodyEl.appendChild(btn);
      }

      const cabBtn = document.createElement('button');
      cabBtn.className = 'phone-action-btn accent';
      cabBtn.innerHTML = `<div><b>Black Cab Dispatch</b><div class="sub">Pick up a South Kensington fare</div></div><span class="badge">TAXI</span>`;
      cabBtn.onclick = () => { this.cb.onTaxiJob(); this.setOpen(false); };
      this.bodyEl.appendChild(cabBtn);
    } else if (this.activeTab === 'garage') {
      const hdr = document.createElement('div');
      hdr.className = 'phone-section-hdr';
      hdr.textContent = 'INSTANT VEHICLE DELIVERY';
      this.bodyEl.appendChild(hdr);

      const fleet = [
        { type: 'supercar', name: 'Imperial V12 GT', sub: '145 MPH Flagship Supercar', color: '#003e74' },
        { type: 'motorbike', name: 'SW7 Ducati Superbike', sub: '144 MPH Leaning Street Superbike', color: '#dc2626' },
        { type: 'fly_heli', name: 'Imperial EC135 Helicopter', sub: 'Flyable Chopper (Space=Up, Ctrl=Down)', color: '#1d4ed8' },
        { type: 'santander_bike', name: 'Santander Cycle (Boris Bike)', sub: 'Classic Red London Rental Bike', color: '#dc2626' },
        { type: 'coupe', name: 'Pfister Comet SW7', sub: 'Rear-Wheel Drift Street Racer', color: '#b91c1c' },
        { type: 'suv', name: 'Kensington Range SUV', sub: 'Heavy Ramming Luxury 4x4', color: '#141923' },
        { type: 'police', name: 'Met Police ARV', sub: 'Siren + Interceptor Spec', color: null },
        { type: 'taxi', name: 'LEVC London Black Cab', sub: 'Tight Turning Circle Hackney', color: '#111216' },
        { type: 'bus', name: 'TfL Route 70 Double-Decker', sub: '6.8-Tonne Unstoppable Battering Ram', color: '#c81018' },
      ];
      // Show player's permanently saved custom-tuned vehicles first!
      const saved = this.cb.getSavedGarage ? this.cb.getSavedGarage() : [];
      if (saved.length > 0) {
        const sHdr = document.createElement('div');
        sHdr.className = 'phone-section-hdr';
        sHdr.textContent = '★ YOUR SAVED CUSTOM VAULT CARS';
        this.bodyEl.appendChild(sHdr);
        for (const sc of saved) {
          const btn = document.createElement('button');
          btn.className = 'phone-action-btn accent';
          const mods = [sc.turbo && 'Turbo', sc.armour && 'Armour', sc.bulletproof && 'BP Tyres', sc.neonColor && 'Neon'].filter(Boolean).join(' · ') || 'Custom Paint';
          btn.innerHTML = `<div><b>★ ${sc.label}</b><div class="sub">${mods}</div></div><span class="badge">DELIVER</span>`;
          btn.onclick = () => { this.cb.onSummonCustom(sc); this.setOpen(false); };
          this.bodyEl.appendChild(btn);
        }
      }
      for (const car of fleet) {
        const btn = document.createElement('button');
        btn.className = 'phone-action-btn';
        btn.innerHTML = `<div><b>${car.name}</b><div class="sub">${car.sub}</div></div><span class="badge">SUMMON</span>`;
        btn.onclick = () => { this.cb.onSummonVehicle(car.type, car.color, car.name); this.setOpen(false); };
        this.bodyEl.appendChild(btn);
      }
    } else if (this.activeTab === 'estate') {
      const hdr = document.createElement('div');
      hdr.className = 'phone-section-hdr';
      hdr.textContent = 'SOUTH KENSINGTON REAL ESTATE (PASSIVE £)';
      this.bodyEl.appendChild(hdr);

      const owned = this.cb.getOwnedProperties ? this.cb.getOwnedProperties() : new Set();
      for (const prop of this.manifest.properties || []) {
        const isOwned = owned.has(prop.id);
        const btn = document.createElement('button');
        btn.className = `phone-action-btn${isOwned ? ' accent' : ''}`;
        btn.innerHTML = `<div><b>${isOwned ? '✓ ' : ''}${prop.name}</b><div class="sub">${prop.desc}</div></div><span class="badge">${isOwned ? '+£' + prop.income : '£' + prop.price.toLocaleString()}</span>`;
        btn.onclick = () => {
          if (isOwned) { this.cb.onFastTravel({ name: prop.name, pos: prop.pos, desc: 'Arrived at your property!' }); this.setOpen(false); }
          else { this.cb.onBuyProperty(prop.id); this._renderTab(); }
        };
        this.bodyEl.appendChild(btn);
      }

      const wHdr = document.createElement('div');
      wHdr.className = 'phone-section-hdr';
      wHdr.style.marginTop = '10px';
      wHdr.textContent = 'CHARACTER WARDROBE & OUTFITS';
      this.bodyEl.appendChild(wHdr);
      const outfits = [
        { id: 'imperial', name: 'Imperial Navy Jacket', sub: 'Classic South Ken protagonist look' },
        { id: 'savile_row', name: 'Savile Row Bespoke Suit', sub: 'Charcoal Mayfair tailored suit' },
        { id: 'stig_racer', name: 'Stig White Racing Suit', sub: 'White racing overalls & helmet' },
        { id: 'tactical', name: 'SW7 Tactical Heist Gear', sub: 'Matte black ops suit & helmet' },
      ];
      for (const o of outfits) {
        const btn = document.createElement('button');
        btn.className = 'phone-action-btn';
        btn.innerHTML = `<div><b>${o.name}</b><div class="sub">${o.sub}</div></div><span class="badge">WEAR</span>`;
        btn.onclick = () => { this.cb.onSelectOutfit(o.id, o.name); };
        this.bodyEl.appendChild(btn);
      }
    } else if (this.activeTab === 'world') {
      const hdr = document.createElement('div');
      hdr.className = 'phone-section-hdr';
      hdr.textContent = 'SKY, WEATHER & GPS WAYPOINTS';
      this.bodyEl.appendChild(hdr);

      const cycBtn = document.createElement('button');
      cycBtn.className = 'phone-action-btn accent';
      cycBtn.innerHTML = `<div><b>Toggle Live Day-Night Cycle [C]</b><div class="sub">Continuous real-time London sunrise to night</div></div><span class="badge">LIVE</span>`;
      cycBtn.onclick = () => { this.cb.onToggleCycle(); };
      this.bodyEl.appendChild(cycBtn);

      const wRow = document.createElement('div');
      wRow.className = 'phone-chip-grid';
      for (const [key, label] of [['sunset', 'Golden Hour'], ['day', 'Daylight'], ['rain_night', 'Storm Night'], ['morning', 'Dawn']]) {
        const b = document.createElement('button');
        b.className = 'phone-chip';
        b.textContent = label;
        b.onclick = () => this.cb.onWeather(key);
        wRow.appendChild(b);
      }
      this.bodyEl.appendChild(wRow);

      const gpsHdr = document.createElement('div');
      gpsHdr.className = 'phone-section-hdr';
      gpsHdr.style.marginTop = '10px';
      gpsHdr.textContent = 'SET GPS ROUTE / FAST TRAVEL';
      this.bodyEl.appendChild(gpsHdr);

      if (this.gpsWaypoint) {
        const clr = document.createElement('button');
        clr.className = 'phone-action-btn';
        clr.innerHTML = `<div><b>Clear Active GPS Waypoint</b><div class="sub">Currently routing to ${this.gpsWaypoint.name}</div></div><span class="badge">CLEAR</span>`;
        clr.onclick = () => { this.gpsWaypoint = null; this._renderTab(); };
        this.bodyEl.appendChild(clr);
      }

      for (const lm of this.manifest.landmarks || []) {
        const row = document.createElement('div');
        row.className = 'phone-gps-row';
        row.innerHTML = `<span class="gps-name">${lm.name}</span>`;
        const bGps = document.createElement('button');
        bGps.textContent = 'GPS';
        bGps.onclick = () => {
          this.gpsWaypoint = { name: lm.name, x: lm.pos[0], z: lm.pos[2] };
          this.cb.onSetWaypoint(this.gpsWaypoint);
          this._renderTab();
        };
        const bGo = document.createElement('button');
        bGo.textContent = 'GO';
        bGo.className = 'go';
        bGo.onclick = () => { this.cb.onFastTravel(lm); this.setOpen(false); };
        row.append(bGps, bGo);
        this.bodyEl.appendChild(row);
      }
    }
  }
}
