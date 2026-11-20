# Hệ thống đặt phòng khách sạn / homestay

Ứng dụng đặt phòng theo đêm cho **một cơ sở duy nhất**. Khách chọn một phòng cụ thể, nhận báo giá, giữ chỗ tạm và thanh toán toàn bộ qua chuyển khoản. Quản trị viên quản lý thông tin cơ sở, phòng, giá và lịch đặt; đồng thời theo dõi giao dịch cần đối soát hoặc hoàn tiền.

Trọng tâm kỹ thuật là **không cấp trùng phòng theo khoảng ngày** và **giữ dữ liệu nhất quán khi quy trình thanh toán gặp lỗi**. Hệ thống được thiết kế theo Microservices; Booking điều phối Saga, Inventory quản lý lịch phòng, Payment tích hợp SePay sandbox.

## Trạng thái repository

- **Backend:** Gateway và bốn service nghiệp vụ có thể chạy cùng PostgreSQL và RabbitMQ bằng Compose. Mỗi service có dependency, lockfile, Dockerfile, module và migration riêng; chỉ một Compose ghép hệ thống. Hệ thống đã thử thanh toán và hoàn tiền qua SePay Test Mode. Cách chạy và kết quả kiểm thử nằm trong [hướng dẫn phát triển](docs/DEVELOPMENT.md) và [báo cáo API](docs/API_ACCEPTANCE_REPORT.md).
- **Giao diện:** `apps/web` dùng Next.js + Redux Toolkit, đã có mốc Customer và thanh toán SePay Sandbox nối webhook; Admin còn ở mốc tiếp theo. Chạy backend bằng `node infra/docker/start-sandbox.mjs --https`, FE bằng `npm run dev` trong `apps/web`. Xem [hướng dẫn sandbox](apps/web/docs/SANDBOX_PAYMENT.md).
- **Công cụ thử SePay:** `tools/sepay-spike` chứa spike độc lập và cấu hình cục bộ được Git bỏ qua.

## Luồng đặt phòng

1. Customer chọn phòng, ngày nhận/trả và số khách; Inventory cấp báo giá có hạn 2 phút.
2. Customer tạo booking; Inventory cấp hold 10 phút nếu lịch phòng còn trống.
3. Customer yêu cầu thanh toán; Payment cung cấp QR, mã và số tiền cần chuyển.
4. Payment ghi nhận khoản thu qua webhook hoặc đối soát; Booking yêu cầu Inventory xác nhận reservation.
5. Nếu thanh toán thất bại xác định, Saga nhả hold. Nếu đã nhận tiền nhưng không thể xác nhận phòng, hệ thống đóng tài nguyên và xử lý hoàn tiền.

Mỗi booking gồm một phòng, lưu trú liên tục 1–30 đêm. Không hỗ trợ thuê theo giờ, nhiều cơ sở, giỏ nhiều phòng, thanh toán đặt cọc hoặc hủy booking đã xác nhận trong phạm vi hiện tại. Các chính sách đầy đủ nằm trong [SRS](docs/requirements/SRS.md).

## Kiến trúc và công nghệ

| Thành phần | Trách nhiệm |
| --- | --- |
| API Gateway — NestJS | Cửa vào HTTP riêng, định tuyến và chính sách request; không chứa Saga hoặc DB nghiệp vụ |
| Identity — NestJS | Customer/Admin, đăng nhập, phiên và token |
| Inventory — NestJS | Hồ sơ cơ sở, phòng, giá, quote và reservation theo khoảng ngày |
| Booking — NestJS | Đơn đặt phòng, Saga và phục hồi quy trình |
| Payment — NestJS | Hướng dẫn chuyển khoản, khoản thu, webhook, đối soát và hoàn tiền |
| Web — React/TypeScript | Giao diện Customer và Admin |

Hạ tầng dùng PostgreSQL với bốn database và role riêng, RabbitMQ cho command/result và REST cho truy vấn. Mỗi backend tổ chức theo feature module NestJS, với controller, application service, repository và adapter kỹ thuật trong phạm vi service. Không có provider simulator thường trực hoặc database mô phỏng thứ năm.

## Đọc tài liệu

| Tài liệu | Nội dung |
| --- | --- |
| [SRS](docs/requirements/SRS.md) | Phạm vi, tác nhân, quy tắc nghiệp vụ, trạng thái và yêu cầu chất lượng |
| [Use cases](docs/requirements/USE_CASES.md) | Luồng chính, nhánh lỗi và hậu điều kiện |
| [Kiến trúc](docs/architecture/ARCHITECTURE.md) | C4, dữ liệu theo service, transaction, Saga và deployment |
| [HTTP API](docs/contracts/HTTP_API.md) / [Messages](docs/contracts/MESSAGES.md) | Hợp đồng giao tiếp, quyền, lỗi, idempotency và versioning |
| [Nghiệm thu](docs/requirements/ACCEPTANCE.md) và [báo cáo API](docs/API_ACCEPTANCE_REPORT.md) | Kịch bản, kết quả chạy và số đo |
| [OpenAPI](apps/api-gateway/docs/openapi.json) | Schema request/response để thử route và tích hợp frontend |
| [ADR](docs/adr/README.md) | Lý do lựa chọn kiến trúc và đánh đổi |
| Kết quả SePay (`tools/sepay-spike/RESULTS.md`, tài liệu local, không đi kèm Git) | Bằng chứng thử nghiệm provider theo tài khoản và môi trường |

[Bản đồ tài liệu](docs/README.md) phân biệt đặc tả hiện hành, hồ sơ thử nghiệm và tài liệu học tham khảo.

## Cấu trúc repository

```text
apps/                     # API Gateway, Identity, Inventory, Booking, Payment, Web
apps/*/src/contracts/    # Schema wire thuộc từng service
apps/*/docs/openapi.json  # Spec HTTP thuộc từng service
apps/*/src/platform/      # Hạ tầng riêng của từng service
infra/                    # Cấu hình Docker, PostgreSQL, RabbitMQ
tests/                   # Kiểm thử tích hợp, concurrency, fault và load
tools/sepay-spike/        # Công cụ kiểm chứng SePay độc lập đã có mã
tools/test-adapter/       # Đặc tả adapter tạo lỗi xác định trong môi trường test
docs/                    # Yêu cầu, kiến trúc, contracts, ADR và tài liệu tham khảo
```

## Chạy và kiểm thử

Chạy `pnpm infra:env dev` để tạo/nâng cấp env độc lập của từng service; `.env.example` khớp danh sách biến runtime và một `*_DATABASE_URL` dùng chung cho API/migration. Trong từng service, dùng `npm run dev`; dùng `pnpm dev:remote` nếu muốn launcher chung. Cấu hình ghép Compose ở `config/dev/.env`. Xem các lệnh thiết lập và kiểm thử trong [hướng dẫn phát triển](docs/DEVELOPMENT.md).
