# Tiện ích kỹ thuật dùng chung

Package chứa bootstrap và HTTP module NestJS, correlation, validation pipe Zod, response interceptor, exception filter, JWT/service guards, database provider và adapter RabbitMQ.

`nest-http.ts` giữ hợp đồng HTTP chung. `database.module.ts` đăng ký pool theo service và đóng pool qua lifecycle. Module và application service nghiệp vụ được khai báo trong từng `apps/<service>`.

Mỗi service sở hữu transaction boundary, retry policy, domain model và quyền truy cập database của mình. Các helper transaction/messaging chỉ được dùng với pool của service gọi.

Tham chiếu [quy tắc phụ thuộc](../../docs/architecture/ARCHITECTURE.md).
