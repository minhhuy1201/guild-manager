import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

import type { AppConfigService } from '../../config';
import { ActorLookup, GuildDirectory } from '../../common';
import { CharactersModule } from '../characters/characters.module';
import { GuildsModule } from '../guilds/guilds.module';
import { GuildsService } from '../guilds/guilds.public';
import { ActorLookupService } from './actor-lookup.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

/**
 * Login module: Discord OAuth2 authentication and JWT issuance.
 * JwtModule registers with `global: true` so JwtAuthGuard (in `common/`) can inject JwtService and
 * no module protecting an endpoint has to import it again. The module is global for the same reason:
 * it provides `ActorLookup` and `GuildDirectory`, which `JwtAuthGuard` injects on every protected
 * route.
 */
@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      /**
       * Take the JWT signing key from the AUTH_SECRET environment variable.
       * @param config - ConfigService validated against envSchema
       * @returns JwtModule options
       */
      useFactory: (config: AppConfigService) => ({
        secret: config.get('AUTH_SECRET', { infer: true }),
      }),
    }),
    // AuthService looks Characters up by Discord ID — identity lives in the characters module.
    CharactersModule,
    // The request guard checks an Admin's requested Guild against the Guild rows.
    GuildsModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    ActorLookupService,
    { provide: ActorLookup, useExisting: ActorLookupService },
    { provide: GuildDirectory, useExisting: GuildsService },
  ],
  exports: [ActorLookup, GuildDirectory, ActorLookupService],
})
export class AuthModule {}
