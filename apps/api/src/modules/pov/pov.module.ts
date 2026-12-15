import { Module } from '@nestjs/common';

import { BattleSessionsModule } from '../battle-sessions/battle-sessions.module';
import { CharactersModule } from '../characters/characters.module';
import { TeamBuilderModule } from '../team-builder/team-builder.module';
import { PovController } from './pov.controller';
import { PovService } from './pov.service';

/** POV module: members' per-match recordings, who may see them, and who opened them. */
@Module({
  imports: [BattleSessionsModule, CharactersModule, TeamBuilderModule],
  controllers: [PovController],
  providers: [PovService],
  // The Discord bot submits and answers Insight through this same service, so the POV rules live
  // in exactly one place.
  exports: [PovService],
})
export class PovModule {}
