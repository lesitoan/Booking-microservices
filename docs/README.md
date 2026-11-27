# Bản đồ tài liệu dự án

Bộ tài liệu mô tả hệ thống đặt phòng theo đêm cho một khách sạn/homestay duy nhất. Hai role đăng nhập là Customer và Admin. Kiến trúc gồm API Gateway riêng, bốn service nghiệp vụ, Next.js/React, PostgreSQL và RabbitMQ; thanh toán dùng SePay sandbox.

**Đối chiếu mã và triển khai ngày 28/11/2026.** [Cài đặt từ checkout mới](SETUP.md) là điểm bắt đầu cho người nhận source. [Hướng dẫn chạy API](DEVELOPMENT.md) mô tả cấu hình dev và test. [Báo cáo nghiệm thu](API_ACCEPTANCE_REPORT.md) ghi ca đã chạy và số đo.

## Thứ tự đọc

| Tài liệu | Câu hỏi được trả lời |
| --- | --- |
| [README dự án](../README.md) | Sản phẩm giải quyết vấn đề gì, hiện có gì trong repository? |
| [Cài đặt và chạy](SETUP.md) | Cần gì, sinh env thế nào, chạy backend/web, tạo tài khoản và dữ liệu seed? |
| [Development](DEVELOPMENT.md) | Build/migrate/scale/test và chạy từng service độc lập? |
| [Web hiện tại](../apps/web/docs/IMPLEMENTATION_STATUS.md) | Các màn hình Customer và Admin hiện có và cách chạy web? |
| [SRS](requirements/SRS.md) | Hệ thống phải làm gì và theo quy tắc nào? |
| [Use cases](requirements/USE_CASES.md) | Từng tác nhân/hệ thống thực hiện các luồng chính và lỗi ra sao? |
| [Kiến trúc](architecture/ARCHITECTURE.md) | Các service, dữ liệu và transaction phối hợp thế nào? |
| [HTTP API](contracts/HTTP_API.md) | Endpoint, quyền, input/output, lỗi và idempotency? |
| [Messages](contracts/MESSAGES.md) | Commands/results, Saga, deadline và delivery semantics? |
| [Nghiệm thu](requirements/ACCEPTANCE.md) | Bằng chứng nào chứng minh yêu cầu đã đạt? |
| [Task hồ sơ, khách hàng và doanh thu](ACCOUNT_AND_REVENUE_TASKS.md) | Quy tắc nghiệp vụ, tiến độ và kiểm chứng bản phát hành mới |
| [Triển khai backend lên EC2](DEPLOY_BACKEND_TASKS.md) | Image đang chạy, migration, sao lưu và cách kiểm tra |
| [Checklist triển khai API](API_TASKS.md) | Cần hoàn thành những bước nào từ khởi tạo backend đến bàn giao API? |
| [OpenAPI](../apps/api-gateway/docs/openapi.json) | Đọc schema thực thi và gọi thử các operation |
| [Báo cáo nghiệm thu API](API_ACCEPTANCE_REPORT.md) | Các ca đã chạy, giới hạn và benchmark |
| [ADR](adr/README.md) | Vì sao lựa chọn kiến trúc này và chấp nhận đánh đổi nào? |

## Nguồn quy định và cách đọc trạng thái

- **SRS** là nguồn quy tắc nghiệp vụ, phạm vi và thông số mặc định. Kiến trúc, contracts, use cases và acceptance triển khai cùng các quy tắc đó.
- **Kiến trúc/ADR** quy định trách nhiệm service và quyết định kỹ thuật của thiết kế hiện hành. Việc mô tả một cơ chế không đồng nghĩa cơ chế đã có mã hoặc vượt qua kiểm thử.
- **Contracts** quy định tên message, route, trường dữ liệu và semantics replay. Thay đổi contract phải đồng bộ với use case/state machine và test tương ứng.
- **Acceptance** là danh mục kiểm chứng, không phải báo cáo PASS. Các mã `FR-*`, `BR-*`, `NFR-*`, `UC-*`, `AT-*` được giữ ổn định để truy vết.

## Tài liệu thử nghiệm và học phần

| Nhóm | Nội dung / giới hạn |
| --- | --- |
| SePay spike (`tools/sepay-spike/README.md`, tài liệu local, không đi kèm Git) và kết quả (`tools/sepay-spike/RESULTS.md`, tài liệu local, không đi kèm Git) | Công cụ/thử nghiệm độc lập; SQLite, mã BK + 4 chữ số và trạng thái của probe không phải schema/status của ứng dụng |
| [Tổng hợp KTPM](ktpm/TONG_HOP_KIEN_THUC.md) | Tài liệu học và ví dụ kiến trúc, không phải tất cả đều nằm trong phạm vi sản phẩm |
| [Tổng hợp KTHDV](kthdv/TONG_HOP_KIEN_THUC.md) | Tài liệu học về dịch vụ, giao tiếp, bảo mật và Saga; không thay contracts dự án |
| File Word/PDF/Java trong `ktpm/`, `kthdv/` | Tài liệu nguồn của học phần, giữ nguyên để tham khảo |

Các phương án đa cơ sở, Nginx Gateway, provider mô phỏng thường trực hoặc kiến trúc khác trong tài liệu học không phải yêu cầu triển khai. Thiết kế hiện hành dùng một cơ sở, API Gateway NestJS, Saga trong Booking, SePay trong Payment và test adapter cô lập.

- [Chạy backend ở local](DEVELOPMENT.md)
