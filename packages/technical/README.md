# Tiện ích kỹ thuật dùng chung

Package chứa bootstrap và HTTP module NestJS, correlation, validation pipe Zod, response interceptor, exception filter, JWT/service guards, database provider và adapter RabbitMQ.

`nest-http.ts` giữ hợp đồng HTTP chung. `database.ts` khai báo SQL/transaction port cho outbox và idempotency. `typeorm-database.ts` dùng EntityManager/QueryRunner; `prisma-database.ts` dùng Prisma interactive transaction. Các service tự đăng ký ORM, model và lifecycle kết nối. `db.ts` giữ pool pg cho migration runner và dispatch transaction theo ORM khi ứng dụng chạy. Module và application service nghiệp vụ được khai báo trong từng `apps/<service>`.

Mỗi service sở hữu transaction boundary, retry policy, domain model và quyền truy cập database của mình. Các helper transaction/messaging chỉ được dùng với pool của service gọi.

Tham chiếu [quy tắc phụ thuộc](../../docs/architecture/ARCHITECTURE.md).
