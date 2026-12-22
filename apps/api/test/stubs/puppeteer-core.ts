/** puppeteer-core chi phat hanh dang ESM nen Jest khong nap duoc; e2e khong xuat PDF. */
export default { launch: () => Promise.reject(new Error('PDF is not available in e2e tests')) };
