# ADR-003 — Saga orchestration và giao tiếp bền

## Trạng thái

Đã triển khai Saga, inbox/outbox và RabbitMQ adapter; kết quả integration/recovery theo [báo cáo API](../API_ACCEPTANCE_REPORT.md).

## Bối cảnh

Giữ phòng, nhận tiền và xác nhận tài nguyên ở các service/DB khác nhau. Local rollback không hoàn tác transaction đã commit ở service khác. Mất phản hồi tạo kết quả chưa rõ, không mặc định thất bại.

## Quyết định

Saga module trong Booking, lưu state/steps/version/deadline. RabbitMQ command/result cho mutations; REST nội bộ đọc quote/trạng thái. Domain change + outbox cùng transaction; consumer inbox/business result + outbox cùng transaction, ACK sau commit. Tác dụng external refund có intent/key bền và status lookup.

Compensation là release reservation chưa confirmed hoặc refund receipt sau khi có kết quả tài nguyên đủ chắc chắn. Không auto-release confirmed hoặc refund khi confirm chỉ timeout. Recovery workflow riêng xử lý khoản thu muộn sau booking terminal.

## Đánh đổi

Orchestrator thêm trạng thái và bảng nhưng giúp quan sát nhánh lỗi và tái lập quá trình phục hồi. At-least-once đòi hỏi dedup/business keys ở từng participant; không hứa exactly-once transport. Outbox relay/Inbox/recovery có chi phí triển khai nhưng là lõi yêu cầu, không cắt để thêm UI.

## Phương án đã cân nhắc

Choreography phân tán trách nhiệm điều phối, làm tăng công theo dõi các nhánh bù trừ của workflow này. Workflow engine riêng thêm thời gian học/vận hành. Saga service thứ sáu không cần cho một workflow chính. Chỉ HTTP call chain + try/catch không xử lý được crash/unknown và compensation bền.

## Kiểm chứng

AT-12/13/22–27/36–38/42–51. Publisher confirm và consumer ACK là hai cơ chế khác nhau: [RabbitMQ](https://www.rabbitmq.com/docs/confirms).
