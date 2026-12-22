/**
 * SwiftDispatch Parcel Store (`store.js`)
 *
 * Persists parcels in localStorage and uses ParcelFactory + ParcelState to rehydrate
 * saved JSON back into live ConcreteProduct (StandardParcel, ExpressParcel, HeavyFreightParcel)
 * and ConcreteState instances on every page reload.
 */

import { ParcelFactory } from './patterns/parcelFactory.js';
import { wrapParcelWithDecorators } from './patterns/shipmentDecorator.js';

const STORAGE_KEY = 'swiftdispatch_gof3_parcels';

export class ParcelStore {
  constructor() {
    /** @type {import('./patterns/parcelFactory.js').Parcel[]} */
    this.parcels = [];
    this._load();
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) {
        this._seedDefaultParcels();
        return;
      }

      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        this._seedDefaultParcels();
        return;
      }

      // Rehydrate each plain JSON record into a live Parcel subclass via ParcelFactory
      this.parcels = parsed.map((record) =>
        ParcelFactory.createParcel(record.type || 'standard', record)
      );
    } catch (err) {
      console.warn('SwiftDispatch: Failed reading localStorage, re-seeding defaults.', err);
      this._seedDefaultParcels();
    }
  }

  /**
   * Seed 3 realistic parcels (STD-, EXP-, FRT-) using ParcelFactory + Decorators + different States.
   */
  _seedDefaultParcels() {
    const now = Date.now();
    const minsAgo = (m) => new Date(now - m * 60 * 1000).toISOString();

    const blueprints = [
      {
        id: 'STD-4108',
        type: 'standard',
        sender: 'Elena Vance',
        receiver: 'Marcus Thorne',
        weightKg: 4.5,
        distanceKm: 28,
        addons: ['insurance', 'fragile'],
        advances: 0, // PendingState
        createdAt: minsAgo(40),
      },
      {
        id: 'EXP-6382',
        type: 'express',
        sender: 'BioCore Diagnostics',
        receiver: 'St. Jude Medical Lab',
        weightKg: 3.2,
        distanceKm: 18,
        addons: ['cold-chain', 'signature'],
        advances: 1, // PickedUpState
        createdAt: minsAgo(135),
      },
      {
        id: 'FRT-8940',
        type: 'heavy-freight',
        sender: 'Harbor Robotics',
        receiver: 'Metro Tech Hub',
        weightKg: 58,
        distanceKm: 44,
        addons: ['insurance', 'fragile', 'signature'],
        advances: 2, // InTransitState
        createdAt: minsAgo(260),
      },
    ];

    this.parcels = [];

    for (const bp of blueprints) {
      const parcel = ParcelFactory.createParcel(bp.type, {
        id: bp.id,
        sender: bp.sender,
        receiver: bp.receiver,
        weightKg: bp.weightKg,
        distanceKm: bp.distanceKm,
        addons: bp.addons,
        createdAt: bp.createdAt,
        updatedAt: bp.createdAt,
      });

      const decorated = wrapParcelWithDecorators(parcel, bp.addons);
      parcel.persistedTotalCost = decorated.getCost();
      parcel.persistedDescription = decorated.getDescription();
      parcel.persistedWrapperSignature = decorated.getWrapperSignature();
      parcel.persistedWrapperStack = decorated.getWrapperStack();

      for (let i = 0; i < bp.advances; i += 1) {
        parcel.advance();
      }

      this.parcels.push(parcel);
    }

    this.save();
  }

  save() {
    try {
      const payload = this.parcels.map((p) => p.toJSON());
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      console.error('SwiftDispatch: Failed saving parcels to localStorage.', err);
    }
  }

  getAllParcels() {
    return [...this.parcels];
  }

  getExistingIdSet() {
    return new Set(this.parcels.map((p) => p.id.toUpperCase()));
  }

  getParcelById(id) {
    if (!id) return undefined;
    const target = String(id).trim().toUpperCase();
    return this.parcels.find((p) => p.id.toUpperCase() === target);
  }

  addParcel(parcel) {
    this.parcels.unshift(parcel);
    this.save();
  }

  deleteParcel(parcelId) {
    const target = String(parcelId || '').trim().toUpperCase();
    const idx = this.parcels.findIndex((p) => p.id.toUpperCase() === target);
    if (idx === -1) return null;

    const [removed] = this.parcels.splice(idx, 1);
    this.save();
    return removed;
  }

  resetDemoData() {
    localStorage.removeItem(STORAGE_KEY);
    this._seedDefaultParcels();
  }
}
