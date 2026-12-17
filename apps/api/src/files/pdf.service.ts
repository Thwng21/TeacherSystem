import { Injectable, Logger, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { existsSync } from 'node:fs';
import puppeteer, { type Browser, type HTTPRequest } from 'puppeteer-core';
import { StorageService } from './storage.service';

/** Nơi thường cài Chrome/Edge/Chromium; có thể chỉ định bằng biến môi trường CHROME_PATH. */
const BROWSER_PATHS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/usr/bin/microsoft-edge',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

const IMAGE_PATH = /^https?:\/\/[^/]+\/api\/v1\/files\/images\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[?#].*)?$/i;

/**
 * Dựng file PDF từ HTML tờ đề bằng Chrome/Edge chạy ẩn trên máy chủ.
 * An toàn: tắt JavaScript, chặn MỌI yêu cầu mạng; ảnh đề (/api/v1/files/images/:id) được trả thẳng từ kho ảnh.
 */
@Injectable()
export class PdfService implements OnModuleDestroy {
  private readonly log = new Logger(PdfService.name);
  private browser: Promise<Browser> | null = null;
  private running = 0;

  constructor(private readonly storage: StorageService) {}

  private browserPath(): string | null {
    const env = process.env.CHROME_PATH;
    if (env && existsSync(env)) return env;
    return BROWSER_PATHS.find((p) => existsSync(p)) ?? null;
  }

  private getBrowser(): Promise<Browser> {
    if (!this.browser) {
      const executablePath = this.browserPath();
      if (!executablePath) throw new ServiceUnavailableException('Máy chủ chưa có Chrome hoặc Edge để tạo PDF. Thầy cô dùng nút “In đề” rồi chọn “Lưu dưới dạng PDF”.');
      this.browser = puppeteer
        .launch({
          executablePath,
          headless: true,
          // Trong container Linux (Docker, Render…): không có sandbox của Chrome, /dev/shm nhỏ → phải tắt để Chrome không sập.
          // An toàn vẫn giữ: trang PDF tắt JavaScript và chặn mọi yêu cầu mạng (xem render()).
          args: [
            '--disable-gpu',
            '--no-first-run',
            '--no-default-browser-check',
            '--disable-extensions',
            ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--no-zygote'] : []),
          ],
        })
        .then((b) => {
          b.on('disconnected', () => (this.browser = null));
          return b;
        })
        .catch((e: unknown) => {
          this.browser = null;
          this.log.error(`Không mở được trình duyệt tạo PDF: ${String(e)}`);
          throw new ServiceUnavailableException('Không mở được trình duyệt để tạo PDF');
        });
    }
    return this.browser;
  }

  async render(html: string): Promise<Buffer> {
    if (this.running >= 3) throw new ServiceUnavailableException('Máy chủ đang tạo nhiều file PDF, thầy cô thử lại sau ít giây');
    this.running += 1;
    // Mọi lỗi (kể cả lỗi ném ngay khi máy chủ không có Chrome) đều đi qua finally → luôn trả lại lượt.
    // Trước đây lỗi "không có Chrome" ném đồng bộ, bỏ qua .catch → bộ đếm kẹt ở 3, báo sai "đang tạo nhiều file PDF".
    let page: Awaited<ReturnType<Browser['newPage']>> | null = null;
    try {
      const browser = await this.getBrowser();
      page = await browser.newPage();
      await page.setJavaScriptEnabled(false);
      await page.setRequestInterception(true);
      page.on('request', (req) => void this.handle(req));
      await page.setContent(html, { waitUntil: 'load', timeout: 30_000 });
      const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, timeout: 60_000 });
      return Buffer.from(pdf);
    } finally {
      this.running -= 1;
      await page?.close().catch(() => undefined);
    }
  }

  private async handle(req: HTTPRequest) {
    const url = req.url();
    try {
      if (url.startsWith('data:') || url === 'about:blank') return await req.continue();
      const m = IMAGE_PATH.exec(url);
      if (!m) return await req.abort('blockedbyclient');
      const img = await this.storage.readImage(m[1]).catch(() => null);
      if (!img) return await req.respond({ status: 404, body: '' });
      return await req.respond({ status: 200, contentType: img.type, body: img.buffer });
    } catch {
      // yêu cầu đã được xử lý hoặc trang đã đóng
    }
  }

  async onModuleDestroy() {
    const b = await this.browser?.catch(() => null);
    await b?.close().catch(() => undefined);
  }
}
