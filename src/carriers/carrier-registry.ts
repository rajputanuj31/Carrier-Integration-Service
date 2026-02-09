import { CarrierCode } from '../types';
import { CarrierError } from '../errors';
import { CarrierProvider } from './carrier.interface';

/**
 * Registry that maps carrier codes to their provider implementations.
 * New carriers are added by calling register() -- no existing code changes needed.
 */
export class CarrierRegistry {
  private providers = new Map<CarrierCode, CarrierProvider>();

  register(provider: CarrierProvider): void {
    this.providers.set(provider.code, provider);
  }

  get(code: CarrierCode): CarrierProvider {
    const provider = this.providers.get(code);
    if (!provider) {
      throw CarrierError.carrierNotFound(code);
    }
    return provider;
  }

  getRegisteredCarriers(): CarrierCode[] {
    return Array.from(this.providers.keys());
  }
}
