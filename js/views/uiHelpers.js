/**
 * Shared View Helpers (`js/views/uiHelpers.js`)
 *
 * Pure presentation utilities: formatting, HTML escaping, concentric Decorator Stack
 * markup generation, and toast notifications. No Model or Store access.
 */

export function formatMoney(amount) {
  return `$${Number(amount || 0).toFixed(2)}`;
}

export function formatDateTime(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Render concentric Active Decorator Stack badges from outermost Decorator down to the Parcel subclass.
 * @param {Array<object>} stackLayers
 * @returns {string}
 */
export function renderDecoratorStackVisual(stackLayers = []) {
  return stackLayers.reduce((innerHtml, layer) => {
    if (layer.isBase) {
      return `
        <div class="decorator-layer decorator-layer-core">
          <div class="decorator-layer-head">
            <span class="decorator-badge badge-core">${escapeHtml(layer.className)}</span>
            <span class="decorator-delta">${formatMoney(layer.deltaCost)}</span>
          </div>
          <div class="decorator-layer-desc">${escapeHtml(layer.descriptionDelta)}</div>
        </div>
      `;
    }

    return `
      <div class="decorator-layer decorator-layer-wrap">
        <div class="decorator-layer-head">
          <div class="decorator-layer-title">
            <span class="decorator-badge badge-addon">${escapeHtml(layer.className)}</span>
            <span class="decorator-desc-inline">${escapeHtml(layer.descriptionDelta)}</span>
          </div>
          <span class="decorator-delta">+${formatMoney(layer.deltaCost)}</span>
        </div>
        <div class="decorator-layer-children">${innerHtml}</div>
      </div>
    `;
  }, '');
}

/**
 * Display a non-blocking toast notification.
 * @param {string} title
 * @param {string} message
 * @param {'success'|'error'|'warning'|'info'} [tone='info']
 */
export function showToast(title, message, tone = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const icons = { success: '✓', error: '✕', warning: '!', info: 'i' };
  const toast = document.createElement('div');
  toast.className = `toast toast-${tone}`;
  toast.setAttribute('role', tone === 'error' ? 'alert' : 'status');

  toast.innerHTML = `
    <span class="toast-icon" aria-hidden="true">${icons[tone] || 'i'}</span>
    <div class="toast-body">
      <strong class="toast-title">${escapeHtml(title)}</strong>
      <p class="toast-message">${escapeHtml(message)}</p>
    </div>
    <button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button>
  `;

  const dismiss = () => {
    toast.classList.add('toast-exit');
    window.setTimeout(() => toast.remove(), 220);
  };

  toast.querySelector('.toast-close').addEventListener('click', dismiss);
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('toast-visible'));
  window.setTimeout(dismiss, tone === 'error' ? 5600 : 3800);
}
