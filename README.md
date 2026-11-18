# Hệ thống đặt phòng khách sạn / homestay

Ứng dụng đặt phòng theo đêm cho **một cơ sở duy nhất**. Khách chọn một phòng cụ thể, nhận báo giá, giữ chỗ tạm và thanh toán toàn bộ qua chuyển khoản. Quản trị viên quản lý thông tin cơ sở, phòng, giá và lịch đặt; đồng thời theo dõi giao dịch cần đối soát hoặc hoàn tiền.

Trọng tâm kỹ thuật là **không cấp trùng phòng theo khoảng ngày** và **giữ dữ liệu nhất quán khi quy trình thanh toán gặp lỗi**. Hệ thống được thiết kế theo Microservices; Booking điều phối Saga, Inventory quản lý lịch phòng, Payment tích hợp SePay sandbox.

## Trạng thái repository

- **Ứng dụng:** đã có workspace NestJS, Compose, migration và API Identity qua Gateway. Tiến độ API xem trong [checklist](docs/API_TASKS.md). Cách chạy xem [hướng dẫn phát triển](docs/DEVELOPMENT.md).
- **Thử nghiệm SePay (local, không đi kèm Git):** công cụ chạy độc lập tại `tools/sepay-spike`, được ignore toàn bộ. Báo cáo ngày 18/11/2026 ghi nhận nhận tiền, webhook, retry/replay, đối soát và hoàn tiền thành công trên tài khoản VietinBank doanh nghiệp sandbox.
- **Giới hạn bằng chứng:** thử nghiệm SePay không chứng minh Saga, Inventory hoặc hiệu năng của ứng dụng đã đạt. Chưa kiểm chứng thanh toán Live.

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

Hạ tầng dự kiến: PostgreSQL với bốn database/role riêng; RabbitMQ cho command/result; REST cho API và truy vấn nội bộ. Backend tổ chức theo `entrypoints/core/data`, tách nghiệp vụ khỏi adapter kỹ thuật. Không có provider simulator thường trực hoặc database mô phỏng thứ năm.

## Đọc tài liệu

| Tài liệu | Nội dung |
| --- | --- |
| [SRS](docs/requirements/SRS.md) | Phạm vi, tác nhân, quy tắc nghiệp vụ, trạng thái và yêu cầu chất lượng |
| [Use cases](docs/requirements/USE_CASES.md) | Luồng chính, nhánh lỗi và hậu điều kiện |
| [Kiến trúc](docs/architecture/ARCHITECTURE.md) | C4, dữ liệu theo service, transaction, Saga và deployment |
| [HTTP API](docs/contracts/HTTP_API.md) / [Messages](docs/contracts/MESSAGES.md) | Hợp đồng giao tiếp, quyền, lỗi, idempotency và versioning |
| [Nghiệm thu](docs/requirements/ACCEPTANCE.md) | Kịch bản kiểm chứng và truy vết yêu cầu; chưa phải kết quả chạy |
| [ADR](docs/adr/README.md) | Lý do lựa chọn kiến trúc và đánh đổi |
| Kết quả SePay (`tools/sepay-spike/RESULTS.md`, tài liệu local, không đi kèm Git) | Bằng chứng thử nghiệm provider theo tài khoản và môi trường |

[Bản đồ tài liệu](docs/README.md) phân biệt đặc tả hiện hành, hồ sơ thử nghiệm và tài liệu học tham khảo.

## Cấu trúc repository

```text
apps/                     # API Gateway, Identity, Inventory, Booking, Payment, Web
packages/contracts/       # Vị trí OpenAPI / JSON schemas của ứng dụng
packages/technical/       # Vị trí tiện ích kỹ thuật dùng chung tối thiểu
infra/                    # Vị trí cấu hình Docker, PostgreSQL, RabbitMQ
tests/                   # Vị trí kiểm thử tích hợp, concurrency, fault và load
tools/sepay-spike/        # Công cụ kiểm chứng SePay độc lập đã có mã
tools/test-adapter/       # Đặc tả adapter tạo lỗi xác định trong môi trường test
docs/                    # Yêu cầu, kiến trúc, contracts, ADR và tài liệu tham khảo
```

## Chạy và kiểm thử

Chưa có lệnh khởi động toàn bộ ứng dụng ở trạng thái repository hiện tại. Nếu thư mục local tồn tại, công cụ SePay độc lập có hướng dẫn tại tools/sepay-spike/README.md (`tools/sepay-spike/README.md`, tài liệu local, không đi kèm Git); cần cấu hình sandbox cục bộ và callback đang hoạt động. Không commit token/API key hoặc sử dụng giao dịch Live cho các ca thử này.
