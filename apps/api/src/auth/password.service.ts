import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomInt } from 'node:crypto';

/** Bảng ký tự cho mật khẩu tạm: bỏ ký tự dễ nhầm khi đọc/chép tay (0 O o 1 l I). */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
const DIGITS = '23456789';
const ALPHABET = LETTERS + DIGITS;

@Injectable()
export class PasswordService {
  /** argon2id theo khuyến nghị OWASP (m=19 MiB, t=2, p=1). */
  private readonly options: argon2.Options = {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  };

  /** Hash giả để so sánh khi không có tài khoản → thời gian phản hồi đồng đều, chống dò tài khoản. */
  private dummyHash: Promise<string> | null = null;

  hash(plain: string): Promise<string> {
    return argon2.hash(plain, this.options);
  }

  async verify(hash: string, plain: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, plain);
    } catch {
      return false;
    }
  }

  async verifyAgainstDummy(plain: string): Promise<false> {
    this.dummyHash ??= this.hash('teacheros-dummy-password-1');
    await this.verify(await this.dummyHash, plain);
    return false;
  }

  /** Mật khẩu tạm dễ đọc, luôn có cả chữ và số (thỏa chính sách mật khẩu). */
  generateTemporary(length = 10): string {
    if (length < 8) throw new Error('Mật khẩu tạm tối thiểu 8 ký tự');
    const chars = [LETTERS[randomInt(LETTERS.length)], DIGITS[randomInt(DIGITS.length)]];
    while (chars.length < length) chars.push(ALPHABET[randomInt(ALPHABET.length)]);
    // Fisher–Yates với nguồn ngẫu nhiên mật mã học
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
  }
}
