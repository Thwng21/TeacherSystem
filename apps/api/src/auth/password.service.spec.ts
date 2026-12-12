import { PASSWORD_PATTERN } from '@teacheros/shared';
import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('hashes with argon2id and verifies', async () => {
    const hash = await service.hash('Bai1Scratch');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(hash).not.toContain('Bai1Scratch');
    await expect(service.verify(hash, 'Bai1Scratch')).resolves.toBe(true);
    await expect(service.verify(hash, 'bai1scratch')).resolves.toBe(false);
  });

  it('returns false for malformed hashes instead of throwing', async () => {
    await expect(service.verify('not-a-hash', 'x')).resolves.toBe(false);
  });

  it('generates temporary passwords that satisfy the policy and avoid ambiguous characters', () => {
    for (let i = 0; i < 200; i++) {
      const pw = service.generateTemporary();
      expect(pw).toHaveLength(10);
      expect(PASSWORD_PATTERN.test(pw)).toBe(true);
      expect(pw).not.toMatch(/[0O1lIo]/);
    }
  });

  it('generates distinct passwords', () => {
    const set = new Set(Array.from({ length: 500 }, () => service.generateTemporary()));
    expect(set.size).toBe(500);
  });
});
