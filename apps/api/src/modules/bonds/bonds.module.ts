import { Module } from '@nestjs/common';

import { CharactersModule } from '../characters/characters.module';
import { BondsController } from './bonds.controller';
import { BondsService } from './bonds.service';

/** Bonds module: which members have a "Nhất Tuyến Khiên" with each other. */
@Module({
  imports: [CharactersModule],
  controllers: [BondsController],
  providers: [BondsService],
  // The Discord bot declares Bonds through this same service.
  exports: [BondsService],
})
export class BondsModule {}
