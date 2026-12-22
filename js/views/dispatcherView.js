/**
 * Dispatcher View (`js/views/dispatcherView.js`) — MVC View for Tab 3 (Dispatcher Dashboard)
 *
 * Pure DOM layer: renders KPI metrics and polymorphic parcel cards driven by
 * `parcel.state.getAllowedActions()`. Never mutates models directly.
 */

import { formatMoney, escapeHtml } from './uiHelpers.js';

export class DispatcherView {
  render(allParcels, filteredParcels) {
    this._renderKpis(allParcels);
    this._renderCards(filteredParcels);
  }

  setFilterUI(activeStateFilter, searchText = '') {
    document.querySelectorAll('.state-filter-pill').forEach((pill) => {
      pill.classList.toggle('active', pill.dataset.stateFilter === activeStateFilter);
    });
    const searchInput = document.getElementById('dispatcher-search');
    if (searchInput && searchText !== null) {
      searchInput.value = searchText;
    }
  }

  _renderKpis(parcels) {
    const total = parcels.length;
    const active = parcels.filter((p) => !p.state.isDelivered() && !p.state.isCancelled()).length;
    const delivered = parcels.filter((p) => p.state.isDelivered()).length;
    const revenue = parcels
      .filter((p) => !p.state.isCancelled())
      .reduce((sum, p) => sum + p.getEffectiveTotalCost(), 0);

    document.getElementById('kpi-total').textContent = String(total);
    document.getElementById('kpi-active').textContent = String(active);
    document.getElementById('kpi-delivered').textContent = String(delivered);
    document.getElementById('kpi-revenue').textContent = formatMoney(revenue);
  }

  _renderCards(filtered) {
    const grid = document.getElementById('dispatcher-cards-grid');
    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="empty-panel-msg">
          No parcels match this filter. Book a new shipment or click <strong>Reset Demo Data</strong> in the navbar.
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered
      .map((parcel) => {
        const allowedActions = parcel.state.getAllowedActions();
        const illegalProbe = parcel.state.getIllegalActionProbe();
        const badgeColor = parcel.state.getBadgeColor();

        const allowedButtonsHtml = allowedActions.length > 0
          ? allowedActions
              .map(
                (act) => `
                <button
                  type="button"
                  class="btn btn-sm btn-action-${escapeHtml(act.variant)}"
                  data-parcel-id="${escapeHtml(parcel.id)}"
                  data-parcel-action="${escapeHtml(act.action)}"
                  title="${escapeHtml(act.title)}"
                >
                  ${escapeHtml(act.label)}
                </button>
              `
              )
              .join('')
          : `<span class="terminal-pill">Terminal · ${escapeHtml(parcel.state.constructor.name)}</span>`;

        return `
          <article class="parcel-dispatch-card" style="--card-state-color: ${escapeHtml(badgeColor)}">
            <div class="dispatch-card-top">
              <div>
                <div class="dispatch-id-line">
                  <button
                    type="button"
                    class="id-jump-btn"
                    data-jump-track="${escapeHtml(parcel.id)}"
                    title="Inspect ${escapeHtml(parcel.id)} in Live Tracker"
                  >
                    ${escapeHtml(parcel.id)}
                  </button>
                  <code class="state-class-chip">${escapeHtml(parcel.constructor.name)}</code>
                  <code class="state-class-chip">${escapeHtml(parcel.state.constructor.name)}</code>
                </div>
                <div class="dispatch-route">${escapeHtml(parcel.sender)} → ${escapeHtml(parcel.receiver)}</div>
                <div class="dispatch-meta">
                  ${escapeHtml(parcel.getSLA())} · ${parcel.weightKg} kg · ${parcel.distanceKm} km ·
                  <code>${escapeHtml(parcel.getEffectiveWrapperSignature())}</code>
                </div>
              </div>

              <div class="dispatch-right-col">
                <span class="poly-state-badge" style="--badge-accent: ${escapeHtml(badgeColor)}">
                  ${escapeHtml(parcel.state.getDisplayLabel())}
                </span>
                <strong class="dispatch-price">${formatMoney(parcel.getEffectiveTotalCost())}</strong>
              </div>
            </div>

            <div class="dispatch-actions-bar">
              <div class="allowed-actions-group">
                ${allowedButtonsHtml}
              </div>
              <div class="utility-actions-group">
                <button
                  type="button"
                  class="btn btn-xs btn-illegal-probe"
                  data-parcel-id="${escapeHtml(parcel.id)}"
                  data-parcel-action="${escapeHtml(illegalProbe.action)}"
                  title="${escapeHtml(illegalProbe.description)}"
                >
                  ⚡ ${escapeHtml(illegalProbe.label)}
                </button>
                <button
                  type="button"
                  class="btn btn-xs btn-delete-parcel"
                  data-delete-parcel="${escapeHtml(parcel.id)}"
                  title="Delete parcel ${escapeHtml(parcel.id)}"
                >
                  Delete
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  bindEvents({ onFilterChange, onSearchChange, onParcelAction, onDeleteParcel, onInspectParcel }) {
    document.querySelectorAll('.state-filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        onFilterChange(pill.dataset.stateFilter);
      });
    });

    document.getElementById('dispatcher-search').addEventListener('input', (e) => {
      onSearchChange(e.target.value);
    });

    document.getElementById('dispatcher-cards-grid').addEventListener('click', (e) => {
      const jumpBtn = e.target.closest('[data-jump-track]');
      if (jumpBtn) {
        onInspectParcel(jumpBtn.dataset.jumpTrack);
        return;
      }

      const deleteBtn = e.target.closest('[data-delete-parcel]');
      if (deleteBtn) {
        onDeleteParcel(deleteBtn.dataset.deleteParcel);
        return;
      }

      const actionBtn = e.target.closest('[data-parcel-action]');
      if (actionBtn) {
        onParcelAction(actionBtn.dataset.parcelId, actionBtn.dataset.parcelAction);
      }
    });
  }
}
