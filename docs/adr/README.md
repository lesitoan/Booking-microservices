# Quyết định kiến trúc

Các ADR ghi quyết định và đánh đổi, đã bổ sung trạng thái triển khai theo mã hiện hành ngày 20/11/2026. Quyết định thiết kế không đồng nghĩa đã có mã hoặc đã vượt qua nghiệm thu.

| ADR | Quyết định |
| --- | --- |
| [001](ADR-001-SERVICE-BOUNDARIES.md) | NestJS/React, Gateway riêng, một cơ sở và bốn service nghiệp vụ |
| [002](ADR-002-DATE-RANGE-CONSISTENCY.md) | Phòng cụ thể, PostgreSQL bảo vệ không overlap theo ngày |
| [003](ADR-003-SAGA-AND-MESSAGING.md) | Saga trong Booking, Outbox/Inbox và recovery |
| [004](ADR-004-SEPAY-AND-TEST-ADAPTER.md) | SePay sandbox trong Payment, test adapter tạo lỗi xác định |
| [005](ADR-005-DISCOVERY-AND-RESILIENCE-TRADEOFFS.md) | Đánh đổi chọn Docker DNS + Contract Catalog và Bounded Timeout + Outbox thay vì Registry động / Circuit Breaker |

[SRS](../requirements/SRS.md) là nguồn nghiệp vụ; [kiến trúc](../architecture/ARCHITECTURE.md) mô tả cấu trúc và runtime; [acceptance](../requirements/ACCEPTANCE.md) quy định cách kiểm chứng. Thay quyết định phải cập nhật các tài liệu liên quan và ghi quyết định thay thế, không sửa kết quả thử nghiệm thành khả năng chưa được chứng minh.
