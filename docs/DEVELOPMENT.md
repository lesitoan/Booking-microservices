# Chạy backend ở local

Cần Node.js 24, pnpm 11.25 và Docker Compose v2 trở lên. Từ thư mục gốc chạy:

```sh
pnpm install --frozen-lockfile
pnpm infra:env dev
docker compose --env-file .env.booking build gateway
docker compose --env-file .env.booking up -d --wait
```

Gateway nghe tại `http://localhost:8080`. Các service nghiệp vụ, PostgreSQL và RabbitMQ dùng mạng nội bộ của Compose. `GET /health/live` kiểm tra tiến trình Gateway. `GET /health/ready` kiểm tra các upstream và kết nối mà chúng cần để sẵn sàng.

Lệnh tạo môi trường sinh khóa JWT, mật khẩu và cấu hình broker riêng trong các file đã được Git ignore. File môi trường chỉ dành cho máy cục bộ. Nếu cần cấp credential cho người khác, dùng kênh riêng. Không gửi nội dung file môi trường hoặc kết quả `docker compose config` đã nội suy vào báo cáo. Compose tự chạy migration trước khi mở các service.

## Kiểm thử

```sh
pnpm typecheck
pnpm infra:env test
docker compose --env-file .env.booking-test build gateway
docker compose --env-file .env.booking-test up -d --wait
pnpm test:integration
docker compose --env-file .env.booking-test down
```

Profile test dùng cổng 18080, DB, broker và volume riêng. Chỉ chạy tạo môi trường một lần cho mỗi profile. Lệnh `down` giữ dữ liệu trong named volumes. Đổi file credential của một môi trường đang dùng cần cập nhật DB/role/broker tương ứng. Các luồng SePay sandbox sẽ dùng cấu hình riêng của Payment.

Khi phát triển trực tiếp bằng Node, chạy `pnpm build` rồi dùng `pnpm --filter @booking/<tên-app> start` với biến môi trường phù hợp. URL DB, broker và upstream khi đó phải trỏ đến các endpoint mà máy này truy cập được; tên host bên trong Compose chỉ có hiệu lực trong mạng Compose.
