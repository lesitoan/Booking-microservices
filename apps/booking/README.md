# Booking Service và Saga

**Khung NestJS dự kiến, chưa có mã chạy.** Sở hữu `booking_db`; Saga nằm trong ứng dụng này theo thiết kế hiện hành, không tách app/DB riêng.

Module: booking lifecycle, saga coordinator, steps, late-payment recovery workflows, idempotency và operations view. Điều phối Hold/PreparePayment/Confirm/Release/Refund bằng RabbitMQ; REST nội bộ chỉ đọc trusted quote/trạng thái.

Không quyết định lịch phòng thay Inventory, không sửa receipt/refund thay Payment. Timeout chưa rõ phải query/reconcile; không refund nhầm reservation đã confirmed. State và command outbox commit cùng local transaction.

Thư mục: `src/entrypoints`, `src/core`, `src/data`, `src/bootstrap`, `database/migrations`, `test`. Core không import Nest/ORM/broker.

Tham chiếu: [FR-BK / state machine](../../docs/requirements/SRS.md), [use cases](../../docs/requirements/USE_CASES.md), [messages](../../docs/contracts/MESSAGES.md).
