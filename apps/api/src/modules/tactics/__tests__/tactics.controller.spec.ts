import { Capability } from '@guild/shared/enums';

import { CapabilityGuard, JwtAuthGuard } from '../../../common';
import { accessOf } from '../../../__tests__/guards-of';
import { emptyScene } from '../tactics.codec';
import { TacticsController } from '../tactics.controller';

const GUILD = 'lon-ton';

/**
 * Guards Nest would apply to one handler of this controller.
 * @param handler - Name of the handler method
 * @returns The guards attached to it, empty when it has none
 */
function guardsOf(handler: keyof TacticsController): unknown[] {
  // Metadata is read off the method reference and the method is never called, so the usual
  // unbound-method hazard does not apply here.
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const method = TacticsController.prototype[handler] as object;

  return (Reflect.getMetadata('__guards__', method) ?? []) as unknown[];
}

describe('TacticsController', () => {
  const service = {
    list: jest.fn(),
    get: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    saveStages: jest.fn(),
    remove: jest.fn(),
    listInsignia: jest.fn(),
    renameInsignia: jest.fn(),
    resetInsignia: jest.fn(),
    listPresets: jest.fn(),
    createPreset: jest.fn(),
    removePreset: jest.fn(),
  };
  const controller = new TacticsController(service as never);

  it('requires a session for the whole controller', () => {
    expect(Reflect.getMetadata('__guards__', TacticsController)).toContain(
      JwtAuthGuard,
    );
  });

  it.each([
    'create',
    'update',
    'saveStages',
    'remove',
    'createPreset',
    'removePreset',
    'renameInsignia',
    'resetInsignia',
  ] as const)(
    'guards the write handler %s with the tactics Capability',
    (handler) => {
      expect(guardsOf(handler)).toContain(CapabilityGuard);
      expect(accessOf(TacticsController, handler)).toEqual({
        kind: 'capability',
        capability: Capability.TACTICS,
      });
    },
  );

  it.each(['list', 'get', 'listPresets', 'listInsignia'] as const)(
    'leaves the read handler %s open to any member',
    (handler) => {
      expect(guardsOf(handler)).not.toContain(CapabilityGuard);
      expect(accessOf(TacticsController, handler)).toBeUndefined();
    },
  );

  it('passes the Guild, the id and the scene through to the service', async () => {
    await controller.saveStages(GUILD, 't1', { scene: emptyScene() });

    expect(service.saveStages).toHaveBeenCalledWith(GUILD, 't1', emptyScene());
  });
});

describe('TacticsController — every handler reaches its service method', () => {
  const service = {
    list: jest.fn(),
    get: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    saveStages: jest.fn(),
    remove: jest.fn(),
    listInsignia: jest.fn(),
    renameInsignia: jest.fn(),
    resetInsignia: jest.fn(),
    listPresets: jest.fn(),
    createPreset: jest.fn(),
    removePreset: jest.fn(),
  };
  const controller = new TacticsController(service as never);

  it('reads the list, one tactic and the presets of the active Guild', async () => {
    await controller.list(GUILD);
    await controller.get(GUILD, 't1');
    await controller.listPresets(GUILD);
    await controller.listInsignia(GUILD);

    expect(service.listInsignia).toHaveBeenCalledWith(GUILD);
    expect(service.list).toHaveBeenCalledWith(GUILD);
    expect(service.get).toHaveBeenCalledWith(GUILD, 't1');
    expect(service.listPresets).toHaveBeenCalledWith(GUILD);
  });

  it('creates, renames and deletes a tactic in the active Guild', async () => {
    await controller.create(GUILD, { name: 'Thủ cổng tây' });
    await controller.update(GUILD, 't1', { name: 'Mở màn' });
    await controller.remove(GUILD, 't1');

    expect(service.create).toHaveBeenCalledWith(GUILD, {
      name: 'Thủ cổng tây',
    });
    expect(service.update).toHaveBeenCalledWith(GUILD, 't1', {
      name: 'Mở màn',
    });
    expect(service.remove).toHaveBeenCalledWith(GUILD, 't1');
  });

  it('adds and deletes a preset in the active Guild', async () => {
    await controller.createPreset(GUILD, { label: 'Đội thủ', icon: 'shield' });
    await controller.removePreset(GUILD, 'p1');
    await controller.renameInsignia(
      GUILD,
      { key: 'scout' },
      { label: 'Do thám' },
    );
    await controller.resetInsignia(GUILD, { key: 'scout' });

    expect(service.createPreset).toHaveBeenCalledWith(GUILD, {
      label: 'Đội thủ',
      icon: 'shield',
    });
    expect(service.removePreset).toHaveBeenCalledWith(GUILD, 'p1');
    expect(service.renameInsignia).toHaveBeenCalledWith(
      GUILD,
      'scout',
      'Do thám',
    );
    expect(service.resetInsignia).toHaveBeenCalledWith(GUILD, 'scout');
  });
});
