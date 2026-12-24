import { commandDefinitions } from '../commands';
import type {
  SlashCommandDefinition,
  SlashCommandOption,
} from '../commands/command.types';
import { GUILD_CHOICES, GUILD_OPTION } from '../guild-option';

/**
 * The options of a command, or of its subcommands when it has them.
 * @param definition - The registered command
 * @returns One option list per place the command takes arguments
 */
function optionLists(
  definition: SlashCommandDefinition,
): SlashCommandOption[][] {
  const options = definition.options ?? [];
  const subcommands = options.filter((option) => option.type === 1);

  return subcommands.length > 0
    ? subcommands.map((subcommand) => subcommand.options ?? [])
    : [options];
}

describe('option bang', () => {
  it.each([
    'thong-bao',
    'nhac-diem-danh',
    // 'khao-sat-luu-phai', off the bot for now, see commands/index.ts
    'cau-hinh-kenh',
    'diem-danh-ho',
    'chao-mung',
  ])('/%s khai báo bang tuỳ chọn, với đủ hai bang', (name) => {
    const definition = commandDefinitions.find(
      (command) => command.name === name,
    );

    expect(definition).toBeDefined();
    for (const options of optionLists(definition!)) {
      expect(options.find((option) => option.name === GUILD_OPTION)).toEqual(
        expect.objectContaining({ required: false, choices: GUILD_CHOICES }),
      );
    }
  });

  it('có hai bang, mỗi bang một tên hiển thị', () => {
    expect(GUILD_CHOICES).toEqual([
      { name: 'Mèo Mập Giang Hồ', value: 'giang-ho' },
      { name: 'Mèo Mập Lon Ton', value: 'lon-ton' },
    ]);
  });
});
