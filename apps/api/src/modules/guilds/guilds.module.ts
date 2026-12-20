import { Module } from '@nestjs/common';

import { DiscordServerClient } from './discord-server.client';
import { GuildsController } from './guilds.controller';
import { GuildsService } from './guilds.service';

/** The Guilds of the Federation: the rows and their Discord configuration. */
@Module({
  controllers: [GuildsController],
  providers: [GuildsService, DiscordServerClient],
  exports: [GuildsService],
})
export class GuildsModule {}
