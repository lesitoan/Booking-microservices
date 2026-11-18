# API Gateway

Ứng dụng NestJS. Ứng dụng là cửa vào HTTP riêng của hệ thống, tổ chức theo routing/policies.

Trách nhiệm: route allowlist, proxy HTTP, giới hạn body/CORS/rate, correlation ID và pass-through status/error. Không DB nghiệp vụ, không Saga, không giữ phòng/thu tiền, không tự retry mutation.

Mã định tuyến ở `src/routing`, khởi tạo ở `src/bootstrap`. Webhook giữ raw body/auth header tới Payment, không yêu cầu JWT Customer. `/internal/*` và test faults không public.

Tham chiếu: [SRS FR-GW](../../docs/requirements/SRS.md), [route/API](../../docs/contracts/HTTP_API.md), [kiến trúc](../../docs/architecture/ARCHITECTURE.md).
