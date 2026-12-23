import { Rpc } from '@opencode/plugin/rpc';

const nothing = { type: 'object', additionalProperties: false } as const;
const anyObject = { type: 'object', additionalProperties: true } as const;
const errors = {
  failed: {
    type: 'object',
    properties: { message: { type: 'string' } },
    required: ['message'],
    additionalProperties: false,
  },
} as const;

/** Collector controls. They run on the OpenCode server, which may be a different machine from the terminal. */
export const QuotaNerfRpc = Rpc.define({
  id: 'quotanerf',
  methods: {
    status: { input: nothing, output: anyObject, errors },
    preview: { input: nothing, output: anyObject, errors },
    sync: { input: nothing, output: anyObject, errors },
    enable: {
      input: {
        type: 'object',
        properties: { updates: { type: 'boolean' } },
        required: ['updates'],
        additionalProperties: false,
      },
      output: anyObject,
      errors,
    },
    disable: { input: nothing, output: anyObject, errors },
  },
  events: {},
});
