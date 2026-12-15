import {describe, expect, it} from 'vitest';
import {holdSwitch, logSwitches, switchRole} from './roles';

describe('the switch roles', () => {
  it('reads the GX10 switches from 9 Dec 2026, and the TX16S ones in older logs', () => {
    expect(switchRole('M2 EVO', 'SE')?.job).toBe('Throttle hold');
    expect(switchRole('M2 EVO', 'SC')?.job).toBe('Arm');
    expect(switchRole('M2 EVO', 'SC')?.running).toBe('down');
    expect(switchRole('K110S', 'SE', '2026-12-09T10:00:00')?.middle?.[0]).toBe('Hold');
    expect(switchRole('M2 EVO', 'SA')).toBeUndefined();
    expect(switchRole('M2 EVO', 'SF', '2026-12-08T15:00:00')?.job).toBe('Throttle hold');
    expect(switchRole('M2 EVO', 'SA', '2026-12-08T15:00:00')?.job).toBe('Arm');
    expect(holdSwitch('2026-12-08T15:00:00')).toBe('SF');
    expect(holdSwitch()).toBe('SE');
    expect(switchRole('M2 EVO', 'SB')?.job).toBe('Idle up');
    expect(logSwitches('2026-12-08T15:00:00')).toEqual({idleUp: 'se', level: 'sc'});
    expect(logSwitches('2026-12-20T15:00:00')).toEqual({idleUp: 'sb', level: 'sf'});
    expect(switchRole('M2 EVO', 'SG')).toBeUndefined();
    expect(switchRole('M2 EVO', 'SF')?.middle?.[0]).toBe('Low rates');
    expect(switchRole('K110S', 'SF')?.down?.[0]).toBe('6G');
    expect(switchRole('M2 EVO', 'SG', '2026-12-01T15:00:00')?.job).toBe('Practice rates');
  });
});
