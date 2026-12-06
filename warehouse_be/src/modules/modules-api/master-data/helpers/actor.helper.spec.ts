import { masterDataActorId } from './actor.helper';

describe('Master data actor resolution after extraction', () => {
  it('prefers an explicit actor without accessing the current request actor', () => {
    const currentActorId = jest.fn(() => {
      throw new Error('should not read request actor');
    });
    expect(masterDataActorId({ currentActorId }, 27)).toBe(27n);
    expect(masterDataActorId({ currentActorId }, 0)).toBe(0n);
    expect(currentActorId).not.toHaveBeenCalled();
  });
  it('retains the method receiver and the existing legacy fallback', () => {
    const source = {
      actor: 17n,
      currentActorId() {
        return this.actor;
      },
    };
    expect(masterDataActorId(source)).toBe(17n);
    expect(masterDataActorId({})).toBe(1000n);
  });
});
