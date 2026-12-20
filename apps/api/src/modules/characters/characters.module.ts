import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { GuildsModule } from '../guilds/guilds.module';
import { CharactersController } from './characters.controller';
import { CharactersService } from './characters.service';

/** Member management module: CRUD over guild characters, admins only. */
@Module({
  // An Admin moving a member checks the Guild exists; a Guild move at sign-in is audited.
  imports: [AuditModule, GuildsModule],
  controllers: [CharactersController],
  providers: [CharactersService],
  exports: [CharactersService],
})
export class CharactersModule {}
