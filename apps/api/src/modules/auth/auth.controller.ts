import {
  Body,
  Controller,
  Get,
  GoneException,
  Param,
  Post,
  Query,
  Redirect,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AuthTokens,
  GuildId,
  PendingRegistration,
  SessionUser,
} from '@guild/shared/schemas';

import {
  CurrentGuild,
  CurrentUser,
  JwtAuthGuard,
  type JwtPayload,
} from '../../common';
import { AuthService } from './auth.service';
import { CompleteRegistrationDto } from './dto/complete-registration.dto';
import { DiscordExchangeDto } from './dto/discord-exchange.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /**
   * Start the login flow: send the user to Discord's authorize page.
   * @param redirect - Path to return to after login
   * @returns A redirect instruction for Nest
   */
  @Get('discord')
  @Redirect()
  @ApiOperation({ summary: 'Mở đăng nhập bằng Discord' })
  async discord(
    @Query('redirect') redirect?: string,
  ): Promise<{ url: string }> {
    return { url: await this.auth.authorizeUrl(redirect) };
  }

  /**
   * Handle Discord's callback and send the user back to the web app.
   * Every failure becomes a redirect carrying an error code — the browser is mid-redirect-chain.
   * @param query - code, state or error as Discord attached them
   * @returns A redirect instruction for Nest
   */
  @Get('discord/callback')
  @Redirect()
  @ApiOperation({ summary: 'Callback OAuth2 của Discord' })
  async discordCallback(
    @Query() query: { code?: string; state?: string; error?: string },
  ): Promise<{ url: string }> {
    return { url: await this.auth.handleCallback(query) };
  }

  /**
   * Trade the one-time code for a JWT pair.
   * @param body - Code taken from the callback page's query string
   * @returns The token pair and session info
   */
  @Post('discord/exchange')
  @ApiOperation({ summary: 'Đổi mã đăng nhập lấy token' })
  exchange(@Body() body: DiscordExchangeDto): Promise<AuthTokens> {
    return this.auth.exchange(body);
  }

  /**
   * What the "Hoàn tất hồ sơ" page prefills for a pending registration. Does not consume the token.
   * @param token - The pending-registration token from the page's URL
   * @returns The Guild being joined and the prefilled name and class
   */
  @Get('register/:token')
  @ApiOperation({ summary: 'Thông tin bước hoàn tất hồ sơ' })
  pendingRegistration(
    @Param('token') token: string,
  ): Promise<PendingRegistration> {
    return this.auth.pendingRegistration(token);
  }

  /**
   * Create the member the player confirmed and sign them in. The token works once.
   * @param body - The token and the confirmed in-game name and class
   * @returns The token pair and session info
   */
  @Post('register')
  @ApiOperation({ summary: 'Hoàn tất hồ sơ và đăng nhập' })
  completeRegistration(
    @Body() body: CompleteRegistrationDto,
  ): Promise<AuthTokens> {
    return this.auth.completeRegistration(body);
  }

  /**
   * Trade a valid refresh token for a new token pair.
   * @param body - The current refresh token
   * @returns The new token pair and session info
   */
  @Post('refresh')
  @ApiOperation({ summary: 'Cấp lại token từ refresh token' })
  refresh(@Body() body: RefreshTokenDto): Promise<AuthTokens> {
    return this.auth.refresh(body);
  }

  /**
   * Session info for the access token in use.
   * @param user - JWT payload attached by JwtAuthGuard
   * @param guildId - The request's active Guild
   * @returns Discord ID, role, the character bound to the account and its Guilds
   */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Thông tin phiên đang đăng nhập' })
  me(
    @CurrentUser() user: JwtPayload,
    @CurrentGuild() guildId: GuildId,
  ): Promise<SessionUser> {
    return this.auth.me(user, guildId);
  }

  /**
   * The old username/password login route.
   * Kept temporarily so a cached old web build does not get a confusing error while the two apps
   * deploy out of step; delete in the next cleanup once both are live.
   * @returns Never returns
   * @throws GoneException always
   */
  @Post('login')
  @ApiOperation({
    summary: 'Đã ngừng — đăng nhập nay dùng Discord',
    deprecated: true,
  })
  login(): never {
    throw new GoneException(
      'Cách đăng nhập đã thay đổi, vui lòng tải lại trang.',
    );
  }
}
