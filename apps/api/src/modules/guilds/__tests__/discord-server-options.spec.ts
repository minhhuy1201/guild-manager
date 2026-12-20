import {
  toChannelOptions,
  toRoleOptions,
  type ServerChannel,
  type ServerRole,
} from '../discord-server-options';

const SERVER_ID = '100000000000000000';

/**
 * A role as Discord lists it.
 * @param overrides - Fields to change
 * @returns The role
 */
function role(overrides: Partial<ServerRole>): ServerRole {
  return {
    id: '200000000000000001',
    name: 'Role',
    position: 1,
    managed: false,
    ...overrides,
  };
}

/**
 * A channel as Discord lists it.
 * @param overrides - Fields to change
 * @returns The channel
 */
function channel(overrides: Partial<ServerChannel>): ServerChannel {
  return {
    id: '300000000000000001',
    type: 0,
    name: 'kenh',
    position: 0,
    parent_id: null,
    ...overrides,
  };
}

describe('toRoleOptions', () => {
  it('xếp role cao nhất lên đầu, như danh sách role của Discord', () => {
    const roles = [
      role({ id: '1', name: 'Thấp', position: 1 }),
      role({ id: '2', name: 'Cao', position: 5 }),
    ];

    expect(toRoleOptions(SERVER_ID, roles)).toEqual([
      { id: '2', name: 'Cao' },
      { id: '1', name: 'Thấp' },
    ]);
  });

  it('bỏ @everyone và role do integration quản lý: không ai được gán chúng làm role bang hay role phái', () => {
    const roles = [
      role({ id: SERVER_ID, name: '@everyone', position: 0 }),
      role({ id: '3', name: 'Bot', managed: true }),
      role({ id: '4', name: 'Giang Hồ' }),
    ];

    expect(toRoleOptions(SERVER_ID, roles)).toEqual([
      { id: '4', name: 'Giang Hồ' },
    ]);
  });
});

describe('toChannelOptions', () => {
  it('chỉ giữ kênh chữ và kênh thông báo, kèm tên danh mục', () => {
    const channels = [
      channel({ id: 'cat', type: 4, name: 'Bang hội', position: 0 }),
      channel({ id: 'text', type: 0, name: 'bang-chien', parent_id: 'cat' }),
      channel({ id: 'news', type: 5, name: 'thong-bao', position: 1 }),
      channel({ id: 'voice', type: 2, name: 'voice' }),
      channel({ id: 'forum', type: 15, name: 'forum' }),
    ];

    expect(toChannelOptions(channels)).toEqual([
      { id: 'news', name: 'thong-bao', category: null },
      { id: 'text', name: 'bang-chien', category: 'Bang hội' },
    ]);
  });

  it('theo thứ tự trong Discord: kênh ngoài danh mục trước, rồi theo vị trí danh mục, rồi vị trí kênh', () => {
    const channels = [
      channel({ id: 'cat-b', type: 4, name: 'B', position: 2 }),
      channel({ id: 'cat-a', type: 4, name: 'A', position: 1 }),
      channel({ id: 'b1', name: 'b1', parent_id: 'cat-b', position: 0 }),
      channel({ id: 'a2', name: 'a2', parent_id: 'cat-a', position: 3 }),
      channel({ id: 'a1', name: 'a1', parent_id: 'cat-a', position: 1 }),
      channel({ id: 'top', name: 'top', position: 9 }),
    ];

    expect(toChannelOptions(channels).map((option) => option.id)).toEqual([
      'top',
      'a1',
      'a2',
      'b1',
    ]);
  });

  it('kênh không có tên hiện bằng id, để vẫn chọn được', () => {
    expect(toChannelOptions([channel({ id: '9', name: null })])).toEqual([
      { id: '9', name: '9', category: null },
    ]);
  });
});
