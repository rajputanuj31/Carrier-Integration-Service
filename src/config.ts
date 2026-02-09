import dotenv from 'dotenv';
import { z } from 'zod/v4';

dotenv.config();

const ConfigSchema = z.object({
  ups: z.object({
    clientId: z.string().min(1, 'UPS_CLIENT_ID is required'),
    clientSecret: z.string().min(1, 'UPS_CLIENT_SECRET is required'),
    accountNumber: z.string().default(''),
    baseUrl: z.string().url().default('https://onlinetools.ups.com'),
  }),
});

export type Config = z.infer<typeof ConfigSchema>;

let cachedConfig: Config | null = null;

/**
 * Loads and validates configuration from environment variables.
 * Caches the result after first successful load.
 */
export function getConfig(): Config {
  if (cachedConfig) return cachedConfig;

  const result = ConfigSchema.safeParse({
    ups: {
      clientId: process.env.UPS_CLIENT_ID,
      clientSecret: process.env.UPS_CLIENT_SECRET,
      accountNumber: process.env.UPS_ACCOUNT_NUMBER ?? '',
      baseUrl: process.env.UPS_BASE_URL ?? 'https://onlinetools.ups.com',
    },
  });

  if (!result.success) {
    const formatted = z.prettifyError(result.error);
    throw new Error(`Invalid configuration:\n${formatted}`);
  }

  cachedConfig = result.data;
  return cachedConfig;
}

/** Reset cached config -- useful for testing */
export function resetConfig(): void {
  cachedConfig = null;
}
