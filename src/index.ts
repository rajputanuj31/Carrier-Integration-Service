// ─── Public API ──────────────────────────────────────────────────────────────

export { ShippingService } from './services/shipping.service';
export { CarrierRegistry } from './carriers/carrier-registry';
export { UPSCarrierProvider } from './carriers/ups/ups.provider';
export { getConfig, resetConfig } from './config';
export { CarrierError, CarrierErrorCode } from './errors';
export {
  CarrierCode,
  ServiceLevel,
  WeightUnit,
  DimensionUnit,
  type Address,
  type Package,
  type RateRequest,
  type RateQuote,
} from './types';

// ─── Carrier Provider Interface (for implementors) ──────────────────────────
export type { CarrierProvider } from './carriers/carrier.interface';
