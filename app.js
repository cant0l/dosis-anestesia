let drugs = [];
let activeClass = 'Todos';
let currentDrug = null;
let selectedBolusIdx = 0;
let selectedInfIdx = 0;

const el = (id) => document.getElementById(id);

const norm = (s = '') =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

const fmt = (n) => {
  if (!Number.isFinite(n)) return '—';
  if (n >= 100) return n.toFixed(0);
  if (n >= 10) return n.toFixed(1).replace(/\.0$/, '');
  return n.toFixed(2).replace(/\.?0+$/, '');
};

const rangeText = (lo, hi) => (lo === hi ? fmt(lo) : `${fmt(lo)}–${fmt(hi)}`);

function getWeight() {
  const w = parseFloat(el('weightInput').value);
  return Number.isFinite(w) && w > 0 ? w : 70;
}

function calcEntry(entry, weight, bolusMgMl, infMgMl) {
  let lo = entry.min;
  let hi = entry.max;
  let capped = false;
  let floorHit = false;

  if (entry.type === 'bolus_mg_kg') {
    lo *= weight;
    hi *= weight;
    if (entry.maxDose && hi > entry.maxDose) {
      hi = entry.maxDose;
      lo = Math.min(lo, entry.maxDose);
      capped = true;
    }
    if (entry.minDose && lo < entry.minDose) {
      lo = entry.minDose;
      hi = Math.max(hi, entry.minDose);
      floorHit = true;
    }
    const vol = bolusMgMl ? `${rangeText(lo / bolusMgMl, hi / bolusMgMl)} mL` : '';
    return { dose: `${rangeText(lo, hi)} mg`, vol, capped, floorHit };
  }

  if (entry.type === 'bolus_mcg_kg') {
    lo *= weight;
    hi *= weight;
    if (entry.maxDose && hi > entry.maxDose) {
      hi = entry.maxDose;
      lo = Math.min(lo, entry.maxDose);
      capped = true;
    }
    if (entry.minDose && lo < entry.minDose) {
      lo = entry.minDose;
      hi = Math.max(hi, entry.minDose);
      floorHit = true;
    }
    const vol = bolusMgMl ? `${rangeText((lo / 1000) / bolusMgMl, (hi / 1000) / bolusMgMl)} mL` : '';
    const mgHint = `(${rangeText(lo / 1000, hi / 1000)} mg)`;
    return { dose: `${rangeText(lo, hi)} mcg ${mgHint}`, vol, capped, floorHit };
  }

  if (entry.type === 'fixed_mg') {
    const vol = bolusMgMl ? `${rangeText(lo / bolusMgMl, hi / bolusMgMl)} mL` : '';
    return { dose: `${rangeText(lo, hi)} mg`, vol, capped, floorHit };
  }

  if (entry.type === 'fixed_mcg') {
    const vol = bolusMgMl ? `${rangeText((lo / 1000) / bolusMgMl, (hi / 1000) / bolusMgMl)} mL` : '';
    return { dose: `${rangeText(lo, hi)} mcg`, vol, capped, floorHit };
  }

  if (entry.type === 'inf_mcg_kg_min') {
    const mgHrLo = (lo * weight * 60) / 1000;
    const mgHrHi = (hi * weight * 60) / 1000;
    const rate = infMgMl ? `${rangeText(mgHrLo / infMgMl, mgHrHi / infMgMl)} mL/h` : '';
    return {
      dose: `${rangeText(mgHrLo, mgHrHi)} mg/h (${rangeText(lo * weight, hi * weight)} mcg/min)`,
      vol: rate ? `Bomba: ${rate}` : '',
      capped,
      floorHit
    };
  }

  if (entry.type === 'inf_mcg_kg_hr') {
    const mcgLo = lo * weight;
    const mcgHi = hi * weight;
    const rate = infMgMl ? `${rangeText((mcgLo / 1000) / infMgMl, (mcgHi / 1000) / infMgMl)} mL/h` : '';
    return {
      dose: `${rangeText(mcgLo, mcgHi)} mcg/h`,
      vol: rate ? `Bomba: ${rate}` : '',
      capped,
      floorHit
    };
  }

  return { dose: entry.text || 'Ver nota', vol: '', capped: false, floorHit: false };
}

function renderFilters() {
  const classes = ['Todos', ...new Set(drugs.map((d) => d.classShort))];
  el('classFilters').innerHTML = classes.map((c) => `
    <button type="button" class="chip ${c === activeClass ? 'active' : ''}" data-c="${esc(c)}">${esc(c)}</button>
  `).join('');

  el('classFilters').querySelectorAll('.chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeClass = btn.dataset.c;
      renderFilters();
      renderList();
    });
  });
}

function renderList() {
  const q = norm(el('searchInput').value.trim());
  const w = getWeight();
  const filtered = drugs.filter((d) => {
    if (activeClass !== 'Todos' && d.classShort !== activeClass) return false;
    if (!q) return true;
    const hay = norm(`${d.id} ${d.name} ${d.brand || ''} ${d.classShort} ${d.classFull} ${d.uses.join(' ')}`);
    return hay.includes(q);
  });

  el('resultCount').textContent = `${filtered.length} ${filtered.length === 1 ? 'fármaco' : 'fármacos'}`;

  if (!filtered.length) {
    el('drugList').innerHTML = `<p class="muted" style="text-align:center">Sin resultados.</p>`;
    return;
  }

  el('drugList').innerHTML = filtered.map((d) => {
    const first = d.dosing?.[0];
    const bConc = d.presentations?.[0]?.mgPerMl || null;
    const iConc = d.infusions?.[0]?.mgPerMl || null;
    const res = first ? calcEntry(first, w, bConc, iConc) : null;
    return `
      <button type="button" class="card" data-id="${esc(d.id)}">
        <div class="card-top">
          <h3>${esc(d.name)}</h3>
          <span class="card-tag">${esc(d.classShort)}</span>
        </div>
        <p class="card-meta">${esc(d.classFull)} · Rev. ${esc(d.lastReviewed || '—')}</p>
        ${res ? `<p class="card-preview"><strong>${esc(first.label)}:</strong> ${esc(res.dose)}${res.vol ? ' · ' + esc(res.vol) : ''}</p>` : ''}
      </button>
    `;
  }).join('');

  el('drugList').querySelectorAll('.card').forEach((card) => {
    card.addEventListener('click', () => {
      const drug = drugs.find((d) => d.id === card.dataset.id);
      if (drug) openDrug(drug);
    });
  });
}

function openDrug(drug) {
  currentDrug = drug;
  selectedBolusIdx = 0;
  selectedInfIdx = 0;
  el('modalTitle').textContent = drug.name;
  el('modalClass').textContent = `${drug.classFull}${drug.brand ? ' · ' + drug.brand : ''}${drug.source ? ' · ' + drug.source : ''}`;
  renderModalBody();
  if (!el('drugModal').open) el('drugModal').showModal();
}

function renderModalBody() {
  const d = currentDrug;
  if (!d) return;
  const w = getWeight();
  const bolusMgMl = d.presentations?.[selectedBolusIdx]?.mgPerMl || null;
  const infMgMl = d.infusions?.[selectedInfIdx]?.mgPerMl || null;

  const presSelect = d.presentations?.length
    ? `<div class="select-row">
         <label for="bolusConcSel">Presentación (bolos)</label>
         <select id="bolusConcSel">
           ${d.presentations.map((p, i) => `<option value="${i}" ${i === selectedBolusIdx ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
         </select>
       </div>`
    : '';

  const infSelect = d.infusions?.length
    ? `<div class="select-row">
         <label for="infConcSel">Dilución (infusión)</label>
         <select id="infConcSel">
           ${d.infusions.map((p, i) => `<option value="${i}" ${i === selectedInfIdx ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
         </select>
       </div>`
    : '';

  const dosesHtml = (d.dosing || []).map((item) => {
    const r = calcEntry(item, w, bolusMgMl, infMgMl);
    return `
      <div class="dose-item">
        <div class="dose-title">${esc(item.label)}</div>
        <div class="dose-formula">${esc(item.formulaText)}</div>
        <div class="dose-result">${esc(r.dose)}</div>
        ${r.vol ? `<div class="dose-vol">Vol. / Velocidad (presentación elegida): <strong>${esc(r.vol)}</strong></div>` : ''}
        ${r.capped ? `<div class="alert-box" style="margin-top:6px">Tope máximo aplicado (${esc(item.maxDose)} ${item.type.includes('mcg') ? 'mcg' : 'mg'}).</div>` : ''}
        ${r.floorHit ? `<div class="warn-box" style="margin-top:6px">Dosis mínima aplicada (${esc(item.minDose)} ${item.type.includes('mcg') ? 'mcg' : 'mg'}).</div>` : ''}
      </div>
    `;
  }).join('');

  el('modalBody').innerHTML = `
    <div class="block">
      <h4>Cálculo para ${fmt(w)} kg</h4>
      ${presSelect}
      ${infSelect}
      ${dosesHtml}
    </div>
    <div class="block">
      <h4>Farmacocinética</h4>
      <div class="pk-grid">
        <div class="pk-cell"><span>Inicio</span>${esc(d.pk.onset)}</div>
        <div class="pk-cell"><span>Pico</span>${esc(d.pk.peak)}</div>
        <div class="pk-cell"><span>Duración</span>${esc(d.pk.duration)}</div>
      </div>
      <p style="margin:8px 0 0;font-size:0.84rem;color:var(--muted)"><strong>Eliminación:</strong> ${esc(d.elimination)}</p>
      <p style="margin:4px 0 0;font-size:0.84rem;color:var(--muted)"><strong>Almacenamiento:</strong> ${esc(d.storage)}</p>
    </div>
    <div class="block">
      <h4>Usos principales</h4>
      <ul class="clean">${d.uses.map((u) => `<li>${esc(u)}</li>`).join('')}</ul>
    </div>
    <div class="block">
      <h4>Mecanismo y farmacología</h4>
      <p style="margin:0;font-size:0.88rem">${esc(d.pharmacology)}</p>
    </div>
    <div class="block">
      <h4>Precauciones, interacciones y antídoto</h4>
      <ul class="clean">${d.alerts.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
    </div>
  `;

  document.getElementById('bolusConcSel')?.addEventListener('change', (e) => {
    selectedBolusIdx = parseInt(e.target.value, 10) || 0;
    renderModalBody();
  });

  document.getElementById('infConcSel')?.addEventListener('change', (e) => {
    selectedInfIdx = parseInt(e.target.value, 10) || 0;
    renderModalBody();
  });
}

async function init() {
  try {
    const res = await fetch('./data/drugs.json');
    drugs = await res.json();
    renderFilters();
    renderList();
  } catch (err) {
    el('drugList').innerHTML = `<div class="alert-box">No se pudo cargar data/drugs.json. Asegúrate de abrir la app desde GitHub Pages o un servidor local (no directamente como file://).</div>`;
  }

  el('weightInput').addEventListener('input', () => {
    renderList();
    if (el('drugModal').open) renderModalBody();
  });

  document.querySelectorAll('.quick-weights button').forEach((b) => {
    b.addEventListener('click', () => {
      el('weightInput').value = b.dataset.w;
      renderList();
      if (el('drugModal').open) renderModalBody();
    });
  });

  el('searchInput').addEventListener('input', renderList);
  el('closeModal').addEventListener('click', () => el('drugModal').close());
  el('drugModal').addEventListener('click', (e) => {
    if (e.target === el('drugModal')) el('drugModal').close();
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  const updateNet = () => {
    el('offlineBadge').textContent = navigator.onLine ? 'Offline listo' : 'Modo sin red';
  };
  window.addEventListener('online', updateNet);
  window.addEventListener('offline', updateNet);
  updateNet();
}

init();
