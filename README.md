# Carrier Integration Service

A production-style, extensible shipping carrier integration service in TypeScript that wraps the UPS Rating API to fetch normalized shipping rates.

## Quick Start

```bash
# Install dependencies
npm install

# Copy env file and fill in your UPS credentials (not required to run tests)
cp .env.example .env

# Run tests
npm test

# Build
npm run build
```

## Project Structure

```
src/
  config.ts                         # Env config loaded and validated with Zod
  errors.ts                         # CarrierError class with structured error codes
  types.ts                          # All domain types + Zod validation schemas
  carriers/
    carrier.interface.ts             # CarrierProvider interface (extensibility point)
    carrier-registry.ts              # Maps carrier codes to provider implementations
    ups/
      ups.types.ts                   # UPS-specific API request/response shapes
      ups.auth.ts                    # OAuth 2.0 client-credentials flow
      ups.mapper.ts                  # Domain <-> UPS payload mapping
      ups.provider.ts                # Implements CarrierProvider for UPS
  services/
    shipping.service.ts              # Public API: validates input and delegates
  index.ts                          # Barrel exports
tests/
  fixtures/                         # Realistic UPS JSON responses from API docs
  helpers/                          # Shared test utilities
  ups-rate.test.ts                  # Request building + response parsing tests
  ups-auth.test.ts                  # Token lifecycle tests (acquire, reuse, refresh)
  ups-errors.test.ts                # Error handling tests (4xx, 5xx, timeout, malformed)
```

## Design Decisions

### Adapter Pattern for Carrier Extensibility

The core abstraction is the `CarrierProvider` interface:

```typescript
interface CarrierProvider {
  readonly code: CarrierCode;
  getRates(request: RateRequest): Promise<RateQuote[]>;
}
```

Each carrier (UPS, FedEx, etc.) implements this interface. A `CarrierRegistry` maps carrier codes to providers. **Adding a new carrier means creating a new folder under `src/carriers/` and implementing the interface** -- zero changes to existing code.

### Two Type Boundaries (Anti-Corruption Layer)

- **Domain types** (`src/types.ts`): `Address`, `Package`, `RateRequest`, `RateQuote` -- what callers see. Carrier-agnostic.
- **UPS types** (`src/carriers/ups/ups.types.ts`): Mirror the UPS Rating API v2409 OpenAPI spec exactly. Never leak outside the UPS module.
- **Mappers** (`ups.mapper.ts`): Sit at the boundary, converting between domain and UPS formats.

This ensures callers never depend on UPS-specific shapes, and UPS quirks don't infect the domain.

### Zod for Dual Types + Runtime Validation

Zod schemas serve double duty:
1. **TypeScript types** are inferred from schemas via `z.infer<>` -- single source of truth.
2. **Runtime validation** happens before any external call -- invalid data never hits UPS.

### OAuth 2.0 Token Lifecycle

The `UPSAuthClient` handles the full OAuth 2.0 client-credentials flow transparently:
- Acquires token on first request
- Caches and reuses valid tokens
- Refreshes 60 seconds before expiry (buffer to avoid edge-case failures)
- Callers never manage tokens

### Structured Error Handling

All errors are wrapped in `CarrierError` with:
- `code`: Typed error code enum (AUTH_FAILED, RATE_LIMITED, TIMEOUT, etc.)
- `httpStatus`: Original HTTP status when applicable
- `carrier`: Which carrier caused the error
- `retryable`: Whether the caller should retry
- `details`: Raw error data for debugging

No swallowed exceptions. Every failure mode (timeout, 4xx, 5xx, malformed response, auth failure) produces a meaningful, typed error.

### Dependency Injection for Testability

The UPS provider accepts an Axios instance, making it trivial to stub HTTP in tests. All 15 integration tests run with mocked HTTP -- no live API calls needed.

## Usage Example

```typescript
import {
  ShippingService,
  CarrierRegistry,
  UPSCarrierProvider,
  getConfig,
  CarrierCode,
  ServiceLevel,
  WeightUnit,
  DimensionUnit,
} from './src';

const config = getConfig();
const registry = new CarrierRegistry();
registry.register(new UPSCarrierProvider(config));

const service = new ShippingService(registry);

const quotes = await service.getRates(CarrierCode.UPS, {
  origin: {
    street: ['100 Main St'],
    city: 'TIMONIUM',
    stateProvince: 'MD',
    postalCode: '21093',
    countryCode: 'US',
  },
  destination: {
    street: ['200 Elm St'],
    city: 'Alpharetta',
    stateProvince: 'GA',
    postalCode: '30005',
    countryCode: 'US',
  },
  packages: [{
    weight: { value: 5, unit: WeightUnit.LBS },
    dimensions: { length: 10, width: 8, height: 6, unit: DimensionUnit.IN },
  }],
  // Omit serviceLevel to get all available services (Shop mode)
  // Or specify one for a single rate (Rate mode):
  serviceLevel: ServiceLevel.GROUND,
});

console.log(quotes);
// [{
//   carrier: 'UPS',
//   serviceLevel: 'GROUND',
//   serviceName: 'UPS Ground',
//   totalCharge: 11.30,
//   currency: 'USD',
//   guaranteed: false,
// }]
```

## Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run a specific test file
npx jest tests/ups-auth.test.ts
```

## What I Would Improve Given More Time

- **Retry with exponential backoff** -- Automatically retry transient failures (timeouts, 5xx, rate limits) with configurable backoff.
- **Circuit breaker** -- Prevent cascading failures when a carrier API is consistently down.
- **Logging** -- Structured logging (e.g. pino/winston) for request/response tracing and debugging.
- **FedEx / USPS implementation** -- Demonstrate the extensibility by adding a second carrier.
- **Additional UPS operations** -- Tracking, label purchase, address validation following the same operation pattern.
- **Rate caching** -- Cache rate quotes for identical requests with a TTL to reduce API calls.
- **Request idempotency** -- Idempotency keys for operations with side effects (label purchase).
- **OpenTelemetry instrumentation** -- Distributed tracing for production observability.
- **Rate limiting on our side** -- Client-side rate limiting to stay within carrier API limits proactively.
# Carrier-Integration-Service
