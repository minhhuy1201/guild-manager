import { Module } from '@nestjs/common';

import { CatRaceController } from './cat-race.controller';
import {
  CAT_RACE_RANDOM_INT,
  CatRaceService,
  cryptoRandomInt,
} from './cat-race.service';

/** The cat race prize draw: behind the CAT_RACE capability, one Guild's events at a time. */
@Module({
  controllers: [CatRaceController],
  providers: [
    CatRaceService,
    { provide: CAT_RACE_RANDOM_INT, useValue: cryptoRandomInt },
  ],
  exports: [CatRaceService],
})
export class CatRaceModule {}
