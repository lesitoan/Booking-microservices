# Identity/Auth Service

Ứng dụng NestJS. Sở hữu `identity_db`.

Identity quản lý tài khoản, xác thực, phiên và service client. Customer tự đăng ký qua API. Admin được cấp bằng lệnh `pnpm identity:create-admin` theo [hướng dẫn phát triển](../../docs/DEVELOPMENT.md). Identity ký JWT bằng khóa riêng và hỗ trợ refresh rotation cùng thu hồi phiên khi logout.

`identity.module.ts` đăng ký controller, application service, guards và database provider. `entrypoints/auth.controller.ts` nhận HTTP và quản lý refresh cookie; `application/auth.service.ts` điều phối đăng ký, phiên và ký token; `data/users.ts` truy cập PostgreSQL; `core` giữ kiểu và quy tắc nghiệp vụ. Guard kiểm tra Origin hoặc service credential trước pipe Zod. Migration đặt trong `database/migrations`.

Không sở hữu phòng/booking/payment; không service nào khác đọc users DB trực tiếp.

Tham chiếu: [FR-AU / NFR security](../../docs/requirements/SRS.md), [UC-01](../../docs/requirements/USE_CASES.md), [API](../../docs/contracts/HTTP_API.md).


## Database

Service dùng Prisma. Schema ở `prisma/schema.prisma`, provider ở `src/data/identity-database.ts`; client được sinh riêng khi build. Migration SQL hiện có tiếp tục quản lý schema. Xem [quy trình ORM](../../docs/DEVELOPMENT.md#orm-và-quyền-sở-hữu-database).
