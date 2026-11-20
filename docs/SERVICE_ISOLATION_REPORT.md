# Kiểm chứng service độc lập — 19/11/2026

Báo cáo theo mốc lịch sử; các mục cập nhật phía sau thay thế cấu hình ở mốc trước, không phải tất cả cùng đang áp dụng. Hiện hành: một env/URL DB cho API và migration, contracts thuộc service, web Next.js chạy ngoài Compose. Hướng dẫn người nhận source ở [SETUP](SETUP.md).

## Kết quả

- Identity và Payment dùng Prisma; Inventory và Booking dùng TypeORM. Gateway không có database.
- Cả năm backend sở hữu dependency, lockfile npm, TypeScript config, Dockerfile, environment example và boundary test riêng. Bốn backend nghiệp vụ sở hữu migration runner/SQL riêng.
- Không runtime import source/package của service khác. Hợp đồng trung tâm chỉ là spec/tooling; từng consumer giữ schema wire v1 và kiểm thử tương thích riêng.
- Chỉ compose.yaml ghép hệ thống. Mỗi ứng dụng có image/version riêng; migration job chỉ nhận credential database tương ứng.
- Nginx phân phối HTTP bằng Docker DNS; RabbitMQ phân phối command/result. Một PostgreSQL local chứa bốn database/roles riêng; có thể chuyển từng URL sang instance riêng.

## Đã thực thi

| Kiểm tra | Kết quả |
| --- | --- |
| npm ci/build và boundary test cho năm backend | Đạt |
| Identity được chép ra ngoài repository, npm ci/build/test riêng | Đạt |
| Docker build từ năm context service riêng | Đạt |
| Boundary service + contract/environment/architecture | 5 boundary và 8 bài root đạt |
| Integration, lỗi hạ tầng, idempotency và transaction rollback ORM/SQL | 32/32 đạt |
| Hai replica cho Identity, Inventory, Booking, Payment, Gateway | HTTP tới đủ hai instance của từng ứng dụng |
| Tắt một Inventory replica | Routing hội tụ khoảng 4,2 giây; sau đó 12 request liên tiếp thành công; replica được khôi phục |
| 100 Customer tranh cùng phòng, 20 vòng, toàn bộ ứng dụng có hai replica | Mỗi vòng đúng 1 hold, 99 bị từ chối; database xác nhận đúng 1 HELD/vòng; vòng lâu nhất 3.815 ms |

Các bài mới dùng profile test local và payment adapter giả lập, không tạo giao dịch thật tại provider. Đây là kiểm chứng chức năng/concurrency, chưa phải chứng nhận công suất production.

## Dọn Docker và trạng thái bàn giao

Đã gỡ container cũ thuộc Compose project booking-test và image booking-backend:test cũ. Đã xóa thêm 1,364 GB cache từ đồ thị build backend chung cũ bằng ID cụ thể. Giữ named volumes PostgreSQL/RabbitMQ, các image hiện tại và tài nguyên của dự án khác.

Image đang chạy: booking-identity:local, booking-inventory:local, booking-booking:local, booking-payment:local, booking-api-gateway:local. API test: http://localhost:18080/api/v1.

Lệnh tái kiểm tra và cập nhật từng service ở [DEVELOPMENT](DEVELOPMENT.md). Nginx có thời gian hội tụ DNS khi replica dừng đột ngột; transport error có thể xảy ra trong khoảng này. Proxy không tự phát lại mutation. Gateway rate limit hiện tính theo replica; giới hạn tổng cần được áp dụng tại ingress khi triển khai public nhiều Gateway.

## Cập nhật env độc lập — 19/11/2026

Mỗi service hiện sở hữu runtime env đầy đủ, khớp danh sách biến với `.env.example`; bốn service nghiệp vụ có `.env.migration.example` riêng. Launcher chỉ chuyển nguyên cấu hình của từng service, không lấy JWT/CORS/secret từ Gateway. Identity admin có thể chạy mà không cần env của service khác. Compose chỉ ánh xạ mạng container và CA; cấu hình topology ở `config/dev/.env`.

Đã nâng cấp file dev/test hiện có và đối chiếu giữ nguyên credential. Kiểm thử sau cập nhật: 5 boundary của service, 15 bài contract/env/architecture và 32/32 integration đạt. Gateway đã được khởi động trực tiếp với `.env.dev` của nó và trả HTTP 200 tại `/health/live`; tiến trình kiểm tra đã dừng. Stack test tiếp tục healthy tại cổng 18080.

## Cập nhật một tài khoản cho API và migration — 19/11/2026

Cấu hình hiện hành thay thế cơ chế env migration riêng: mỗi service chỉ có `.env.dev` và một `*_DATABASE_URL` dùng cho cả API lẫn migration. Compose migration job cũng đọc cùng file env. Cấu hình cũ được gộp bằng cách chọn URL của schema owner; không đổi database, mật khẩu hoặc dữ liệu. Các role cũ không còn được dùng trong cấu hình nhưng chưa bị xóa khỏi PostgreSQL. Cài mới chỉ tạo một role/database cho từng service.

Đã build năm backend và rebuild bốn image có thay đổi migration. Kiểm thử đạt: 5 boundary service, 19 bài contract/env/architecture và 36/36 integration. Bốn bài mới xác nhận tài khoản runtime không phải superuser và có thể tạo/sửa bảng trong transaction rồi rollback. Cả bốn lệnh `npm run migrate:dev` đã chạy thành công trên database dev với URL chung.

Runner dev riêng từng service nạp `.env.dev` trước khi Node khởi động để `NODE_EXTRA_CA_CERTS` có hiệu lực; TLS vẫn được xác minh. Placeholder CA rỗng được tạo trong thư mục cấu hình local, không cần file placeholder trong source.

## Cập nhật contracts thuộc service — 19/11/2026

Đã bỏ thư mục `contracts` ở root. Các validator runtime vẫn thuộc `apps/<service>/src/contracts`; generator và OpenAPI chuyển về `apps/<service>/scripts/generate-openapi.mjs` và `docs/openapi.json`. Payment generator dùng đúng DTO runtime của Payment. Gateway nhận snapshot JSON tại `docs/upstreams`, thêm namespace component và chỉ xuất route allowlist công khai. Công cụ root chỉ chạy lệnh của service và cập nhật các snapshot JSON.

Đã bảo toàn 46 operation của các service; OpenAPI public Gateway có 41 operation và không xuất HTTP nội bộ. Sinh spec và kiểm thử chạy được khi không có `contracts` hoặc `node_modules` ở root. Đạt 5 boundary service và 21 bài contract/env/architecture. Inventory và Gateway được chép ra ngoài repository, chạy npm ci/build/openapi/test thành công. Không thay đổi logic nghiệp vụ hoặc database; không cần rebuild container cho thay đổi tài liệu này.
