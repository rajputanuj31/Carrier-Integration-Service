import { z } from 'zod/v4';

// ─── Enums ───────────────────────────────────────────────────────────────────

export enum CarrierCode {
  UPS = 'UPS',
  FEDEX = 'FEDEX',
  USPS = 'USPS',
  DHL = 'DHL',
}

export enum ServiceLevel {
  GROUND = 'GROUND',
  NEXT_DAY_AIR = 'NEXT_DAY_AIR',
  SECOND_DAY_AIR = 'SECOND_DAY_AIR',
  THREE_DAY_SELECT = 'THREE_DAY_SELECT',
  STANDARD = 'STANDARD',
  WORLDWIDE_EXPRESS = 'WORLDWIDE_EXPRESS',
  WORLDWIDE_EXPEDITED = 'WORLDWIDE_EXPEDITED',
  WORLDWIDE_SAVER = 'WORLDWIDE_SAVER',
}

export enum WeightUnit {
  LBS = 'LBS',
  KGS = 'KGS',
}

export enum DimensionUnit {
  IN = 'IN',
  CM = 'CM',
}

// ─── Zod Schemas ─────────────────────────────────────────────────────────────

export const AddressSchema = z.object({
  street: z.array(z.string().min(1)).min(1).max(3),
  city: z.string().min(1),
  stateProvince: z.string().min(1),
  postalCode: z.string().min(1),
  countryCode: z.string().length(2),
});

export const PackageSchema = z.object({
  weight: z.object({
    value: z.number().positive(),
    unit: z.nativeEnum(WeightUnit),
  }),
  dimensions: z.object({
    length: z.number().positive(),
    width: z.number().positive(),
    height: z.number().positive(),
    unit: z.nativeEnum(DimensionUnit),
  }),
});

export const RateRequestSchema = z.object({
  origin: AddressSchema,
  destination: AddressSchema,
  packages: z.array(PackageSchema).min(1),
  serviceLevel: z.nativeEnum(ServiceLevel).optional(),
  shipperAccountNumber: z.string().optional(),
});

export const RateQuoteSchema = z.object({
  carrier: z.nativeEnum(CarrierCode),
  serviceLevel: z.nativeEnum(ServiceLevel),
  serviceName: z.string(),
  totalCharge: z.number(),
  currency: z.string(),
  transitDays: z.number().optional(),
  guaranteed: z.boolean(),
});

// ─── Types (inferred from schemas) ──────────────────────────────────────────

export type Address = z.infer<typeof AddressSchema>;
export type Package = z.infer<typeof PackageSchema>;
export type RateRequest = z.infer<typeof RateRequestSchema>;
export type RateQuote = z.infer<typeof RateQuoteSchema>;
