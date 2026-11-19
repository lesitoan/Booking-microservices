# API Gateway

Ứng dụng NestJS, cửa vào HTTP riêng của hệ thống. `GatewayModule` đăng ký `GatewayController`, `GatewayService` và hạ tầng HTTP dùng chung. Controller nhận request; service thực hiện allowlist, proxy và các chính sách HTTP.

Trách nhiệm: route allowlist, proxy HTTP, giới hạn body/CORS/rate, correlation ID và pass-through status/error. Không DB nghiệp vụ, không Saga, không giữ phòng/thu tiền, không tự retry mutation.

Mã định tuyến ở `src/routing`, khởi tạo ở `src/bootstrap`. Webhook giữ raw body/auth header tới Payment, không yêu cầu JWT Customer. `/internal/*` và test faults không public.

Tham chiếu: [SRS FR-GW](../../docs/requirements/SRS.md), [route/API](../../docs/contracts/HTTP_API.md), [kiến trúc](../../docs/architecture/ARCHITECTURE.md).


## Service độc lập

Thư mục này là build context đầy đủ: package.json, package-lock.json, tsconfig.json, Dockerfile, cấu hình mẫu và source riêng. Không import runtime source từ thư mục cha hoặc service khác.

```sh
npm ci
npm run build
npm test
node --env-file=.env.dev dist/main.js
```

Copy `.env.example` thành `.env.dev` và cấu hình endpoint/credential của service. Build image riêng bằng `docker build -t booking-api-gateway:local .`. `src/modules` chia theo chức năng; `src/platform` là hạ tầng thuộc riêng service; `src/contracts` là snapshot wire v1.
