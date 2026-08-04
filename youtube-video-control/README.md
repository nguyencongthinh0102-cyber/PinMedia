# DASH — YouTube Video Control

Module độc lập để quản lý số lượng video một kênh YouTube. Chạy mặc định ở chế độ demo; đặt `YOUTUBE_LIVE=1` cùng OAuth credentials để đồng bộ thật.

## Chạy

```powershell
cd C:\Users\Thinh\Documents\Codex\2026-07-27\hi-n-t-i-em-test\outputs\youtube-video-control
.\run-demo.ps1
```

Mở `http://localhost:8080`. Khi dùng YouTube thật, đăng ký Redirect URI đúng bằng `http://localhost:8080/api/auth/youtube/callback` trong Google Cloud Console, bật **YouTube Data API v3**, sau đó cấu hình các biến trong `.env.example` ở môi trường triển khai (không commit secret).

### Đồng bộ kênh thật

1. Sao chép `.env.example` thành `.env`, điền `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, giữ `GOOGLE_REDIRECT_URI` khớp Google Cloud Console và đặt `YOUTUBE_LIVE=1`.
2. Chạy `./run-live.ps1` (không dùng `run-demo.ps1`, vì script đó luôn bật demo).
3. Trong DASH, thêm tên kênh và Channel ID (nếu có), sau đó chọn **Kết nối** và đăng nhập đúng tài khoản YouTube. Cuối cùng nhấn **Sync**.

## Luồng dữ liệu

1. OAuth kênh YouTube bằng scope `youtube.readonly` và `youtube.force-ssl` để có thể xóa trực tiếp từ DASH.
2. Backend lấy uploads playlist, phân trang toàn bộ video, rồi đọc `status.privacyStatus` theo lô 50 video.
3. Mỗi lượt sync tạo snapshot. ID xuất hiện ở snapshot trước nhưng mất ở snapshot mới được ghi nhận là `missing` — cần đối chiếu vì API không khẳng định được ai/xóa vì lý do gì.
4. Các thao tác private/xóa thực hiện trong DASH được lưu thành batch trước khi gọi API, nên lịch sử có người thao tác, thời điểm và từng video.

## Production notes

- Thay `JsonStore` bằng database (PostgreSQL/MySQL); mã demo ghi tại `data/store.json`.
- Mã OAuth demo lưu refresh token nội bộ để đơn giản hóa; production phải mã hóa token bằng KMS/secret manager, phân quyền theo user và audit log bất biến.
- Lên lịch gọi `POST /api/channels/:id/sync` mỗi 6–24 giờ, có rate-limit và retry backoff.
- Không gọi `DELETE` từ UI nếu chưa có xác nhận hai bước. API này hiện chỉ nhận lệnh khi `YOUTUBE_LIVE=1`.
