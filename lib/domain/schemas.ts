import { z } from '@/lib/zod-client';

export const DocumentIdSchema = z.string()
  .regex(/^[a-f0-9]{24}$/i, 'ID must be a 24-character hexadecimal document ID');

export function domainNameSchema(label: string) {
  return z.string()
    .min(1, `${label} is required`)
    .max(200, 'Name is too long')
    .refine(value => value.trim().length > 0, `${label} is required`);
}

export const HttpUrlSchema = z.url({ protocol: /^https?$/ });
export const OptionalHttpUrlSchema = HttpUrlSchema.optional().or(z.literal(''));

export function uniqueArraySchema<S extends z.ZodType>(
  itemSchema: S,
  options: {
    key?: (item: z.output<S>) => unknown;
    message: string;
  },
) {
  const keyFor = options.key ?? ((item: z.output<S>) => item);

  const arraySchema = z.array(itemSchema);
  return arraySchema.superRefine((items, context) => {
    const seen = new Set<unknown>();
    for (const [index, item] of items.entries()) {
      const key = keyFor(item);
      if (seen.has(key)) {
        context.addIssue({
          code: 'custom',
          path: [index],
          message: options.message,
        });
      }
      seen.add(key);
    }
  });
}

export const UniqueDocumentIdsSchema = uniqueArraySchema(DocumentIdSchema, {
  key: id => id.toLowerCase(),
  message: 'Document IDs must be unique',
});
