import { Injectable } from '@nestjs/common';
import { createRequire } from 'module';
import path from 'path';

const runtimeRequire = createRequire(__filename);

export interface ModelEntry {
  model?: Record<string, unknown>;
  project: Record<string, Record<string, unknown>>;
}

@Injectable()
export class ModelService {
  private readonly modelList: ModelEntry[];

  constructor() {
    const loadModel = runtimeRequire(path.resolve(__dirname, '../../../model/index.js'));
    this.modelList = loadModel({});
  }

  getAll(): ModelEntry[] {
    return this.modelList;
  }
}
