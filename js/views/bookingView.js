/**
 * Booking View (`js/views/bookingView.js`) — MVC View for Tab 1 (Customer Booking Portal)
 *
 * Pure DOM layer: renders tier options, decorator checkboxes, live quote & decorator stack,
 * form validation states, and booking confirmation banner. Delegates all user actions to the Controller.
 */

import { formatMoney, escapeHtml, renderDecoratorStackVisual } from './uiHelpers.js';

export class BookingView {
  renderTierOptions(parcelTypesCatalog) {
    const select = document.getElementById('delivery-tier');
    select.innerHTML = parcelTypesCatalog
      .map(
        (ParcelCls) => `
        <option value="${escapeHtml(ParcelCls.TYPE)}">
          ${escapeHtml(ParcelCls.LABEL)} (${escapeHtml(ParcelCls.PREFIX)}-xxxx) · ${escapeHtml(ParcelCls.SLA)}
        </option>
      `
      )
      .join('');
  }

  renderDecoratorOptions(decoratorCatalog) {
    const grid = document.getElementById('addon-checkbox-grid');
    grid.innerHTML = decoratorCatalog
      .map(
        (DecoratorCls) => `
        <label class="addon-card">
          <input type="checkbox" name="addon" value="${escapeHtml(DecoratorCls.KEY)}" />
          <div class="addon-card-body">
            <div class="addon-card-top">
              <span class="addon-title">${escapeHtml(DecoratorCls.LABEL)}</span>
              <span class="addon-price">+$${DecoratorCls.FEE}</span>
            </div>
            <code class="addon-class-tag">${escapeHtml(DecoratorCls.name)}</code>
            <span class="addon-desc">${escapeHtml(DecoratorCls.DESCRIPTION)}</span>
          </div>
        </label>
      `
      )
      .join('');
  }

  readFormValues() {
    const sender = document.getElementById('sender-name').value.trim();
    const receiver = document.getElementById('receiver-name').value.trim();
    const weightKg = Math.max(0, parseFloat(document.getElementById('parcel-weight').value) || 0);
    const distanceKm = Math.max(0, parseFloat(document.getElementById('parcel-distance').value) || 0);
    const tierType = document.getElementById('delivery-tier').value;
    const addonKeys = Array.from(document.querySelectorAll('input[name="addon"]:checked')).map(
      (cb) => cb.value
    );

    return { sender, receiver, weightKg, distanceKm, tierType, addonKeys };
  }

  updateValidationUI() {
    const { sender, receiver, weightKg, distanceKm } = this.readFormValues();
    const checks = [
      ['sender-name', sender.length > 0],
      ['receiver-name', receiver.length > 0],
      ['parcel-weight', weightKg > 0],
      ['parcel-distance', distanceKm > 0],
    ];

    let allValid = true;
    for (const [id, ok] of checks) {
      const el = document.getElementById(id);
      const touched = el.dataset.touched === 'true';
      el.classList.toggle('invalid', touched && !ok);
      if (!ok) allValid = false;
    }

    const bookBtn = document.getElementById('book-btn');
    bookBtn.disabled = !allValid;
    bookBtn.title = allValid
      ? 'Create live Parcel via ParcelFactory and save to localStorage'
      : 'Enter sender, receiver, weight, and distance to enable booking';

    return allValid;
  }

  markAllFieldsTouched() {
    ['sender-name', 'receiver-name', 'parcel-weight', 'parcel-distance'].forEach((id) => {
      document.getElementById(id).dataset.touched = 'true';
    });
    this.updateValidationUI();
  }

  renderQuotePreview({ previewParcel, decoratedShipment, weightKg, distanceKm }) {
    const stack = decoratedShipment.getWrapperStack();

    document.getElementById('quote-parcel-class').textContent = previewParcel.constructor.name;
    document.getElementById('quote-prefix-badge').textContent = `${previewParcel.getPrefix()}-xxxx`;
    document.getElementById('quote-sla').textContent = previewParcel.getSLA();
    document.getElementById('quote-specs').textContent = `${weightKg} kg · ${distanceKm} km`;
    document.getElementById('quote-formula').textContent = previewParcel.getFormulaSummary();

    document.getElementById('decorator-signature').textContent = decoratedShipment.getWrapperSignature();
    document.getElementById('decorator-stack-visual').innerHTML = renderDecoratorStackVisual(stack);

    document.getElementById('quote-line-items').innerHTML = stack
      .map(
        (layer) => `
        <li class="receipt-row ${layer.isBase ? 'receipt-base' : 'receipt-addon'}">
          <span>
            ${layer.isBase ? '' : '<span class="plus-glyph">+</span>'}
            ${escapeHtml(layer.label)}
            <small class="receipt-class-hint">(${escapeHtml(layer.className)})</small>
          </span>
          <strong>${layer.isBase ? formatMoney(layer.deltaCost) : `+${formatMoney(layer.deltaCost)}`}</strong>
        </li>
      `
      )
      .join('');

    document.getElementById('quote-description').textContent = decoratedShipment.getDescription();
    document.getElementById('quote-total-cost').textContent = formatMoney(decoratedShipment.getCost());

    document.querySelectorAll('.addon-card').forEach((card) => {
      const input = card.querySelector('input[type="checkbox"]');
      card.classList.toggle('selected', Boolean(input?.checked));
    });
  }

  renderConfirmationBanner(parcel, onTrackNow) {
    const banner = document.getElementById('booking-confirmation');
    banner.hidden = false;
    banner.innerHTML = `
      <div class="confirmation-inner">
        <div>
          <span class="eyebrow-emerald">Booked via ParcelFactory · Initialized in PendingState</span>
          <h4>Tracking ID: <code class="mono-highlight">${escapeHtml(parcel.id)}</code></h4>
          <p>${escapeHtml(parcel.sender)} → ${escapeHtml(parcel.receiver)} · <code>${escapeHtml(parcel.getEffectiveWrapperSignature())}</code> · <strong>${formatMoney(parcel.getEffectiveTotalCost())}</strong></p>
        </div>
        <div class="confirmation-btns">
          <button type="button" class="btn btn-secondary btn-sm" data-track-now="${escapeHtml(parcel.id)}">
            Track Now
          </button>
          <button type="button" class="btn btn-ghost btn-sm" data-dismiss-banner="true">
            Dismiss
          </button>
        </div>
      </div>
    `;

    banner.querySelector('[data-track-now]').addEventListener('click', () => onTrackNow(parcel.id));
    banner.querySelector('[data-dismiss-banner]').addEventListener('click', () => {
      banner.hidden = true;
    });
  }

  hideConfirmationBanner() {
    const banner = document.getElementById('booking-confirmation');
    if (banner) banner.hidden = true;
  }

  resetFormAfterBooking() {
    document.getElementById('sender-name').value = '';
    document.getElementById('receiver-name').value = '';
    ['sender-name', 'receiver-name'].forEach((id) => {
      document.getElementById(id).dataset.touched = 'false';
    });
    document.querySelectorAll('input[name="addon"]').forEach((cb) => {
      cb.checked = false;
    });
    this.updateValidationUI();
  }

  bindEvents({ onPreviewChange, onSubmit }) {
    document.getElementById('delivery-tier').addEventListener('change', onPreviewChange);

    ['parcel-weight', 'parcel-distance'].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener('input', () => {
        el.dataset.touched = 'true';
        this.updateValidationUI();
        onPreviewChange();
      });
    });

    ['sender-name', 'receiver-name'].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener('input', () => {
        el.dataset.touched = 'true';
        this.updateValidationUI();
      });
    });

    document.getElementById('addon-checkbox-grid').addEventListener('change', (e) => {
      if (e.target.closest('input[name="addon"]')) {
        onPreviewChange();
      }
    });

    document.getElementById('booking-form').addEventListener('submit', (e) => {
      e.preventDefault();
      onSubmit(this.readFormValues());
    });
  }
}
