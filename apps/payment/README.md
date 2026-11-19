# Payment Service

Ứng dụng NestJS. Sở hữu `payment_db`.

`payment.module.ts` đăng ký controller, application service và provider adapter. `entrypoints/*.controller.ts` khai báo HTTP, `dto/payment.dto.ts` giữ schema truy vấn/quản trị, `application` điều phối mutation và webhook, `data` giữ PostgreSQL và adapters. `bootstrap/payment-runtime.service.ts` quản lý broker, reconciliation và refund workers bằng NestJS lifecycle. Webhook tiếp tục nhận raw bytes và trả `{ success }`; public API dùng response interceptor. Test controller chỉ được đăng ký trong profile test với test adapter.

Module: attempts, transfer instructions, receipts/allocation, provider aliases, reconciliation, refunds và review. SePayTransferAdapter dùng bank-transfer Webhooks/API v2 sandbox; test adapter riêng tạo decline/fault có kiểm soát.

PreparePayment chuẩn bị QR, không tự charge tài khoản khách. Chỉ receipt hợp lệ được allocate; payment success chưa là booking confirmed. API UUID khác webhook ID; bank reference không unique. Refund intent/key phải bền trước HTTP; status cuối từ provider, không suy ra chỉ từ outgoing webhook.

Không tính giá mùa/lịch phòng, không chứa Saga coordinator. Không tạo provider_sim_db. Credential chỉ backend, không Git/frontend/log.

Thư mục: `src/entrypoints`, `src/core`, `src/data`, `src/bootstrap`, `database/migrations`, `test`. Adapter con chỉ thêm khi bắt đầu triển khai.

Tham chiếu: [FR-PY / BR tài chính](../../docs/requirements/SRS.md), [API](../../docs/contracts/HTTP_API.md), evidence SePay (`tools/sepay-spike/RESULTS.md`, tài liệu local, không đi kèm Git). Spike cũ không phải code service này.


## Database

Service dùng Prisma. Schema ở `prisma/schema.prisma`, provider ở `src/data/payment-database.ts`; client được sinh riêng khi build. Migration SQL hiện có tiếp tục quản lý schema. Xem [quy trình ORM](../../docs/DEVELOPMENT.md#orm-và-quyền-sở-hữu-database).


## Service độc lập

Thư mục này là build context đầy đủ: package.json, package-lock.json, tsconfig.json, Dockerfile, cấu hình mẫu và source riêng. Không import runtime source từ thư mục cha hoặc service khác.

```sh
npm ci
npm run build
npm test
node --env-file=.env.dev dist/main.js
```

Copy `.env.example` thành `.env.dev` và cấu hình endpoint/credential của service. Build image riêng bằng `docker build -t booking-payment:local .`. `src/modules` chia theo chức năng; `src/platform` là hạ tầng thuộc riêng service; `src/contracts` là snapshot wire v1.

Migration riêng: cấu hình PAYMENT_MIGRATION_URL trong file môi trường dành cho migration, rồi chạy `node --env-file=.env.migration dist/cli/migrate.js`. Runtime không cần migration credential.
