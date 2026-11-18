# RabbitMQ infrastructure

`definitions.mjs` sinh topology và quyền từ cấu hình local. `rabbitmq.conf` nạp definitions khi broker khởi động.

Thiết kế yêu cầu durable exchanges/queues, service credentials/permissions, persistent delivery, publisher confirms, manual ACK, retry queues và DLQ. Tên topology quy định ở [MESSAGES](../../docs/contracts/MESSAGES.md).

Không commit credential; không hot-loop requeue. Publisher confirm không là business completion; ACK sau local commit. Test cả crash giữa publish/mark sent và commit/ACK. Management UI không public ở demo.
