import {
  Global,
  Module,
  type DynamicModule,
  type INestApplication,
  type Type,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { GuildRole } from '@guild/shared/enums';
import { ZodValidationPipe } from 'nestjs-zod';

import {
  ActorLookup,
  AllExceptionsFilter,
  AuditSink,
  Clock,
  FixedClock,
  GuildDirectory,
  SystemClock,
  TOKEN_TYPE,
} from '../common';
import { PrismaModule } from '../infrastructure/prisma/prisma.module';
import { PrismaService } from '../infrastructure/prisma/prisma.service';
import { ActorLookupService } from '../modules/auth/auth.public';
import { CharactersModule } from '../modules/characters/characters.module';
import { GuildsModule } from '../modules/guilds/guilds.module';
import { GuildsService } from '../modules/guilds/guilds.public';
import { resolveTestDatabase } from './test-database';

/** The two Guilds the migration seeds; the suites act from A and aim at B. */
export const GUILD_A = 'giang-ho';
export const GUILD_B = 'lon-ton';

const SECRET = 'integration-secret-with-enough-length-0123456789';

/**
 * Stands in for AuthModule, which also wires the Discord OAuth login the suites do not exercise:
 * it provides what the guards on every protected route inject.
 */
@Global()
@Module({
  imports: [GuildsModule, CharactersModule],
  providers: [
    ActorLookupService,
    { provide: ActorLookup, useExisting: ActorLookupService },
    { provide: GuildDirectory, useExisting: GuildsService },
  ],
  exports: [ActorLookup, GuildDirectory, ActorLookupService],
})
class TestAuthModule {}

/**
 * Provides the clock every service reads "now" from, so a suite can pin the open week.
 * @param now - The moment to pin, or undefined for the real clock
 * @returns A global module exporting `Clock`
 */
function clockModule(now: Date | undefined): DynamicModule {
  return {
    module: class TestClockModule {},
    global: true,
    providers: [
      {
        provide: Clock,
        useValue: now ? new FixedClock(now) : new SystemClock(),
      },
    ],
    exports: [Clock],
  };
}

/** A response as a suite reads it. */
export interface SentResponse {
  status: number;
  json: unknown;
}

/** The running app of one suite, and what it needs to drive and inspect it. */
export interface IsolationApp {
  prisma: PrismaService;
  /**
   * A provider of the running app, for a rule no route reaches (the Discord bot is its only caller).
   * @param token - The provider's class
   * @returns The instance the app runs with
   */
  get<T>(token: Type<T>): T;
  /**
   * Send a request as the member holding a Discord ID; the guard reads their role and Guild from the
   * database, as in production.
   * @param discordId - Discord ID of the actor
   * @param method - HTTP method
   * @param path - Full route path, e.g. `/characters/abc`
   * @param body - JSON body, if any
   * @returns The status and the parsed body
   */
  send(
    discordId: string,
    method: string,
    path: string,
    body?: object,
  ): Promise<SentResponse>;
  close(): Promise<void>;
}

/**
 * Boot the given feature modules over the real test database, with the real guards.
 * @param features - The modules whose routes the suite calls
 * @param now - Pinned current moment; omitted means the real clock
 * @returns The running app
 */
export async function startIsolationApp(
  features: Type[],
  now?: Date,
): Promise<IsolationApp> {
  const databaseUrl = resolveTestDatabase().url;
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        ignoreEnvFile: true,
        isGlobal: true,
        load: [() => ({ DATABASE_URL: databaseUrl, DISCORD_ADMIN_IDS: '' })],
      }),
      JwtModule.register({ secret: SECRET, global: true }),
      clockModule(now),
      PrismaModule,
      TestAuthModule,
      ...features,
    ],
  }).compile();

  const jwt = moduleRef.get(JwtService);
  const prisma = moduleRef.get(PrismaService);
  const app: INestApplication = moduleRef.createNestApplication();
  // As main.ts: query and body DTOs are parsed (defaults applied) before a handler runs.
  app.useGlobalPipes(new ZodValidationPipe());
  // As main.ts: a 403 of a signed-in caller is recorded as DENIED by the filter, not an interceptor.
  app.useGlobalFilters(
    new AllExceptionsFilter(
      moduleRef.get(Clock),
      moduleRef.get(AuditSink, { strict: false }),
    ),
  );
  await app.listen(0);
  const baseUrl = await app.getUrl();

  return {
    prisma,
    get: (token) => moduleRef.get(token),
    close: () => app.close(),
    async send(discordId, method, path, body) {
      // The token's role is not trusted: the guard replaces it with the one stored today.
      const token = await jwt.signAsync({
        sub: discordId,
        role: GuildRole.MEMBER,
        type: TOKEN_TYPE.access,
      });
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: body && JSON.stringify(body),
      });
      const text = await response.text();

      return { status: response.status, json: text ? JSON.parse(text) : null };
    },
  };
}
