/** Tên máy dễ hiểu từ chuỗi user agent: "Máy tính Windows, Chrome". */
export function deviceName(ua: string): string {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Điện thoại Android' : /Windows/.test(ua) ? 'Máy tính Windows' : /Mac/.test(ua) ? 'Máy Mac' : /Linux|CrOS/.test(ua) ? 'Máy tính' : 'Thiết bị';
  const browser = /Edg\//.test(ua) ? 'Edge' : /coc_coc/i.test(ua) ? 'Cốc Cốc' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox/.test(ua) ? 'Firefox' : /Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Trình duyệt';
  return `${os}, ${browser}`;
}
