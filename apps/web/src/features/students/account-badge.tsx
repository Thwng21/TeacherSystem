import { Badge } from '@/components/ui/badge';

/** Trạng thái tài khoản học sinh → nhãn + màu (luôn có chữ, không chỉ dựa vào màu). */
export function AccountBadge({
  status,
  locked,
  lastLoginAt,
  mustChangePassword,
}: {
  status: string;
  locked?: boolean;
  lastLoginAt: string | null;
  mustChangePassword: boolean;
}) {
  if (status !== 'ACTIVE') return <Badge tone="critical">Ngừng kích hoạt</Badge>;
  if (locked) return <Badge tone="critical">Đang tạm khóa</Badge>;
  if (!lastLoginAt) return <Badge tone="warning">Chưa đăng nhập</Badge>;
  if (mustChangePassword) return <Badge tone="warning">Chờ đổi mật khẩu</Badge>;
  return <Badge tone="positive">Đang hoạt động</Badge>;
}
