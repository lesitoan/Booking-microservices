# Identity/Auth Service

**Khung NestJS dự kiến, chưa có mã chạy.** Sở hữu `identity_db`.

Module: accounts, authentication, refresh sessions, service clients. Chỉ có hai role: Customer tự đăng ký, Admin seed cho cơ sở duy nhất. JWT ký bất đối xứng, refresh rotation, logout revoke refresh theo giới hạn SRS. Private key chỉ ở Identity, không đưa vào Git.

`src/entrypoints` nhận HTTP/job; `core` chứa domain/application/ports; `data` chứa persistence/crypto adapters; `bootstrap` wiring. Migration đặt `database/migrations`, tests trong `test`.

Không sở hữu phòng/booking/payment; không service nào khác đọc users DB trực tiếp.

Tham chiếu: [FR-AU / NFR security](../../docs/requirements/SRS.md), [UC-01](../../docs/requirements/USE_CASES.md), [API](../../docs/contracts/HTTP_API.md).
