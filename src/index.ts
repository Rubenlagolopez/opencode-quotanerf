import { Plugin } from '@opencode/plugin';
import { createCollector } from './collector.ts';
import { QuotaNerfRpc } from './rpc.ts';

const collector = createCollector();
const message = (error: unknown) => (error instanceof Error ? error.message : 'Unexpected collector error.');

export default Plugin.define({
  id: 'quotanerf',
  async setup(ctx) {
    await ctx.rpc.register(QuotaNerfRpc, {
      status: async (_input, context) => {
        try {
          return await collector.status(context.signal);
        } catch (error) {
          return context.error('failed', message(error), { message: message(error) });
        }
      },
      preview: async (_input, context) => {
        try {
          return await collector.preview(context.signal);
        } catch (error) {
          return context.error('failed', message(error), { message: message(error) });
        }
      },
      sync: async (_input, context) => {
        try {
          return await collector.sync();
        } catch (error) {
          return context.error('failed', message(error), { message: message(error) });
        }
      },
      enable: async (input, context) => {
        try {
          return await collector.enable((input as { updates: boolean }).updates);
        } catch (error) {
          return context.error('failed', message(error), { message: message(error) });
        }
      },
      disable: async (_input, context) => {
        try {
          return await collector.disable();
        } catch (error) {
          return context.error('failed', message(error), { message: message(error) });
        }
      },
    });
  },
});
