import { jsonError, jsonOk, jsonOptions } from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim();
  if (!q) {
    return jsonError('Vui lòng nhập địa chỉ hoặc khu vực.', 422, req);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'PARKINGO-NextJS/2.0',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return jsonError('Không thể tra cứu địa chỉ lúc này.', 502, req);
    }

    const items = (await res.json()) as Array<{ lat?: string; lon?: string; display_name?: string }>;
    const first = items[0];
    if (!first?.lat || !first?.lon) {
      return jsonError('Không tìm thấy vị trí phù hợp với địa chỉ vừa nhập.', 404, req);
    }

    return jsonOk(
      {
        lat: Number(first.lat),
        lng: Number(first.lon),
        display_name: first.display_name || q,
      },
      200,
      undefined,
      req
    );
  } catch {
    return jsonError('Kết nối dịch vụ bản đồ OpenStreetMap bị gián đoạn.', 504, req);
  } finally {
    clearTimeout(timer);
  }
}
