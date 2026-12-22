import { Injectable } from '@nestjs/common';
import knexFactory from 'knex';
import { ConfigService } from '../config/config.service';

@Injectable()
export class DatabaseProvider {
  readonly knex?: ReturnType<typeof knexFactory>;

  constructor(configService: ConfigService) {
    const db = configService.get('db');
    if (!db) {
      return;
    }
    this.knex = knexFactory(db as knexFactory.Config);
  }
}
