import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { ClockModule } from './common/clock/clock.module';
import { validateEnv } from './config';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { BattleSessionsModule } from './modules/battle-sessions/battle-sessions.module';
import { BondsModule } from './modules/bonds/bonds.module';
import { CatRaceModule } from './modules/cat-race/cat-race.module';
import { CharactersModule } from './modules/characters/characters.module';
import { ClassSurveyModule } from './modules/class-survey/class-survey.module';
import { DiscordBotModule } from './modules/discord-bot/discord-bot.module';
import { GuildsModule } from './modules/guilds/guilds.module';
import { HealthModule } from './modules/health/health.module';
import { PovModule } from './modules/pov/pov.module';
import { TacticsModule } from './modules/tactics/tactics.module';
import { TeamBuilderModule } from './modules/team-builder/team-builder.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: ['.env.local', '.env'],
    }),
    ClockModule,
    PrismaModule,
    HealthModule,
    AuditModule,
    AuthModule,
    GuildsModule,
    BattleSessionsModule,
    CharactersModule,
    AttendanceModule,
    BondsModule,
    ClassSurveyModule,
    TeamBuilderModule,
    TacticsModule,
    CatRaceModule,
    PovModule,
    DiscordBotModule,
  ],
})
export class AppModule {}
