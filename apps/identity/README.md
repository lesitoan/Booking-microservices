# Identity/Auth Service

Ứng dụng NestJS. Sở hữu `identity_db`.

Identity quản lý tài khoản, xác thực, phiên và service client. Customer tự đăng ký qua API. Admin được cấp bằng lệnh `pnpm identity:create-admin` theo [hướng dẫn phát triển](../../docs/DEVELOPMENT.md). Identity ký JWT bằng khóa riêng và hỗ trợ refresh rotation cùng thu hồi phiên khi logout.

`identity.module.ts` đăng ký controller, application service, guards và database provider. `entrypoints/auth.controller.ts` nhận HTTP và quản lý refresh cookie; `application/auth.service.ts` điều phối đăng ký, phiên và ký token; `data/users.ts` truy cập PostgreSQL; `core` giữ kiểu và quy tắc nghiệp vụ. Guard kiểm tra Origin hoặc service credential trước pipe Zod. Migration đặt trong `database/migrations`.

Không sở hữu phòng/booking/payment; không service nào khác đọc users DB trực tiếp.

Tham chiếu: [FR-AU / NFR security](../../docs/requirements/SRS.md), [UC-01](../../docs/requirements/USE_CASES.md), [API](../../docs/contracts/HTTP_API.md).


## Database

Service dùng Prisma. Schema ở `prisma/schema.prisma`, provider ở `src/data/identity-database.ts`; client được sinh riêng khi build. Migration SQL hiện có tiếp tục quản lý schema. Xem [quy trình ORM](../../docs/DEVELOPMENT.md#orm-và-quyền-sở-hữu-database).


## Service độc lập

Thư mục này là build context đầy đủ: package.json, package-lock.json, tsconfig.json, Dockerfile, cấu hình mẫu và source riêng. Không import runtime source từ thư mục cha hoặc service khác.

```sh
npm ci
npm run build
npm test
node --env-file=.env.dev dist/main.js
```

Copy `.env.example` thành `.env.dev` và cấu hình endpoint/credential của service. Build image riêng bằng `docker build -t booking-identity:local .`. `src/modules` chia theo chức năng; `src/platform` là hạ tầng thuộc riêng service; `src/contracts` là snapshot wire v1.

Migration riêng: cấu hình IDENTITY_MIGRATION_URL trong file môi trường dành cho migration, rồi chạy `node --env-file=.env.migration dist/cli/migrate.js`. Runtime không cần migration credential.
