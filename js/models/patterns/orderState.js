/**
 * Behavioral Pattern: State (`orderState.js`)
 *
 * Problem Solved:
 * Parcels must follow strict lifecycle rules — no skipping stages, no cancelling once
 * InTransit or Delivered, and no advancing once Delivered or Cancelled.
 *
 * Pattern Roles:
 * - ParcelState    : Abstract State defining getStatusName(), getBadgeColor(), getAllowedActions(), next(), cancel()
 * - PendingState   : ConcreteState (can advance to PickedUpState or cancel to CancelledState)
 * - PickedUpState  : ConcreteState (can advance to InTransitState or cancel to CancelledState)
 * - InTransitState : ConcreteState (can advance to DeliveredState; blocks cancel)
 * - DeliveredState : ConcreteState (terminal; blocks next & cancel)
 * - CancelledState : ConcreteState (terminal; blocks next & cancel)
 */

/**
 * Custom error thrown by a ConcreteState when an illegal lifecycle transition is attempted.
 */
export class StateRuleError extends Error {
  constructor(stateClassName, attemptedMethod, message) {
    super(message);
    this.name = 'StateRuleError';
    this.stateClassName = stateClassName;
    this.attemptedMethod = attemptedMethod;
  }
}

export const LIFECYCLE_STAGES = [
  { key: 'Pending', label: 'Pending', stateClass: 'PendingState' },
  { key: 'PickedUp', label: 'Picked Up', stateClass: 'PickedUpState' },
  { key: 'InTransit', label: 'In Transit', stateClass: 'InTransitState' },
  { key: 'Delivered', label: 'Delivered', stateClass: 'DeliveredState' },
];

/**
 * Abstract State base class.
 */
export class ParcelState {
  constructor() {
    if (new.target === ParcelState) {
      throw new TypeError('ParcelState is an abstract class and cannot be instantiated directly.');
    }
  }

  getStatusName() {
    throw new Error('Subclasses of ParcelState must implement getStatusName().');
  }

  getDisplayLabel() {
    return this.getStatusName();
  }

  getBadgeColor() {
    return '#94a3b8';
  }

  /**
   * Polymorphic action descriptors consumed directly by Dispatcher UI — zero status if/else in app.js.
   * @returns {Array<{action: 'advance'|'cancel', label: string, variant: string, title: string}>}
   */
  getAllowedActions() {
    return [];
  }

  /**
   * Polymorphic illegal transition probe for the "Test Illegal Action" button.
   * @returns {{action: 'advance'|'cancel'|'skipToDelivered', label: string, description: string}}
   */
  getIllegalActionProbe() {
    return {
      action: 'advance',
      label: 'Test Illegal Action',
      description: `Invoke forbidden transition on ${this.constructor.name}`,
    };
  }

  getProgressIndex() {
    return LIFECYCLE_STAGES.findIndex((s) => s.key === this.getStatusName());
  }

  isDelivered() {
    return false;
  }

  isCancelled() {
    return false;
  }

  next(parcel) {
    this._block(
      parcel,
      'next',
      `${this.constructor.name} blocked next(): parcel ${parcel.id} is ${this.getDisplayLabel()} and cannot advance further.`
    );
  }

  cancel(parcel) {
    this._block(
      parcel,
      'cancel',
      `${this.constructor.name} blocked cancel(): parcel ${parcel.id} cannot be cancelled once ${this.getDisplayLabel()}.`
    );
  }

  skipToDelivered(parcel) {
    this._block(
      parcel,
      'skipToDelivered',
      `${this.constructor.name} blocked illegal state skip (${this.getStatusName()} -> DeliveredState) on ${parcel.id}.`
    );
  }

  _block(parcel, method, reason) {
    throw new StateRuleError(this.constructor.name, method, reason);
  }
}

export class PendingState extends ParcelState {
  getStatusName() { return 'Pending'; }
  getDisplayLabel() { return 'Pending'; }
  getBadgeColor() { return '#f59e0b'; }

  getAllowedActions() {
    return [
      { action: 'advance', label: 'Advance State', variant: 'cyan', title: 'PendingState -> PickedUpState' },
      { action: 'cancel', label: 'Cancel Parcel', variant: 'danger', title: 'Cancel while Pending' },
    ];
  }

  getIllegalActionProbe() {
    return {
      action: 'skipToDelivered',
      label: 'Test Illegal Action',
      description: 'Attempt illegal state skip PendingState -> DeliveredState',
    };
  }

  next(parcel) {
    parcel.transitionTo(new PickedUpState(), 'Courier collected parcel from sender.');
  }

  cancel(parcel) {
    parcel.transitionTo(new CancelledState(), 'Shipment cancelled while Pending.');
  }
}

export class PickedUpState extends ParcelState {
  getStatusName() { return 'PickedUp'; }
  getDisplayLabel() { return 'Picked Up'; }
  getBadgeColor() { return '#38bdf8'; }

  getAllowedActions() {
    return [
      { action: 'advance', label: 'Advance State', variant: 'cyan', title: 'PickedUpState -> InTransitState' },
      { action: 'cancel', label: 'Cancel Parcel', variant: 'danger', title: 'Cancel at hub before transit' },
    ];
  }

  getIllegalActionProbe() {
    return {
      action: 'skipToDelivered',
      label: 'Test Illegal Action',
      description: 'Attempt illegal state skip PickedUpState -> DeliveredState',
    };
  }

  next(parcel) {
    parcel.transitionTo(new InTransitState(), 'Parcel departed sorting hub and is now In Transit.');
  }

  cancel(parcel) {
    parcel.transitionTo(new CancelledState(), 'Shipment cancelled at hub prior to transit.');
  }
}

export class InTransitState extends ParcelState {
  getStatusName() { return 'InTransit'; }
  getDisplayLabel() { return 'In Transit'; }
  getBadgeColor() { return '#818cf8'; }

  getAllowedActions() {
    return [
      { action: 'advance', label: 'Advance State', variant: 'emerald', title: 'InTransitState -> DeliveredState' },
    ];
  }

  getIllegalActionProbe() {
    return {
      action: 'cancel',
      label: 'Test Illegal Action',
      description: 'Attempt forbidden cancel() on InTransitState',
    };
  }

  next(parcel) {
    parcel.transitionTo(new DeliveredState(), 'Parcel delivered to recipient.');
  }
}

export class DeliveredState extends ParcelState {
  getStatusName() { return 'Delivered'; }
  getDisplayLabel() { return 'Delivered'; }
  getBadgeColor() { return '#10b981'; }
  isDelivered() { return true; }

  getAllowedActions() {
    return [];
  }

  getIllegalActionProbe() {
    return {
      action: 'advance',
      label: 'Test Illegal Action',
      description: 'Attempt forbidden advance() on DeliveredState',
    };
  }
}

export class CancelledState extends ParcelState {
  getStatusName() { return 'Cancelled'; }
  getDisplayLabel() { return 'Cancelled'; }
  getBadgeColor() { return '#f43f5e'; }
  isCancelled() { return true; }

  getAllowedActions() {
    return [];
  }

  getIllegalActionProbe() {
    return {
      action: 'advance',
      label: 'Test Illegal Action',
      description: 'Attempt forbidden advance() on CancelledState',
    };
  }
}

const STATE_REGISTRY = {
  Pending: () => new PendingState(),
  PickedUp: () => new PickedUpState(),
  'Picked Up': () => new PickedUpState(),
  InTransit: () => new InTransitState(),
  'In Transit': () => new InTransitState(),
  Delivered: () => new DeliveredState(),
  Cancelled: () => new CancelledState(),
};

/**
 * Rehydrate a persisted status string back into a live ConcreteState instance.
 * @param {string} statusName
 * @returns {ParcelState}
 */
export function hydrateParcelState(statusName) {
  const factory = STATE_REGISTRY[statusName] || STATE_REGISTRY.Pending;
  return factory();
}
