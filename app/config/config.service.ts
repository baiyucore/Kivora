import { Inject, Injectable } from '@nestjs/common';
import { createRequire } from 'module';
import path from 'path';
import { BOOTSTRAP_OPTIONS, BootstrapOptions } from './bootstrap-options';

const runtimeRequire = createRequire(__filename);

type ConfigMap = Record<string, unknown>;

function mergeAiConfig(base: unknown, overlay: unknown): unknown {
  if (!base || typeof base !== 'object' || Array.isArray(base) ||
      !overlay || typeof overlay !== 'object' || Array.isArray(overlay)) return overlay;
  const merged: ConfigMap = { ...base as ConfigMap };
  for (const [key, value] of Object.entries(overlay as ConfigMap)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    merged[key] = key in merged ? mergeAiConfig(merged[key], value) : value;
  }
  return merged;
}

function loadOptional(filePath: string, label: string): ConfigMap {
  try {
    return runtimeRequire(filePath);
  } catch {
    console.log(label);
    return {};
  }
}

function mergeConfig(options: BootstrapOptions): ConfigMap {
  const frameworkDefault = runtimeRequire(
    path.resolve(__dirname, '../../config/config.default.js'),
  ) as ConfigMap;
  const businessConfigDir = path.resolve(process.cwd(), 'config');
  const businessDefault = loadOptional(
    path.join(businessConfigDir, 'config.default.js'),
    '[exception] default.config file exception',
  );

  let envFile: string | undefined;
  if (process.env._ENV === 'local') {
    envFile = 'config.local.js';
  } else if (process.env._ENV === 'beta') {
    envFile = 'config.beta.js';
  } else if (process.env._ENV === 'production') {
    envFile = 'config.prod.js';
  }

  const envOverlay = envFile
    ? loadOptional(
        path.join(businessConfigDir, envFile),
        '[exception] env.config file exception',
      )
    : {};

  const merged: ConfigMap = {
    ...frameworkDefault,
    ...businessDefault,
    ...envOverlay,
  };
  if (frameworkDefault.ai !== undefined || businessDefault.ai !== undefined || envOverlay.ai !== undefined) {
    let ai = frameworkDefault.ai;
    if (businessDefault.ai !== undefined) ai = mergeAiConfig(ai, businessDefault.ai);
    if (envOverlay.ai !== undefined) ai = mergeAiConfig(ai, envOverlay.ai);
    merged.ai = ai;
  }
  if (options.name !== undefined) {
    merged.name = options.name;
  }
  if (options.homePage !== undefined) {
    merged.homePage = options.homePage;
  }
  return merged;
}

@Injectable()
export class ConfigService {
  private readonly config: ConfigMap;
  private readonly bootstrapOptions: BootstrapOptions;

  constructor(@Inject(BOOTSTRAP_OPTIONS) options: BootstrapOptions) {
    this.bootstrapOptions = options ?? {};
    this.config = mergeConfig(this.bootstrapOptions);
  }

  getBootstrapOptions(): BootstrapOptions {
    return this.bootstrapOptions;
  }

  get(key: string): unknown {
    if (Object.prototype.hasOwnProperty.call(this.config, key) || !key.includes('.')) {
      return this.config[key];
    }

    let current: unknown = this.config;
    for (const part of key.split('.')) {
      if (typeof current !== 'object' || current === null) {
        return undefined;
      }
      current = (current as Record<string, unknown>)[part];
    }
    return current;
  }

  isLocal(): boolean {
    return process.env._ENV === 'local';
  }

  isBeta(): boolean {
    return process.env._ENV === 'beta';
  }

  isProduction(): boolean {
    return process.env._ENV === 'production';
  }
}
