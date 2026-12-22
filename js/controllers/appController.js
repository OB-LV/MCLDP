/**
 * App Controller (`js/controllers/appController.js`) — MVC Controller
 *
 * Coordinates all user interactions between the Views (BookingView, TrackerView,
 * DispatcherView) and the Models (ParcelStore + Factory, Decorator, State patterns).
 * Contains zero HTML string generation.
 */

import { ParcelFactory, PARCEL_TYPES_CATALOG } from '../models/patterns/parcelFactory.js';
import { DECORATOR_CATALOG, wrapParcelWithDecorators } from '../models/patterns/shipmentDecorator.js';
import { StateRuleError } from '../models/patterns/orderState.js';
import { formatMoney, showToast } from '../views/uiHelpers.js';

export class AppController {
  /**
   * @param {{
   *   store: import('../models/parcelStore.js').ParcelStore,
   *   bookingView: import('../views/bookingView.js').BookingView,
   *   trackerView: import('../views/trackerView.js').TrackerView,
   *   dispatcherView: import('../views/dispatcherView.js').DispatcherView,
   * }} deps
   */
  constructor({ store, bookingView, trackerView, dispatcherView }) {
    this.store = store;
    this.bookingView = bookingView;
    this.trackerView = trackerView;
    this.dispatcherView = dispatcherView;

    this.state = {
      activeView: 'booking',
      trackedParcelId: this.store.getAllParcels()[0]?.id || null,
      dispatcherStateFilter: 'ALL',
      dispatcherSearch: '',
    };
  }

  init() {
    this.bookingView.renderTierOptions(PARCEL_TYPES_CATALOG);
    this.bookingView.renderDecoratorOptions(DECORATOR_CATALOG);

    this._bindNavbarEvents();

    this.bookingView.bindEvents({
      onPreviewChange: () => this.handleBookingPreviewChange(),
      onSubmit: (formValues) => this.handleBookShipment(formValues),
    });

    this.trackerView.bindEvents({
      onSearchSubmit: (query) => this.handleTrackerSearch(query, true),
      onLiveSearch: (query) => this.handleTrackerSearch(query, false),
      onSelectPill: (parcelId) => this.handleSelectTrackedParcel(parcelId),
      onCopyId: (parcelId) => this.handleCopyTrackingId(parcelId),
    });

    this.dispatcherView.bindEvents({
      onFilterChange: (stateFilter) => this.handleDispatcherFilterChange(stateFilter),
      onSearchChange: (searchText) => this.handleDispatcherSearchChange(searchText),
      onParcelAction: (parcelId, actionName) => this.handleParcelStateAction(parcelId, actionName),
      onDeleteParcel: (parcelId) => this.handleDeleteParcel(parcelId),
      onInspectParcel: (parcelId) => this.openParcelInTracker(parcelId),
    });

    this.bookingView.updateValidationUI();
    this.handleBookingPreviewChange();
    this._updateNavbarTelemetry();
  }

  // ---- Navigation & Navbar ----

  _bindNavbarEvents() {
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => this.switchView(btn.dataset.view));
    });

    document.getElementById('reset-demo-btn').addEventListener('click', () => {
      this.handleResetDemoData();
    });
  }

  switchView(viewName) {
    this.state.activeView = viewName;

    document.querySelectorAll('.nav-tab').forEach((btn) => {
      const active = btn.dataset.view === viewName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    document.querySelectorAll('.view-section').forEach((section) => {
      const active = section.id === `view-${viewName}`;
      section.classList.toggle('active', active);
      section.hidden = !active;
    });

    this.renderActiveView();
  }

  _updateNavbarTelemetry() {
    const parcels = this.store.getAllParcels();
    const activeCount = parcels.filter((p) => !p.state.isDelivered() && !p.state.isCancelled()).length;

    document.getElementById('header-active-parcels').textContent = String(activeCount);
    document.getElementById('header-total-parcels').textContent = String(parcels.length);
  }

  renderActiveView() {
    this._updateNavbarTelemetry();
    if (this.state.activeView === 'booking') {
      this.handleBookingPreviewChange();
    } else if (this.state.activeView === 'tracker') {
      this._renderTracker();
    } else if (this.state.activeView === 'dispatcher') {
      this._renderDispatcher();
    }
  }

  // ---- Booking Portal (Factory Method + Decorator) ----

  handleBookingPreviewChange() {
    const { tierType, weightKg, distanceKm, addonKeys } = this.bookingView.readFormValues();
    const prefix = PARCEL_TYPES_CATALOG.find((c) => c.TYPE === tierType)?.PREFIX || 'STD';

    const previewParcel = ParcelFactory.createParcel(tierType, {
      id: `${prefix}-PREVIEW`,
      weightKg,
      distanceKm,
    });
    const decoratedShipment = wrapParcelWithDecorators(previewParcel, addonKeys);

    this.bookingView.renderQuotePreview({
      previewParcel,
      decoratedShipment,
      weightKg,
      distanceKm,
    });
  }

  handleBookShipment({ sender, receiver, weightKg, distanceKm, tierType, addonKeys }) {
    if (!sender || !receiver || weightKg <= 0 || distanceKm <= 0) {
      this.bookingView.markAllFieldsTouched();
      showToast('Incomplete Booking', 'Please fill Sender, Receiver, Weight (>0), and Distance (>0).', 'error');
      return;
    }

    const parcel = ParcelFactory.createParcel(
      tierType,
      { sender, receiver, weightKg, distanceKm, addons: addonKeys },
      { existingIds: this.store.getExistingIdSet() }
    );

    const decorated = wrapParcelWithDecorators(parcel, addonKeys);
    parcel.persistedTotalCost = decorated.getCost();
    parcel.persistedDescription = decorated.getDescription();
    parcel.persistedWrapperSignature = decorated.getWrapperSignature();
    parcel.persistedWrapperStack = decorated.getWrapperStack();

    this.store.addParcel(parcel);
    this.state.trackedParcelId = parcel.id;

    this.bookingView.renderConfirmationBanner(parcel, (id) => this.openParcelInTracker(id));
    this.bookingView.resetFormAfterBooking();
    this.handleBookingPreviewChange();
    this._updateNavbarTelemetry();

    showToast(
      `Booked ${parcel.id}`,
      `Created ${parcel.constructor.name} in PendingState (${formatMoney(decorated.getCost())}).`,
      'success'
    );
  }

  // ---- Live Parcel Tracker ----

  openParcelInTracker(parcelId) {
    this.state.trackedParcelId = parcelId;
    this.trackerView.setSearchInput(parcelId);
    this.switchView('tracker');
  }

  handleTrackerSearch(query, notifyNotFound) {
    this.state.trackedParcelId = query;
    this._renderTracker();

    if (notifyNotFound && !this.store.getParcelById(query)) {
      showToast('Parcel Not Found', `No parcel matched Tracking ID "${query}".`, 'error');
    }
  }

  handleSelectTrackedParcel(parcelId) {
    this.state.trackedParcelId = parcelId;
    this.trackerView.setSearchInput(parcelId);
    this._renderTracker();
  }

  async handleCopyTrackingId(parcelId) {
    try {
      await navigator.clipboard.writeText(parcelId);
      showToast('Copied Tracking ID', `${parcelId} copied to clipboard.`, 'info');
    } catch {
      showToast('Tracking ID', parcelId, 'info');
    }
  }

  _renderTracker() {
    const parcels = this.store.getAllParcels();
    if (!this.state.trackedParcelId && parcels.length > 0) {
      this.state.trackedParcelId = parcels[0].id;
      this.trackerView.setSearchInput(parcels[0].id);
    }

    const activeParcel = this.store.getParcelById(this.state.trackedParcelId);
    this.trackerView.render(parcels, activeParcel, this.state.trackedParcelId);
  }

  // ---- Dispatcher Dashboard (State Pattern) ----

  handleDispatcherFilterChange(stateFilter) {
    this.state.dispatcherStateFilter = stateFilter;
    this.dispatcherView.setFilterUI(stateFilter, null);
    this._renderDispatcher();
  }

  handleDispatcherSearchChange(searchText) {
    this.state.dispatcherSearch = searchText;
    this._renderDispatcher();
  }

  handleParcelStateAction(parcelId, actionName) {
    const parcel = this.store.getParcelById(parcelId);
    if (!parcel) return;

    const priorStateClass = parcel.state.constructor.name;

    try {
      parcel.invokeAction(actionName);
      this.store.save();

      const nextStateClass = parcel.state.constructor.name;
      this.renderActiveView();
      showToast(
        `${parcel.id} → ${parcel.state.getDisplayLabel()}`,
        `${priorStateClass} transitioned to ${nextStateClass}.`,
        'success'
      );
    } catch (err) {
      if (err instanceof StateRuleError) {
        showToast(`Blocked by ${err.stateClassName}`, err.message, 'error');
      } else {
        console.error(err);
        showToast('State Error', err.message || 'Could not execute action.', 'error');
      }
    }
  }

  handleDeleteParcel(parcelId) {
    const removed = this.store.deleteParcel(parcelId);
    if (!removed) return;

    if (this.state.trackedParcelId?.toUpperCase() === removed.id.toUpperCase()) {
      this.state.trackedParcelId = this.store.getAllParcels()[0]?.id || null;
      this.trackerView.setSearchInput(this.state.trackedParcelId || '');
    }

    this.renderActiveView();
    showToast(
      `Deleted ${removed.id}`,
      `Removed ${removed.sender} → ${removed.receiver} from localStorage.`,
      'warning'
    );
  }

  _renderDispatcher() {
    const allParcels = this.store.getAllParcels();
    const search = this.state.dispatcherSearch.trim().toLowerCase();

    const filtered = allParcels.filter((parcel) => {
      const matchesState =
        this.state.dispatcherStateFilter === 'ALL' ||
        parcel.state.getStatusName() === this.state.dispatcherStateFilter;
      const matchesSearch =
        !search ||
        parcel.id.toLowerCase().includes(search) ||
        parcel.sender.toLowerCase().includes(search) ||
        parcel.receiver.toLowerCase().includes(search) ||
        parcel.constructor.name.toLowerCase().includes(search) ||
        parcel.state.constructor.name.toLowerCase().includes(search);
      return matchesState && matchesSearch;
    });

    this.dispatcherView.render(allParcels, filtered);
  }

  // ---- Reset Demo Data ----

  handleResetDemoData() {
    this.store.resetDemoData();
    this.state.trackedParcelId = this.store.getAllParcels()[0]?.id || null;
    this.state.dispatcherStateFilter = 'ALL';
    this.state.dispatcherSearch = '';

    this.dispatcherView.setFilterUI('ALL', '');
    this.trackerView.setSearchInput(this.state.trackedParcelId || '');
    this.bookingView.hideConfirmationBanner();

    this.renderActiveView();
    showToast('Demo Data Restored', 'Reset 3 default parcels (STD-, EXP-, FRT-) via ParcelFactory.', 'info');
  }
}
