/**
 * Creational Pattern: Factory Method (`parcelFactory.js`)
 *
 * Problem Solved:
 * Different shipment tiers have distinct base fees, per-kg/per-km formulas, SLA delivery
 * windows, and tracking ID prefixes (STD-, EXP-, FRT-). Centralizing creation inside
 * ParcelFactory decouples the UI and store from concrete parcel constructors.
 *
 * Pattern Roles:
 * - Parcel             : Product (abstract base class with getBaseCost, getCost, getDescription, getSLA, state delegation)
 * - StandardParcel     : ConcreteProduct (STD-xxxx, $6 base + $1.25/kg + $0.35/km, 2-3 Business Days)
 * - ExpressParcel      : ConcreteProduct (EXP-xxxx, $12 base + $2.50/kg + $0.80/km, Same-Day / Next-Day)
 * - HeavyFreightParcel : ConcreteProduct (FRT-xxxx, $24 base + $1.90/kg + $0.55/km [+$15 >50kg], Scheduled Cargo)
 * - ParcelFactory      : Creator (static createParcel(type, data) factory method)
 */

import { LIFECYCLE_STAGES, PendingState, ParcelState, hydrateParcelState } from './orderState.js';

function roundCurrency(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Product: Base Parcel class.
 * Implements the common interface shared with ShipmentDecorator (getCost, getDescription, getWrapperStack).
 */
export class Parcel {
  constructor({
    id,
    type,
    tierLabel,
    prefix,
    sla,
    baseFee,
    perKgRate,
    perKmRate,
    sender = '',
    receiver = '',
    weightKg = 0,
    distanceKm = 0,
    addons = [],
    totalCost = null,
    description = null,
    wrapperSignature = null,
    wrapperStack = null,
    status = 'Pending',
    createdAt = new Date().toISOString(),
    updatedAt = createdAt,
    history = null,
  }) {
    if (new.target === Parcel) {
      throw new TypeError('Parcel is an abstract base class. Use ParcelFactory.createParcel(type, data).');
    }

    this.id = id;
    this.type = type;
    this.tierLabel = tierLabel;
    this.prefix = prefix;
    this.sla = sla;
    this.baseFee = Number(baseFee);
    this.perKgRate = Number(perKgRate);
    this.perKmRate = Number(perKmRate);

    this.sender = String(sender).trim();
    this.receiver = String(receiver).trim();
    this.weightKg = Math.max(0, Number(weightKg) || 0);
    this.distanceKm = Math.max(0, Number(distanceKm) || 0);

    // Persisted decorator metadata (updated when booking a decorated shipment)
    this.addons = Array.isArray(addons) ? [...addons] : [];
    this.persistedTotalCost = totalCost !== null ? Number(totalCost) : null;
    this.persistedDescription = description;
    this.persistedWrapperSignature = wrapperSignature;
    this.persistedWrapperStack = Array.isArray(wrapperStack) ? wrapperStack.map((l) => ({ ...l })) : null;

    this.createdAt = createdAt;
    this.updatedAt = updatedAt;

    /** @type {ParcelState} */
    this.state = status ? hydrateParcelState(status) : new PendingState();

    this.history = Array.isArray(history) && history.length > 0
      ? history.map((entry) => ({ ...entry }))
      : [
          {
            status: this.state.getStatusName(),
            displayLabel: this.state.getDisplayLabel(),
            stateClass: this.state.constructor.name,
            timestamp: this.createdAt,
            note: `${this.constructor.name} created via ParcelFactory in ${this.state.constructor.name}.`,
          },
        ];
  }

  /**
   * Calculate the base shipping cost for this parcel subclass.
   * @returns {number}
   */
  getBaseCost() {
    return roundCurrency(this.baseFee + this.perKgRate * this.weightKg + this.perKmRate * this.distanceKm);
  }

  /**
   * Component interface method (polymorphic with ShipmentDecorator.getCost()).
   * @returns {number}
   */
  getCost() {
    return this.getBaseCost();
  }

  /**
   * Component interface method (polymorphic with ShipmentDecorator.getDescription()).
   * @returns {string}
   */
  getDescription() {
    return `${this.tierLabel} Parcel`;
  }

  getSLA() {
    return this.sla;
  }

  getPrefix() {
    return this.prefix;
  }

  getFormulaSummary() {
    return `${this.constructor.name}: $${this.baseFee.toFixed(2)} base + ($${this.perKgRate.toFixed(2)} × ${this.weightKg}kg) + ($${this.perKmRate.toFixed(2)} × ${this.distanceKm}km) = $${this.getBaseCost().toFixed(2)}`;
  }

  /**
   * Component interface method for rendering the Active Decorator Stack diagram.
   */
  getWrapperStack() {
    const base = this.getBaseCost();
    return [
      {
        key: 'base',
        className: this.constructor.name,
        label: `${this.tierLabel} Base`,
        deltaCost: base,
        runningTotal: base,
        descriptionDelta: this.getDescription(),
        isBase: true,
      },
    ];
  }

  getWrapperSignature() {
    return this.constructor.name;
  }

  // ---- State Pattern Delegation ----

  transitionTo(nextState, note = '') {
    if (!(nextState instanceof ParcelState)) {
      throw new TypeError('Parcel.transitionTo requires a ParcelState instance.');
    }
    const nextClass = nextState.constructor.name;

    this.state = nextState;
    this.updatedAt = new Date().toISOString();
    this.history.push({
      status: nextState.getStatusName(),
      displayLabel: nextState.getDisplayLabel(),
      stateClass: nextClass,
      timestamp: this.updatedAt,
      note,
    });
  }

  advance() {
    this.state.next(this);
  }

  cancel() {
    this.state.cancel(this);
  }

  skipToDelivered() {
    this.state.skipToDelivered(this);
  }

  invokeAction(actionName) {
    if (typeof this[actionName] !== 'function') {
      throw new Error(`Unknown parcel action "${actionName}".`);
    }
    this[actionName]();
  }

  /**
   * Build progress step metadata directly from the live ParcelState.
   */
  getProgressSteps() {
    const cancelled = this.state.isCancelled();
    const lastActiveKey = [...this.history]
      .reverse()
      .find((h) => h.status !== 'Cancelled')?.status || 'Pending';

    const activeIdx = cancelled
      ? LIFECYCLE_STAGES.findIndex((s) => s.key === lastActiveKey)
      : this.state.getProgressIndex();

    return LIFECYCLE_STAGES.map((stage, idx) => {
      const match = this.history.find((h) => h.status === stage.key);
      let visualState = 'upcoming';

      if (cancelled) {
        if (idx < activeIdx) visualState = 'complete';
        else if (idx === activeIdx) visualState = 'cancelled';
      } else if (this.state.isDelivered() || idx < activeIdx) {
        visualState = 'complete';
      } else if (idx === activeIdx) {
        visualState = 'current';
      }

      return {
        key: stage.key,
        label: stage.label,
        stateClass: stage.stateClass,
        visualState,
        timestamp: match ? match.timestamp : null,
      };
    });
  }

  /**
   * Effective display total (decorated total if booked with add-ons, otherwise base cost).
   */
  getEffectiveTotalCost() {
    return this.persistedTotalCost !== null ? this.persistedTotalCost : this.getBaseCost();
  }

  getEffectiveDescription() {
    return this.persistedDescription || this.getDescription();
  }

  getEffectiveWrapperSignature() {
    return this.persistedWrapperSignature || this.getWrapperSignature();
  }

  getEffectiveWrapperStack() {
    return this.persistedWrapperStack || this.getWrapperStack();
  }

  toJSON() {
    return {
      id: this.id,
      type: this.type,
      sender: this.sender,
      receiver: this.receiver,
      weightKg: this.weightKg,
      distanceKm: this.distanceKm,
      addons: [...this.addons],
      totalCost: this.getEffectiveTotalCost(),
      description: this.getEffectiveDescription(),
      wrapperSignature: this.getEffectiveWrapperSignature(),
      wrapperStack: this.getEffectiveWrapperStack(),
      status: this.state.getStatusName(),
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      history: this.history.map((entry) => ({ ...entry })),
    };
  }
}

/**
 * ConcreteProduct 1: StandardParcel (STD-xxxx)
 */
export class StandardParcel extends Parcel {
  static TYPE = 'standard';
  static PREFIX = 'STD';
  static LABEL = 'Standard Ground';
  static SLA = '2–3 Business Days';

  constructor(data) {
    super({
      ...data,
      type: StandardParcel.TYPE,
      tierLabel: StandardParcel.LABEL,
      prefix: StandardParcel.PREFIX,
      sla: StandardParcel.SLA,
      baseFee: 6.0,
      perKgRate: 1.25,
      perKmRate: 0.35,
    });
  }
}

/**
 * ConcreteProduct 2: ExpressParcel (EXP-xxxx)
 */
export class ExpressParcel extends Parcel {
  static TYPE = 'express';
  static PREFIX = 'EXP';
  static LABEL = 'Express Priority';
  static SLA = 'Same-Day / Next-Day';

  constructor(data) {
    super({
      ...data,
      type: ExpressParcel.TYPE,
      tierLabel: ExpressParcel.LABEL,
      prefix: ExpressParcel.PREFIX,
      sla: ExpressParcel.SLA,
      baseFee: 12.0,
      perKgRate: 2.5,
      perKmRate: 0.8,
    });
  }
}

/**
 * ConcreteProduct 3: HeavyFreightParcel (FRT-xxxx, +$15 lift-gate surcharge over 50 kg)
 */
export class HeavyFreightParcel extends Parcel {
  static TYPE = 'heavy-freight';
  static PREFIX = 'FRT';
  static LABEL = 'Heavy Freight';
  static SLA = 'Scheduled Cargo Window (24–48h)';

  constructor(data) {
    super({
      ...data,
      type: HeavyFreightParcel.TYPE,
      tierLabel: HeavyFreightParcel.LABEL,
      prefix: HeavyFreightParcel.PREFIX,
      sla: HeavyFreightParcel.SLA,
      baseFee: 24.0,
      perKgRate: 1.9,
      perKmRate: 0.55,
    });
    this.liftGateThresholdKg = 50;
    this.liftGateFee = 15.0;
  }

  getBaseCost() {
    const surcharge = this.weightKg > this.liftGateThresholdKg ? this.liftGateFee : 0;
    return roundCurrency(this.baseFee + this.perKgRate * this.weightKg + this.perKmRate * this.distanceKm + surcharge);
  }

  getFormulaSummary() {
    const surchargePart = this.weightKg > this.liftGateThresholdKg ? ` + $${this.liftGateFee.toFixed(2)} lift-gate` : '';
    return `${this.constructor.name}: $${this.baseFee.toFixed(2)} base + ($${this.perKgRate.toFixed(2)} × ${this.weightKg}kg) + ($${this.perKmRate.toFixed(2)} × ${this.distanceKm}km)${surchargePart} = $${this.getBaseCost().toFixed(2)}`;
  }
}

const PARCEL_CLASS_MAP = {
  standard: StandardParcel,
  express: ExpressParcel,
  'heavy-freight': HeavyFreightParcel,
};

export const PARCEL_TYPES_CATALOG = [StandardParcel, ExpressParcel, HeavyFreightParcel];

/**
 * Creator: Factory Method class responsible for validating inputs and instantiating
 * the right ConcreteProduct subclass with its proper prefix and initial PendingState.
 */
export class ParcelFactory {
  /**
   * Generate a unique prefixed Tracking ID (e.g., STD-4821, EXP-9012, FRT-3345).
   * @param {string} prefix
   * @param {Set<string>} [existingIds]
   */
  static generateId(prefix, existingIds = new Set()) {
    let candidate = '';
    do {
      candidate = `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
    } while (existingIds.has(candidate));
    return candidate;
  }

  /**
   * Factory Method: validates inputs, instantiates the matching Parcel subclass,
   * assigns the tier prefix, attaches initial PendingState (or rehydrated state), and logs [FACTORY].
   *
   * @param {'standard'|'express'|'heavy-freight'} type
   * @param {object} data
   * @param {{trace?: boolean, existingIds?: Set<string>, reason?: string}} [options]
   * @returns {Parcel}
   */
  static createParcel(type, data = {}, options = {}) {
    const ParcelClass = PARCEL_CLASS_MAP[type];
    if (!ParcelClass) {
      throw new Error(`ParcelFactory: Unsupported parcel tier "${type}".`);
    }

    const weightKg = Number(data.weightKg);
    const distanceKm = Number(data.distanceKm);
    if (Number.isNaN(weightKg) || weightKg < 0 || Number.isNaN(distanceKm) || distanceKm < 0) {
      throw new RangeError('ParcelFactory: weightKg and distanceKm must be non-negative numbers.');
    }

    const id = data.id || ParcelFactory.generateId(ParcelClass.PREFIX, options.existingIds);
    return new ParcelClass({
      ...data,
      id,
      weightKg,
      distanceKm,
      status: data.status || 'Pending',
    });
  }
}
