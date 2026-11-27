# Làng Lá HomeStay — hệ thống đặt phòng

Đặt phòng theo đêm cho **một cơ sở duy nhất**. Khách chọn phòng cụ thể, lấy báo giá, giữ chỗ tạm và thanh toán toàn bộ qua chuyển khoản SePay Sandbox. Booking điều phối Saga; Inventory bảo vệ lịch phòng, Payment quản lý khoản thu/đối soát/hoàn tiền.

**Người mới bắt đầu:** xem [cài đặt và chạy từ checkout mới](docs/SETUP.md), gồm Docker local, env, web, tài khoản, seed và xử lý lỗi. Không cần cấu hình server hoặc tài khoản SePay để chạy luồng local cơ bản.

## Hiện đã có

- **Backend:** 4 service nghiệp vụ NestJS và API Gateway độc lập, mỗi app có manifest, lockfile, Dockerfile và env riêng. Compose chung ghép PostgreSQL, RabbitMQ, migration và Nginx edge. Identity/Payment dùng Prisma; Inventory/Booking dùng TypeORM. Gateway không có DB.
- **Web:** Next.js App Router + TypeScript, Redux Toolkit/RTK Query, Tailwind và Radix. Trang chủ Làng Lá, ảnh chung, tìm phòng, tải thêm 4 phòng/lần, lịch tuần/tháng, đăng ký/đăng nhập, báo giá, đặt/hủy trước thanh toán, lịch sử và thanh toán sandbox. Khu Admin có quản lý phòng và giá, lịch phòng, vận hành lưu trú, đối soát, hoàn tiền, khách hàng và thống kê doanh thu. Khách có thể xem hồ sơ và đổi mật khẩu. Web chạy ngoài Compose tại cổng 3001.
- **Thanh toán:** profile `test` dùng adapter nội bộ, không có QR SePay; profile `dev` có thể cấu hình `sandbox` để hiện QR và nhận giao dịch Test mode. `dev` mới sinh mặc định `disabled`. Xem [cài đặt sandbox](apps/web/docs/SANDBOX_PAYMENT.md).

## Chạy nhanh backend local

Cần Node.js 24+, Docker Engine/Desktop và Compose v2 đang chạy. Từ root:

```sh
node infra/docker/prepare-env.mjs test
```

Thêm origin `http://localhost:3001,http://127.0.0.1:3001` vào `CORS_ORIGINS` của **cả** `config/test/.env.identity` và `config/test/.env.api-gateway`, giữ origin Gateway 18080. Sau đó:

```sh
docker compose --env-file config/test/.env up -d --build --wait
```

Gateway ở `http://localhost:18080`, API `/api/v1`, readiness `/health/ready`. Mở terminal khác để cài/chạy web theo [SETUP](docs/SETUP.md#4-cài-và-chạy-web). Không cần install ở root cho luồng Docker này.

Checkout mới chỉ có **2 phòng seed, chưa có ảnh**. 8 phòng có ảnh đã thêm trên môi trường dev không tự xuất hiện trong DB mới. Thương hiệu/8 ảnh hero và thư viện FE ở `apps/web/src/lib/constants/homestay.ts`; màu chủ đạo `rgb(0, 59, 149)` ở `apps/web/src/styles/tokens.css`.

## Luồng nghiệp vụ

1. Inventory cấp quote có hạn 2 phút, chưa giữ phòng.
2. Customer tạo booking bằng quote; Saga yêu cầu Inventory giữ phòng tối đa 10 phút nếu còn trống.
3. Customer bắt đầu thanh toán; Payment cấp hướng dẫn/QR theo adapter và hạn hợp lệ.
4. Webhook hoặc đối soát ghi nhận khoản thu; Booking yêu cầu Inventory xác nhận reservation. FE chỉ hiển thị thành công khi backend xác nhận.
5. Khi thất bại xác định, Saga nhả tài nguyên. Khoản tiền không thể phân bổ/xác nhận được xử lý theo review/refund của Payment.

Một booking gồm một phòng, 1–30 đêm, khoảng ngày `[checkIn, checkOut)` và timezone `Asia/Ho_Chi_Minh`. Chưa hỗ trợ thuê theo giờ, nhiều cơ sở, giỏ nhiều phòng hoặc đặt cọc. Khách có thể yêu cầu hủy toàn bộ đơn đã xác nhận theo mốc 48/24 giờ. Lễ tân dùng mã nhận phòng để xác nhận check-in. Lịch công khai chỉ trả trạng thái phòng, không lộ danh tính khách. Xem [SRS](docs/requirements/SRS.md).

## Cấu trúc

```text
apps/identity, inventory, booking, payment/  # NestJS + DB/migration riêng
apps/api-gateway/                           # Routing/policy; không DB
apps/web/                                   # Next.js, dependency/env riêng
apps/<backend>/src/contracts/               # Validator/wire schema của service
apps/<backend>/docs/openapi.json            # Spec do service phát hành
apps/api-gateway/docs/upstreams/            # Snapshot spec backend
infra/                                     # Runner, PostgreSQL, RabbitMQ, Nginx
compose.yaml                               # Một Compose cho hệ thống backend
config/                                    # Env/topology được sinh local; không commit
tests/                                     # Contract, kiến trúc, integration và load
tools/                                     # Điều phối npm, OpenAPI, kiểm tra độc lập
docs/                                      # Hướng dẫn, yêu cầu, kiến trúc và ADR
```

Không có runtime package/DB dùng chung giữa các service. Root script chỉ điều phối; `tools/sepay-spike` là công cụ local bị ignore, **không đi kèm clone**.

## Tài liệu

| Tài liệu | Nội dung |
| --- | --- |
| [Cài đặt từ đầu](docs/SETUP.md) | Cấu hình mới, Docker + web, Customer/Admin, dữ liệu và lỗi thường gặp |
| [Development](docs/DEVELOPMENT.md) | Service riêng, remote env, migration, build, scale và kiểm thử |
| [Web](apps/web/README.md) / [Sandbox](apps/web/docs/SANDBOX_PAYMENT.md) | FE và demo QR/Test mode |
| [SRS](docs/requirements/SRS.md) / [Use cases](docs/requirements/USE_CASES.md) | Phạm vi và nghiệp vụ |
| [Kiến trúc](docs/architecture/ARCHITECTURE.md) / [ADR](docs/adr/README.md) | Ownership, Saga, ORM và các quyết định |
| [HTTP API](docs/contracts/HTTP_API.md) / [Messages](docs/contracts/MESSAGES.md) | Routes, quyền, lỗi và wire contracts |
| [OpenAPI Gateway](apps/api-gateway/docs/openapi.json) | Schema thực thi; file spec, không phải Swagger UI |
| [Báo cáo API](docs/API_ACCEPTANCE_REPORT.md) / [Tiến độ FE](apps/web/docs/IMPLEMENTATION_STATUS.md) | Bằng chứng theo từng mốc, phần còn lại |

[Bản đồ tài liệu](docs/README.md) phân biệt hướng dẫn hiện hành với báo cáo lịch sử và tài liệu học phần.
