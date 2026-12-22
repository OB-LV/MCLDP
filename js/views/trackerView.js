/**
 * Tracker View (`js/views/trackerView.js`) — MVC View for Tab 2 (Live Parcel Tracker)
 *
 * Pure DOM layer: renders quick-select parcel pills, state-driven step progress bar,
 * transition audit history, and decorated breakdown. Delegates user events to the Controller.
 */

import { formatMoney, formatDateTime, escapeHtml, renderDecoratorStackVisual } from './uiHelpers.js';

export class TrackerView {
  setSearchInput(value) {
    const input = document.getElementById('tracker-search-input');
    if (input) input.value = value || '';
  }

  render(parcels, activeParcel, selectedId) {
    this._renderPills(parcels, selectedId);

    const emptyCard = document.getElementById('tracker-empty-card');
    const detailGrid = document.getElementById('tracker-detail-grid');

    if (!activeParcel) {
      emptyCard.hidden = false;
      detailGrid.hidden = true;
      return;
    }

    emptyCard.hidden = true;
    detailGrid.hidden = false;

    document.getElementById('track-parcel-id').textContent = activeParcel.id;
    document.getElementById('track-route-title').textContent = `${activeParcel.sender} → ${activeParcel.receiver}`;
    document.getElementById('track-specs-line').textContent =
      `${activeParcel.constructor.name} · ${activeParcel.getSLA()} · ${activeParcel.weightKg} kg · ${activeParcel.distanceKm} km`;

    const badge = document.getElementById('track-state-badge');
    badge.textContent = `${activeParcel.state.getDisplayLabel()} (${activeParcel.state.constructor.name})`;
    badge.style.setProperty('--badge-accent', activeParcel.state.getBadgeColor());

    this._renderStepper(activeParcel);
    this._renderHistory(activeParcel);

    document.getElementById('track-formula').textContent = activeParcel.getFormulaSummary();
    document.getElementById('track-wrapper-signature').textContent = activeParcel.getEffectiveWrapperSignature();
    document.getElementById('track-decorator-stack').innerHTML = renderDecoratorStackVisual(
      activeParcel.getEffectiveWrapperStack()
    );
    document.getElementById('track-total-billed').textContent = formatMoney(activeParcel.getEffectiveTotalCost());
  }

  _renderPills(parcels, selectedId) {
    const pillsEl = document.getElementById('tracker-parcel-pills');
    if (parcels.length === 0) {
      pillsEl.innerHTML = `<span class="muted-line">No parcels in store. Book a shipment or click Reset Demo Data.</span>`;
      return;
    }

    pillsEl.innerHTML = parcels
      .map((p) => {
        const active = p.id.toUpperCase() === String(selectedId || '').toUpperCase();
        return `
          <button
            type="button"
            class="parcel-pill ${active ? 'active' : ''}"
            data-pill-id="${escapeHtml(p.id)}"
            style="--pill-accent: ${escapeHtml(p.state.getBadgeColor())}"
          >
            <span class="pill-dot"></span>
            <code>${escapeHtml(p.id)}</code>
            <span>${escapeHtml(p.state.getDisplayLabel())}</span>
          </button>
        `;
      })
      .join('');
  }

  _renderStepper(parcel) {
    const steps = parcel.getProgressSteps();
    const cancelledAlert = parcel.state.isCancelled()
      ? `
        <div class="cancelled-banner">
          <strong>Cancelled (${escapeHtml(parcel.state.constructor.name)})</strong>
          <span>This shipment was cancelled and cannot progress further.</span>
        </div>
      `
      : '';

    const glyphs = { complete: '✓', current: '●', cancelled: '✕', upcoming: '○' };

    document.getElementById('track-stepper-mount').innerHTML = `
      ${cancelledAlert}
      <div class="stepper-rail">
        ${steps
          .map(
            (step) => `
            <div class="step-node step-${step.visualState}">
              <div class="step-orb">${glyphs[step.visualState]}</div>
              <div class="step-info">
                <strong>${escapeHtml(step.label)}</strong>
                <code>${escapeHtml(step.stateClass)}</code>
                <small>${step.timestamp ? formatDateTime(step.timestamp) : 'Pending'}</small>
              </div>
            </div>
          `
          )
          .join('')}
      </div>
    `;
  }

  _renderHistory(parcel) {
    document.getElementById('track-history-list').innerHTML = [...parcel.history]
      .reverse()
      .map(
        (entry) => `
        <li class="timeline-row">
          <div class="timeline-header">
            <span>
              <strong>${escapeHtml(entry.displayLabel || entry.status)}</strong>
              <code>${escapeHtml(entry.stateClass || '')}</code>
            </span>
            <time>${formatDateTime(entry.timestamp)}</time>
          </div>
          <p>${escapeHtml(entry.note)}</p>
        </li>
      `
      )
      .join('');
  }

  bindEvents({ onSearchSubmit, onLiveSearch, onSelectPill, onCopyId }) {
    document.getElementById('tracker-search-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = document.getElementById('tracker-search-input').value.trim().toUpperCase();
      if (q) onSearchSubmit(q);
    });

    document.getElementById('tracker-search-input').addEventListener('input', (e) => {
      const q = e.target.value.trim().toUpperCase();
      if (q) onLiveSearch(q);
    });

    document.getElementById('tracker-parcel-pills').addEventListener('click', (e) => {
      const pill = e.target.closest('[data-pill-id]');
      if (pill) onSelectPill(pill.dataset.pillId);
    });

    document.getElementById('copy-parcel-id-btn').addEventListener('click', () => {
      const id = document.getElementById('track-parcel-id').textContent;
      if (id) onCopyId(id);
    });
  }
}
