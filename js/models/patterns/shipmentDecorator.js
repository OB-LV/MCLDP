/**
 * Structural Pattern: Decorator (`shipmentDecorator.js`)
 *
 * Problem Solved:
 * Customers can combine optional services (Insurance, Fragile Handling, Signature,
 * Cold Chain) in any combination on top of any Parcel subclass without causing a class explosion.
 *
 * Pattern Roles:
 * - Parcel                     : Component (defined in parcelFactory.js)
 * - ShipmentDecorator          : Base Decorator implementing the same getCost() & getDescription() interface
 * - InsuranceDecorator         : ConcreteDecorator (+$15.00 Full Transit Insurance)
 * - FragileHandlingDecorator   : ConcreteDecorator (+$10.00 Fragile Shock-Safe Handling)
 * - SignatureRequiredDecorator : ConcreteDecorator (+$5.00 Verified Recipient Signature)
 * - ColdChainDecorator         : ConcreteDecorator (+$20.00 Active Cold-Chain 2-8°C)
 */

function roundCurrency(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Base Decorator wrapping any Parcel or another ShipmentDecorator.
 */
export class ShipmentDecorator {
  /**
   * @param {import('./parcelFactory.js').Parcel | ShipmentDecorator} wrappedShipment
   */
  constructor(wrappedShipment) {
    if (new.target === ShipmentDecorator) {
      throw new TypeError('ShipmentDecorator is an abstract class and cannot be instantiated directly.');
    }
    if (!wrappedShipment || typeof wrappedShipment.getCost !== 'function' || typeof wrappedShipment.getDescription !== 'function') {
      throw new TypeError('ShipmentDecorator must wrap a Parcel or another ShipmentDecorator.');
    }
    this.wrappedShipment = wrappedShipment;
  }

  getAddonKey() { return 'addon'; }
  getAddonLabel() { return 'Add-on'; }
  getAddonFee() { return 0; }

  getCost() {
    return roundCurrency(this.wrappedShipment.getCost() + this.getAddonFee());
  }

  getDescription() {
    return `${this.wrappedShipment.getDescription()} + ${this.getAddonLabel()}`;
  }

  getWrapperStack() {
    const inner = this.wrappedShipment.getWrapperStack();
    return [
      ...inner,
      {
        key: this.getAddonKey(),
        className: this.constructor.name,
        label: this.getAddonLabel(),
        deltaCost: this.getAddonFee(),
        runningTotal: this.getCost(),
        descriptionDelta: `+ ${this.getAddonLabel()}`,
        isBase: false,
      },
    ];
  }

  getWrapperSignature() {
    return `${this.constructor.name}( ${this.wrappedShipment.getWrapperSignature()} )`;
  }
}

export class InsuranceDecorator extends ShipmentDecorator {
  static KEY = 'insurance';
  static LABEL = 'Full Insurance';
  static DESCRIPTION = 'Declared-value transit protection';
  static FEE = 15;

  getAddonKey() { return InsuranceDecorator.KEY; }
  getAddonLabel() { return InsuranceDecorator.LABEL; }
  getAddonFee() { return InsuranceDecorator.FEE; }
}

export class FragileHandlingDecorator extends ShipmentDecorator {
  static KEY = 'fragile';
  static LABEL = 'Fragile Handling';
  static DESCRIPTION = 'Cushioned upright bin & manual sort';
  static FEE = 10;

  getAddonKey() { return FragileHandlingDecorator.KEY; }
  getAddonLabel() { return FragileHandlingDecorator.LABEL; }
  getAddonFee() { return FragileHandlingDecorator.FEE; }
}

export class SignatureRequiredDecorator extends ShipmentDecorator {
  static KEY = 'signature';
  static LABEL = 'Signature Required';
  static DESCRIPTION = 'Verified recipient ID & digital sign-off';
  static FEE = 5;

  getAddonKey() { return SignatureRequiredDecorator.KEY; }
  getAddonLabel() { return SignatureRequiredDecorator.LABEL; }
  getAddonFee() { return SignatureRequiredDecorator.FEE; }
}

export class ColdChainDecorator extends ShipmentDecorator {
  static KEY = 'cold-chain';
  static LABEL = 'Cold Chain (2–8°C)';
  static DESCRIPTION = 'Thermal insulated pack & temp telemetry';
  static FEE = 20;

  getAddonKey() { return ColdChainDecorator.KEY; }
  getAddonLabel() { return ColdChainDecorator.LABEL; }
  getAddonFee() { return ColdChainDecorator.FEE; }
}

export const DECORATOR_CATALOG = [
  InsuranceDecorator,
  FragileHandlingDecorator,
  SignatureRequiredDecorator,
  ColdChainDecorator,
];

const DECORATOR_MAP = new Map(DECORATOR_CATALOG.map((Cls) => [Cls.KEY, Cls]));

/**
 * Dynamically wraps a live Parcel instance with each selected ConcreteDecorator.
 * @param {import('./parcelFactory.js').Parcel} baseParcel
 * @param {string[]} addonKeys
 * @param {{trace?: boolean, toggledKey?: string|null, toggledChecked?: boolean}} [options]
 */
export function wrapParcelWithDecorators(baseParcel, addonKeys = []) {
  let current = baseParcel;
  for (const key of addonKeys) {
    const DecoratorCls = DECORATOR_MAP.get(key);
    if (DecoratorCls) {
      current = new DecoratorCls(current);
    }
  }
  return current;
}
