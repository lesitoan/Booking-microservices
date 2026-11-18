# ADR-001 — Stack và ranh giới ứng dụng

## Trạng thái

Quyết định của thiết kế 0.3; chưa triển khai hoặc nghiệm thu ứng dụng.

## Bối cảnh

Hệ thống cần bốn service nghiệp vụ để tách quyền sở hữu dữ liệu và kiểm chứng giao dịch phân tán. REST phục vụ truy vấn, RabbitMQ phục vụ workflow. Gateway là một ứng dụng NestJS riêng cùng stack backend.

## Quyết định

5 backend NestJS: API Gateway, Identity, Inventory/Catalog, Booking, Payment; React SPA. Catalog/giá/quote/reservation cùng Inventory để bảo vệ invariant tại nơi sở hữu. Booking điều phối, Payment giữ ledger/provider integration. Monorepo, DB/role riêng; shared packages chỉ contracts/technical helpers.

Một hồ sơ cơ sở duy nhất, không marketplace/multi-tenant. Admin quản lý mọi phòng/giá; Customer vẫn chỉ được xem/thao tác booking/payment của mình. API quản trị dùng `/admin/property` và `/admin/rooms/*`, không chọn/create thêm cơ sở.

## Đánh đổi

Gateway riêng thêm một app cần build/test/health/proxy security, nhưng cung cấp cửa vào có contract rõ và dùng chung stack backend. Một Inventory chứa nhiều module nhưng tránh tách pricing/room availability thành distributed transaction không cần thiết. Monorepo dễ phối hợp nhưng phải kiểm soát import để không thành shared domain/database.

## Phương án đã cân nhắc

Gateway NestJS cung cấp nơi thực hiện route allowlist, passthrough và kiểm thử chính sách HTTP. Monolith không đáp ứng mục tiêu 4 service. Tách Catalog/Pricing/Saga thành nhiều app làm tăng vận hành vượt phạm vi. Nhiều ngôn ngữ không có lợi thế đủ lớn trong phạm vi hệ thống.

## Kiểm chứng

AT-05/06/49/50/52/58/59; dependency checks, route allowlist, ownership và không query DB chéo. C4 và cấu trúc thực phải phản ánh số app đã chọn.
