# Identity/Auth Service

Ứng dụng NestJS. Sở hữu `identity_db`.

Identity quản lý tài khoản, xác thực, phiên và service client. Customer tự đăng ký qua API. Admin được cấp bằng lệnh `pnpm identity:create-admin` theo [hướng dẫn phát triển](../../docs/DEVELOPMENT.md). Identity ký JWT bằng khóa riêng và hỗ trợ refresh rotation cùng thu hồi phiên khi logout.

`src/entrypoints` nhận HTTP/job; `core` chứa domain/application/ports; `data` chứa persistence/crypto adapters; `bootstrap` wiring. Migration đặt `database/migrations`, tests trong `test`.

Không sở hữu phòng/booking/payment; không service nào khác đọc users DB trực tiếp.

Tham chiếu: [FR-AU / NFR security](../../docs/requirements/SRS.md), [UC-01](../../docs/requirements/USE_CASES.md), [API](../../docs/contracts/HTTP_API.md).
