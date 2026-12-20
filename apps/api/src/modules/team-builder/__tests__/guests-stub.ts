import type { GuestsService } from '../guests.service';

/**
 * A `GuestsService` for unit tests of `TeamBuilderService`: the Guild has no Guests.
 * @returns A stub whose `listIds` resolves to an empty set
 */
export function guestsStub(): GuestsService {
  return {
    listIds: jest.fn().mockResolvedValue(new Set<string>()),
  } as unknown as GuestsService;
}
