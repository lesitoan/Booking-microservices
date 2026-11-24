# Triển khai Booking BE lên EC2

## Điều kiện trước khi triển khai

- [x] Ghi nhận commit làm bản phát hành. Kiểm tra Git, Docker Desktop và kiến trúc CPU EC2.
- [x] Xác nhận kết nối SSH, dung lượng EC2, trạng thái PostgreSQL và RabbitMQ đang chạy, cổng ingress và DNS của `api-booking.mediconnect.io.vn`.
- [x] Chuẩn bị tệp môi trường riêng theo service và CA dành cho kết nối TLS đến hạ tầng. Giữ các tệp này ngoài Git và ngoài Docker image.
- [x] Kiểm tra cấu hình sao lưu PostgreSQL và lưu lại thông tin bản phát hành đang chạy, nếu có. Các migration phải tương thích với dữ liệu hiện hành.

## Phát hành image từ local

- [x] Dùng commit SHA rút gọn làm tag cố định. Phát hành lần lượt Identity, Inventory, Booking, Payment và API Gateway lên Docker Hub namespace `lesitoan`.
- [x] Với từng service, build từ context `apps/<service>`, push `lesitoan/booking-<service>:<sha>`, ghi nhận digest rồi xóa đúng tag vừa push ở local. Chỉ bắt đầu image tiếp theo khi bước xóa hoàn tất.

## Chạy trên EC2

- [x] Dùng cấu hình Compose của bản phát hành và tham chiếu năm image từ Docker Hub. Pull image trên EC2 và dùng `--no-build` khi chạy.
- [x] Chạy bốn migration bằng đúng cấu hình DB của từng service. Kiểm tra exit code trước khi công bố API.
- [x] Xác nhận Identity, Inventory, Booking, Payment, Gateway và edge sẵn sàng. Dùng PostgreSQL và RabbitMQ hiện có, giữ nguyên dữ liệu và volumes.
- [x] Định tuyến HTTPS cho hostname Booking qua reverse proxy tới edge bind loopback. Kiểm tra chứng chỉ origin phù hợp với chế độ TLS của Cloudflare.

## Kiểm tra từ frontend local

- [x] Kiểm tra `/health/ready` và API đọc ứng dụng qua HTTPS công khai.
- [x] Khởi động frontend local với `API_GATEWAY_URL=https://api-booking.mediconnect.io.vn`. Mở danh sách phòng, xác minh phòng được tải từ EC2. Nếu có tài khoản kiểm thử phù hợp, kiểm tra đăng nhập hoặc trang đọc có bảo vệ.
- [x] Ghi lại tag, digest, kết quả kiểm tra và các bước còn thiếu. Nếu cần rollback, tái triển khai bản image và cấu hình trước đó sau khi xác minh tương thích migration. Không xóa volumes để rollback.

## Bản phát hành cff81c6 ngày 24/11/2026

- EC2 pull các image `lesitoan/booking-*:cff81c6`. Mỗi tag phát hành đã được xóa ở local sau khi push.
- Compose project `booking-be` chạy từ `/opt/booking-be/releases/cff81c6`. Edge lắng nghe trên `127.0.0.1:18080`. Nginx của EC2 có virtual host HTTPS riêng cho `api-booking.mediconnect.io.vn` và dùng chứng chỉ Let’s Encrypt.
- Bốn database được sao lưu trước migration tại `/opt/booking-be/backups/cff81c6`. Các file dump đã được kiểm tra bằng `pg_restore --list`. Booking dùng PostgreSQL và RabbitMQ hiện có qua TLS trên mạng Docker `pbl-infra_default`.
- Bốn migration thoát mã `0`. Identity, Inventory, Booking, Payment, API Gateway và edge đều healthy. Health endpoint FreshNest tiếp tục trả HTTP 200.

| Image | Digest |
| --- | --- |
| `lesitoan/booking-identity:cff81c6` | `sha256:1fd3ed883248269f946417847d398a2f1f864e38ba8c5a9abe074d75252b6259` |
| `lesitoan/booking-inventory:cff81c6` | `sha256:7f94a1f0464a298c642fecdaad5e33c0cf9738f08abedf08e64ed18dba0d6175` |
| `lesitoan/booking-booking:cff81c6` | `sha256:5cf9d4aecf5da4bc1e7ed39b70d5503bfda55d868935ecfaf60b78d51d1b7709` |
| `lesitoan/booking-payment:cff81c6` | `sha256:a2c754d961c59122cbd6fd8726f7ff7e243031109f9aa0ae138054583e4642a6` |
| `lesitoan/booking-api-gateway:cff81c6` | `sha256:3155ddbbe3dc11c74a264563316db02151233babfb75977583794c56bb2ea833` |

Kiểm tra HTTPS qua Cloudflare và frontend local đều đạt. Chrome tải hồ sơ cơ sở, danh sách phòng và mở chi tiết phòng AN-101. Đăng nhập admin, đọc danh sách quản trị phòng và đăng xuất qua proxy của frontend đều trả HTTP 200. CORS preflight trả `204` cho `http://127.0.0.1:3001`. Webhook thiếu xác thực trả `401`. Ca này chưa thử giao dịch SePay.

Để chạy frontend local trỏ đến bản triển khai, mở PowerShell tại `apps/web` và chạy:

```powershell
$env:API_GATEWAY_URL = 'https://api-booking.mediconnect.io.vn'
$env:NEXT_PUBLIC_API_ORIGIN = ''
npm run dev
```

Để kiểm tra các container backend trên EC2:

```bash
cd /opt/booking-be/releases/cff81c6
sudo docker compose -p booking-be --env-file .env.release -f compose.yaml -f compose.release.yaml ps -a
```
