import type { BuiltinToolFactory } from '../tool.interface';

export const ServiceInvokeToolFactory: BuiltinToolFactory = ({ moduleRef }) => ({
  name: 'service-invoke',
  source: 'builtin',
  description: 'Invoke a method on a Nest service registered with a string token',
  inputSchema: {
    type: 'object',
    properties: {
      service: { type: 'string', description: 'Nest provider string token' },
      method: { type: 'string', description: 'Service method name' },
      args: { type: 'array', items: {}, description: 'Positional method arguments' },
    },
    required: ['service', 'method'],
    additionalProperties: false,
  },
  async execute(input: unknown): Promise<unknown> {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new Error('Service invocation input must be an object');
    }
    const { service, method, args } = input as { service?: unknown; method?: unknown; args?: unknown };
    if (typeof service !== 'string' || !service.trim() || typeof method !== 'string' || !method.trim()) {
      throw new Error('A service token and method name are required');
    }
    if (args !== undefined && !Array.isArray(args)) throw new Error('Service method arguments must be an array');
    if (['constructor', '__proto__', 'prototype'].includes(method)) throw new Error('Invalid service method');

    const instance: unknown = moduleRef.get(service, { strict: false });
    if (!instance || (typeof instance !== 'object' && typeof instance !== 'function')) {
      throw new Error(`Service not found: ${service}`);
    }
    const fn = (instance as Record<string, unknown>)[method];
    if (typeof fn !== 'function' || method in Object.prototype) {
      throw new Error(`Service method not found: ${service}.${method}`);
    }
    return await fn.apply(instance, args ?? []);
  },
});
