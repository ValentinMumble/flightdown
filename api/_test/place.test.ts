import {describe, expect, it} from 'vitest';
import {isMapsHost} from '../place';

describe('the Maps hosts a link may go through', () => {
  it("are Google's and Apple's", () => {
    for (const host of [
      'maps.app.goo.gl',
      'maps.apple.com',
      'www.google.com',
      'maps.google.fr',
      'google.co.uk',
      'consent.google.com',
      'www.google.com.au',
    ])
      expect(isMapsHost(host), host).toBe(true);
  });

  it("are not hosts that only look like Google's", () => {
    for (const host of [
      'google.attacker.com',
      'www.google.evil.fr',
      'google.com.attacker.net',
      'google.com.app',
      'notgoogle.com',
      'localhost',
      '169.254.169.254',
    ])
      expect(isMapsHost(host), host).toBe(false);
  });
});
