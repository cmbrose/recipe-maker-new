describe('client-side Zod configuration', () => {
  it('validates without probing eval', async () => {
    Object.defineProperty(globalThis, 'window', { value: {}, configurable: true });
    try {
      await jest.isolateModulesAsync(async () => {
        const { z } = await import('@/lib/zod-client');
        const schema = z.object({ name: z.string().min(1) });
        const probe = jest.spyOn(globalThis, 'Function');
        try {
          expect(schema.safeParse({ name: 'Recipe' }).success).toBe(true);
          expect(schema.safeParse({ name: '' }).success).toBe(false);
          expect(probe).not.toHaveBeenCalled();
        } finally {
          probe.mockRestore();
        }
      });
    } finally {
      Reflect.deleteProperty(globalThis, 'window');
    }
  });
});
