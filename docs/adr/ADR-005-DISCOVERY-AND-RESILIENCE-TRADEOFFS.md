# ADR-005 — Đánh đổi về Service Discoverability (Docker DNS) và Resilience (Timeout + Async Messaging thay vì Circuit Breaker/Bulkhead)

- **Trạng thái:** Đã chấp nhận và triển khai (cập nhật 28/11/2026)
- **Liên quan:** [ARCHITECTURE.md](../architecture/ARCHITECTURE.md), [ADR-001](ADR-001-SERVICE-BOUNDARIES.md), [ADR-003](ADR-003-SAGA-AND-MESSAGING.md)

## 1. Bối cảnh

Hệ thống đặt phòng được xây dựng theo kiến trúc Microservices gồm 5 ứng dụng backend (`api-gateway`, `identity`, `inventory`, `booking`, `payment`), 1 cơ sở dữ liệu vật lý chia 4 logical database/role độc lập, 1 cụm RabbitMQ và Nginx edge trong môi trường Docker Compose (local/single-host EC2).

Khi đối chiếu với nguyên lý **Service Discoverability** của SOA và chiến thuật **Resilience / Fault Tolerance** trong hệ thống phân tán, hai câu hỏi thiết kế cần được quyết định tường minh:

1. Có cần triển khai một **Service Registry động** (như Consul, Eureka) để các service tự đăng ký/hủy đăng ký và tra cứu địa chỉ mạng theo thời gian thực hay không?
2. Có cần cài đặt **Circuit Breaker** và **Bulkhead** trong bộ nhớ của các HTTP client đồng bộ (`api-gateway` và `InventoryHttpAdapter` của `booking`) hay không?

## 2. Quyết định

### 2.1. Service Discoverability qua Infrastructure DNS + Contract Catalog (Không thêm Registry động)

Dự án thực hiện nguyên lý Discoverability của SOA thông qua hai tầng tách biệt:

- **Design-time / Contract Discoverability:** Mỗi service sở hữu đặc tả OpenAPI độc lập (`apps/<service>/docs/openapi.json`), hợp đồng sự kiện có phiên bản (`*.v1`, `schemaVersion: 1`), snapshot upstream tại Gateway (`apps/api-gateway/docs/upstreams/*.openapi.json`) và snapshot phía consumer Web (`apps/web/contracts/gateway.openapi.json`), được kiểm chứng tự động bằng `pnpm run contracts:sync` và `tests/contracts/openapi.test.cjs`.
- **Runtime Location Transparency:** Định vị dịch vụ thực hiện qua tên dịch vụ DNS nội bộ của Docker network và Nginx upstream (`serviceUrl(service)` đọc từ biến môi trường, tuyệt đối không hard-code địa chỉ IP trong mã nguồn), kết hợp endpoint `/health/live` và `/health/ready` cho container orchestrator kiểm tra trạng thái sẵn sàng thực tế.
- **Không bổ sung Eureka/Consul** vào kiến trúc hiện hành.

### 2.2. Bảo vệ phụ thuộc bằng Timeout ngắn, Async Broker & Outbox thay vì Circuit Breaker/Bulkhead nội bộ

- **Giảm thiểu giao tiếp đồng bộ xuyên service:** Trong luồng nghiệp vụ chính, `Booking` chỉ gọi đồng bộ HTTP đọc `Quote` khi khởi tạo đơn và đọc `Reservation` khi watchdog đối chiếu xác nhận bị trễ (`recoverConfirm`). Toàn bộ thao tác giữ phòng, chuẩn bị thanh toán, xác nhận, hủy và hoàn tiền đều đi bất đồng bộ qua RabbitMQ với Transactional Outbox/Inbox.
- **Giới hạn thời gian chờ nghiêm ngặt (Bounded Timeouts):**
  - Outbound HTTP tại `Participants` / `InventoryHttpAdapter` đặt `AbortSignal.timeout(2200)` (2,2 giây), chỉ cho phép tối đa 1 lần thử lại với thao tác `GET` idempotent khi gặp `502/503/504`, và trả lỗi tường minh `503 DEPENDENCY_UNAVAILABLE`.
  - `api-gateway` giới hạn ngân sách public API 5 giây, không bao giờ tự động retry các lệnh mutation để tránh nhân đôi tác vụ.
- **Không cài đặt Circuit Breaker / Bulkhead trong RAM của từng tiến trình** ở phạm vi triển khai hiện tại.

## 3. Lý do và Đánh đổi (Trade-offs)

| Khía cạnh | Lợi ích của quyết định hiện tại | Giới hạn / Chi phí chấp nhận (Trade-off) |
| :--- | :--- | :--- |
| **Không dùng Service Registry động (Consul/Eureka)** | Giảm một thành phần hạ tầng stateful có nguy cơ trở thành Single Point of Failure; tránh lỗi split-brain/heartbeat giả trong môi trường Docker Compose một máy; cấu hình định tuyến minh bạch, dễ kiểm toán bảo mật. | Topology phụ thuộc cấu hình deployment (Compose/Nginx). Chưa hỗ trợ tự động phát hiện instance mới theo metadata nghiệp vụ hoặc health-aware client-side load balancing động. |
| **Không dùng In-Memory Circuit Breaker / Bulkhead** | Tránh trạng thái ngắt mạch không đồng nhất giữa nhiều replica stateless; không che giấu lỗi thật trong các bài kiểm thử fault injection (`AT-45`–`AT-49`); logic điều phối vẫn tập trung thông qua OutboxPort & `InventoryPort`. | Nếu `Inventory` gặp sự cố kéo dài khi lưu lượng tạo đơn tăng đột biến, các request `POST /api/v1/bookings` đồng bộ vẫn phải chờ hết ngưỡng timeout 2,2 giây thay vì fail-fast tức thì; chưa tách connection/concurrency pool riêng cho từng upstream. |

## 4. Điều kiện kích hoạt mở rộng trong tương lai

Nhờ đã tách **`InventoryPort`** (`apps/booking/src/application/ports/inventory.port.ts`) khỏi **`InventoryHttpAdapter`** (`apps/booking/src/adapters/outbound/http/inventory-http.adapter.ts`), hệ thống có thể bổ sung các cơ chế sau **chỉ tại tầng Outbound Adapter mà không phải sửa bất kỳ dòng mã nào ở Domain hay Application Use Case**:

1. **Khi chuyển sang cụm đa node (Kubernetes / Cloud ECS):** Giao trách nhiệm Service Discovery động & health-aware load balancing cho Kubernetes Service / Service Mesh thay vì nhúng SDK Eureka vào code nghiệp vụ.
2. **Khi hệ thống mở rộng thêm nhiều upstream đồng bộ hoặc chạy đa tenant chịu tải cao:** Bọc `InventoryHttpAdapter` bằng chính sách Bulkhead (semaphore giới hạn số request đồng thời theo dependency) và Circuit Breaker (ngắt mạch tạm thời 10–15 giây khi tỷ lệ lỗi 5xx/timeout vượt ngưỡng).
