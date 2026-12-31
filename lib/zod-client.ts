import { z } from 'zod';

// Zod's eval capability probe violates the production CSP even when caught.
if (typeof window !== 'undefined') z.config({ jitless: true });

export { z };
