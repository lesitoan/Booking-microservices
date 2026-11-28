# Kiến trúc và cấu trúc dự án

**Đặc tả thiết kế 0.5 (đồng bộ mã nguồn ngày 28/11/2026).** Cấu trúc backend, frontend và cách chạy hiện hành được đối chiếu trong [hướng dẫn phát triển](../DEVELOPMENT.md), [C4 Level 3 Component View](C4_COMPONENTS.md) và [báo cáo tách service](../SERVICE_ISOLATION_REPORT.md). Các bảng dữ liệu dưới đây là mô hình logic, không thay thế migration thuộc từng service. [SRS](../requirements/SRS.md) quy định nghiệp vụ; tài liệu này mô tả service ownership, hướng phụ thuộc Clean/Hexagonal, transaction và cách phối hợp để đáp ứng các yêu cầu đó. Cả 5 backend service, ORM/migration/deployment và toàn bộ giao diện Customer cùng 8 phân khu Admin trong `apps/web` đều đã được triển khai và có kiểm thử tự động bảo vệ.

## 1. Kiến trúc tổng thể và quyết định chính

| Nội dung | Thiết kế |
| --- | --- |
| Ứng dụng | 5 NestJS backend: api-gateway, identity, inventory, booking, payment; 1 web Next.js App Router + React/Redux Toolkit |
| Phân tách | 4 bounded context nghiệp vụ; Gateway là thành phần kỹ thuật có tiến trình riêng |
| Dữ liệu | PostgreSQL, 4 DB/roles riêng trên một server local; không DB của Gateway |
| Saga | Orchestrator trong Booking, state/steps/outbox lưu bền |
| Phòng | Một phòng vật lý, khoảng ngày nửa mở; DB constraint + transaction tại Inventory |
| Cơ sở / role | Một property_profile duy nhất, toàn bộ phòng của một khách sạn/homestay; Customer và Admin |
| Giao tiếp | REST JSON cho public/read nội bộ, RabbitMQ cho command/result Saga |
| Provider | SePay bank-transfer sandbox, adapter trong Payment; test adapter gây lỗi riêng |
| Discovery | Service names trong Docker network; không hard-code IP |
| Persistence | Identity/Payment dùng Prisma; Inventory/Booking dùng TypeORM; mỗi service sở hữu schema/entity, transaction và migration |
| Công cụ backend | npm/lockfile/build riêng từng service; root pnpm chỉ điều phối kiểm thử và tài liệu, không cung cấp runtime dependency |

Kiến trúc tổng thể là Microservices; nội bộ bốn service nghiệp vụ tổ chức theo feature module NestJS, domain model và adapter thuộc service. Gateway tổ chức theo routing/policies, không cần domain layer. CQRS hoặc một kiến trúc khác nhau cho từng service chưa thuộc thiết kế này. Phiên bản dependency và lockfile phải được cung cấp khi triển khai; không dùng provider simulator thường trực, provider_sim_db, Redis lock hoặc workflow engine trong P0.

## 2. Context — C4 Level 1

```mermaid
flowchart LR
    C[Customer] -->|Tìm, giữ, trả tiền, xem kết quả| S[Nền tảng đặt phòng]
    A[Admin cơ sở] -->|Quản lý phòng, giá, lịch và phục hồi có kiểm soát| S
    C -->|Chuyển khoản theo QR trên sandbox| P[SePay và ngân hàng giả lập]
    S -->|API giao dịch và refund sandbox| P
    P -->|Webhook giao dịch có xác thực| S
```

Ngân hàng/SePay là hệ thống ngoài; Customer thực hiện hành động chuyển khoản. Việc nhấn Thanh toán trong nền tảng không phải lệnh backend tự debit tài khoản khách.

## 3. Containers — C4 Level 2

```mermaid
flowchart TB
    U[Customer / Admin] --> WEB[Next.js Web]
    SP[SePay sandbox] -->|Webhook| EDGE
    subgraph SYS[Nền tảng booking]
      WEB -->|Proxy /api/v1| EDGE[Nginx edge]
      EDGE --> GW[NestJS API Gateway]
      GW --> AU[NestJS Identity]
      GW --> IV[NestJS Inventory / Catalog]
      GW --> BK[NestJS Booking + Saga]
      GW --> PY[NestJS Payment]
      BK -->|REST đọc quote / reservation| IV
      BK -->|REST đọc trạng thái tài chính khi recovery| PY
      BK <-->|Commands / Results| MQ[RabbitMQ]
      IV <-->|Commands / Results| MQ
      PY <-->|Commands / Results| MQ
      AU --> ADB[(identity_db)]
      IV --> IDB[(inventory_db)]
      BK --> BDB[(booking_db)]
      PY --> PDB[(payment_db)]
    end
    PY -->|API giao dịch / refund / status| SP
```

Service nhận request có JWT Customer/Admin tự xác minh chữ ký, issuer, audience và quyền. Booking, Inventory và Payment xác nhận phiên hiện hành với Identity qua mạng nội bộ sau khi xác minh token. Các lời gọi nghiệp vụ giữa service dùng service identity và scope giới hạn. RabbitMQ không phải DB nghiệp vụ và không thay Saga history. Admin quản lý toàn bộ phòng của cơ sở duy nhất; Customer vẫn phải được kiểm tra quyền sở hữu booking/payment của mình.

Frontend tại apps/web dùng Next.js App Router, Redux Toolkit/RTK Query; next dev cổng 3001, production chạy next build + next start. Next rewrites /api/v1 đến API_GATEWAY_URL (mặc định 18080). Web chưa có Dockerfile và chưa nằm trong Compose. Nginx edge bind loopback, phân phối qua Docker DNS tới Gateway và các service. Gateway NestJS xử lý allowlist/policy, không tự terminate HTTPS; khi public cần ingress/reverse proxy TLS riêng. Runner HTTPS sandbox chỉ expose webhook, không public toàn bộ web/API.

## 4. Gateway NestJS riêng

Gateway là `apps/api-gateway`, không chứa repository/domain entities hoặc service-to-service workflow. Chỉ các route allowlist trong [HTTP_API](../contracts/HTTP_API.md) được proxy.

- `/api/v1/auth/*` và `/api/v1/admin/users/*` → Identity; `/api/v1/property`, `/rooms`, `/availability-calendar`, `/quotes`, `/admin/property`, `/admin/rooms` và `/admin/rooms/*` → Inventory; chọn route cụ thể, không đưa mọi `/admin/*` sang một upstream.
- `/api/v1/bookings/*` và `/api/v1/admin/sagas/*`, `/api/v1/admin/bookings/*` và `/api/v1/admin/statistics/revenue` → Booking.
- `/api/v1/payments/*`, `/api/v1/admin/payments/*` → Payment.
- `/webhooks/sepay` → Payment webhook, giữ raw bytes/auth header; không JWT guard Customer, không wrap response.
- `/internal/*`, broker/DB admin và fault routes không nằm trong allowlist.
- Request user chuyển Authorization/Idempotency-Key và response Set-Cookie của auth route; loại bỏ header giả danh `X-User-*`, không dùng chúng để tạo principal.
- Không tự retry mutation. Upstream timeout là 504/DEPENDENCY_TIMEOUT; upstream không kết nối là 502/DEPENDENCY_UNAVAILABLE, không suy ra nghiệp vụ đã rollback.
- Ngân sách timeout public API 5 giây; webhook proxy 10 giây, handler mục tiêu phản hồi sau local transaction ngắn. Thời gian này là cấu hình hệ thống, không đổi retry contract provider.
- Giới hạn raw webhook body 64 KiB; public JSON 256 KiB; payload vượt → 413, không chuyển xuống service.
- Rate limit local memory ở một Gateway instance được công bố giới hạn; không dùng nó làm bằng chứng distributed limiter.

Việc scale Gateway sau này không thay đổi idempotency/domain guards ở backend. Khi Identity tắt, token còn hạn với public key đã cache vẫn có thể được backend xác minh; login/refresh mới có thể unavailable.

## 5. Cấu trúc monorepo

```text
apps/<service>/
  package.json + package-lock.json
  Dockerfile + .dockerignore + .env.example
  tsconfig.json
  src/
    main.ts + app.module.ts
    domain/                  # Aggregates, Value Objects, Domain Policies, DomainError (thuần túy)
    application/             # Use Cases, Saga Coordinator/Recovery, Outbound Ports (booking/inventory/payment)
    adapters/outbound/       # Persistence (TypeORM/Prisma/SQL), HTTP Participant, Outbox, Payment Strategies
    modules/<feature>/       # Inbound NestJS Controllers, DI Module wiring, Read Queries
    platform/                # NestJS HTTP filter/pipe/guard, DB pool, Transactional Outbox/Inbox runtime
    contracts/               # Wire schemas (HTTP Zod & Event v1) riêng của service
  database/migrations/       # Bốn service nghiệp vụ
  prisma/                    # Identity và Payment
  test/                      # Unit tests (Domain/UseCase) và Architecture Boundary tests
apps/*/docs/openapi.json     # Spec từng service
apps/api-gateway/docs/upstreams/ # Snapshot JSON từ backend
apps/web/                    # Next.js App Router (Customer + Admin UI), contracts/gateway.openapi.json, Vitest & Playwright
compose.yaml                 # Ghép image, DB/broker và Nginx discovery
infra/{docker,postgres,rabbitmq,nginx}/
tests/{contracts,integration,architecture,scaling,concurrency,load,performance}/
```

Mỗi backend có feature module, dependency/lockfile, Dockerfile và build riêng; bốn service nghiệp vụ sở hữu migration riêng. Controller nhận HTTP qua decorator; application service điều phối use case; core giữ mô hình nghiệp vụ; data chứa truy vấn và adapter. NestJS dependency injection nối providers trong feature module của từng service. Dependency, lockfile, build context và migration runner đều nằm trong service. Runtime không import source bên ngoài thư mục của mình. Worker khởi động bằng `OnApplicationBootstrap`, dừng bằng `BeforeApplicationShutdown`; pool PostgreSQL đóng trong `OnApplicationShutdown`.

Identity và Payment dùng Prisma với schema/client riêng; Inventory và Booking dùng TypeORM với entity/DataSource riêng. CRUD dùng ORM; các câu SQL chuyên biệt chạy trên transaction của ORM. Migration SQL tiếp tục giữ constraint PostgreSQL và quyền theo database, TypeORM tắt synchronize.

### 5.1. Quy tắc phụ thuộc

1. Entry points chuyển HTTP/message/job thành application command; không tính giá, giữ phòng hay sửa state bằng controller.
2. Core/domain chứa value objects, entities, invariants và transition guards; không import Nest, ORM, broker hoặc provider SDK.
3. Core/application điều phối use case trong bounded context; Booking application có Saga coordinator; không đưa Inventory pricing rule sang Saga.
4. Core/ports khai báo repository, clock, event publication, participant read client và PaymentProvider interface cần thiết.
5. Data adapters hiện thực ports, chịu trách nhiệm SQL/transaction, broker, auth verification plumbing và SePay normalization.
6. Bootstrap là nơi wiring DI/config; domain không đọc `.env`.
7. `apps/<service>/src/contracts` chứa schema wire riêng của service, không chia sẻ aggregate/ORM entity; `apps/<service>/src/platform` cung cấp HTTP module NestJS, guard JWT/service scope, validation pipe Zod, response interceptor, exception filter (ánh xạ `DomainError` sang `ApiError`), database provider và các adapter kỹ thuật thuộc service đó; runtime không dùng package hạ tầng chung. Các quy tắc phụ thuộc từ mục 1–6 được kiểm tra tự động qua [clean-boundaries.test.cjs](../../tests/architecture/clean-boundaries.test.cjs), và sơ đồ C4 Level 3 tương ứng được mô tả chi tiết tại [C4_COMPONENTS.md](C4_COMPONENTS.md).

### 5.2. Module theo service

| Service | Module nghiệp vụ | Adapter chính |
| --- | --- | --- |
| Identity | Auth, quản trị tài khoản, ServiceAuth, Database | Argon2id, JWT/JWKS, phiên refresh, quản lý tài khoản và nhật ký |
| Inventory | Catalog, Quotes, Reservations, InternalApi, Database | PostgreSQL reservation transactions, message handlers |
| Booking | Bookings, Workflow, Sagas, Participants, Database | Inventory/Payment read clients, outbox/inbox, saga repositories |
| Payment | Attempts, Webhooks, Operations, Providers, Database | SePayTransferAdapter, test adapter, provider-ID mapping |
| Gateway | Routing | HTTP proxy, correlation logging |

Không tạo các class/pattern rỗng chỉ để đủ tên học phần. Các module có thể là thư mục trong một app, không phải mỗi module là một service.

## 6. Mô hình dữ liệu logic theo service sở hữu

Đây là danh mục thiết kế, không phải migration/schema đã chạy. ID tham chiếu xuyên service là logical reference, không foreign key.

| DB / bảng | Dữ liệu quan trọng | Ràng buộc / mục đích |
| --- | --- | --- |
| identity.users | id, email, password_hash, display_name, role, session_version, account_state, account_version | Email chuẩn hóa duy nhất, role do server cấp, version phiên và version thao tác khóa độc lập |
| identity.refresh_families | id, user_id, expires_at, revoked_at | Hạn và quyết định thu hồi cho cả phiên đăng nhập |
| identity.refresh_tokens | token_hash, family_id, used_at | Xoay refresh token và nhận diện token đã dùng lại |
| identity.service_clients | id, scopes | Allowlist theo audience và scope. Credential do service đọc từ env. |
| identity.identity_audit | user_id, family_id, actor_user_id, action, reason, created_at | Theo dõi phiên và thao tác tài khoản, không lưu token hoặc mật khẩu |
| inventory.property_profile | singletonKey=PRIMARY, name, city, address, description, images, timezone, acceptingBookings, version | Đúng một row được seed, constraint singleton; không API tạo/xóa hồ sơ, timezone demo cố định |
| inventory.rooms | id, code, capacity, basePrice, active, version | Code unique toàn hệ thống, không propertyId/owner đối tác; mọi phòng thuộc cơ sở duy nhất |
| inventory.daily_prices | roomId, date, price | Unique(roomId,date), một override/ngày |
| inventory.quotes | id, ownerId, roomId, stay, guestCount, nightlySnapshot, amount, expiresAt | Immutable snapshot; giá nguyên đồng |
| inventory.reservation_intents | reservationId, bookingId, roomId, quoteId, status, request fingerprint, result | Unique booking/quote intent; tombstone chặn late Hold |
| inventory.reservations | id, bookingId, roomId, stay, status, heldAt, expiresAt, confirmedAt, version | Unique bookingId; no overlap HELD/CONFIRMED cùng room |
| booking.bookings | id, ownerId, quoteId, reservationId, attemptId, snapshot, state, reason, version | Unique quoteId, stable IDs, allowed actions từ state |
| booking.account_booking_gates | owner_id, version, blocked, blocking_booking_id, blocking_state | Booking lưu quyết định chặn tạo đơn và trả lại kết quả cho cùng version |
| booking.booking_cancellations | booking_id, status, refund_amount, refund_state | Quyết định hủy và số đã duyệt/đã hoàn dùng trong thống kê |
| booking.booking_sagas | id, bookingId, state, currentStep, deadline, version/lease | Một workflow đặt phòng chính/booking |
| booking.saga_steps | sagaId, operationKey, command/result IDs, state, attempts, timestamps | Operation key unique và result history |
| booking.booking_recovery | id, bookingId, receiptId, state, reservationClosedProof, deadline, lastError | Unique recovery reason/receipt; xử lý tiền muộn sau terminal |
| payment.payment_attempt_intents | attemptId, bookingId, status, closeReason, operation fingerprint/result | CLOSED tombstone chặn Prepare muộn khi Close đến trước; serialized theo attemptId |
| payment.payment_attempts | id, bookingId, ownerId, amount, currency, paymentCode, deadline, state, instructionsClosed | Unique bookingId và code; không tái dùng mã |
| payment.receipts | canonicalReceiptId, bankAccountId, bankDate, code, type, amount, disposition | Mỗi khoản thu/chi có record; reference không globally unique |
| payment.provider_event_aliases | source, sourceId, canonicalReceiptId, mapping evidence | Unique(source,sourceId); API UUID và webhook ID khác namespace; verdict lưu theo nguồn notification đã xử lý để replay không bị đổi |
| payment.receipt_allocations | receiptId, attemptId, allocatedAmount, createdAt | Unique receiptId và attemptId trong MVP; chặn hai success allocations |
| payment.payment_refunds | id, receiptId, compensationKey, providerKey, amount, state, providerRefundId | Stable key; mọi intent nonterminal + SUCCEEDED giữ hạn mức dưới khóa receipt; tổng không vượt khoản thu |
| payment.payment_reconcile_jobs | id, scope, attempt_id, receipt_id, state, next_run, lease_id, tries | Job đối soát chủ động và theo yêu cầu |
| payment.payment_reconcile_cursor | singleton, provider_cursor, checked_at | Điểm tiếp tục của đợt quét toàn hệ thống |
| payment.payment_reviews | id, receiptId/attemptId, reason, state, operatorAction, timestamps | Không tự sửa ledger/state để đóng review |
| inventory/booking/payment.http_idempotency | actor, action, resource, key, fingerprint, lease, response | Unique scope key, in-progress recovery, response replay |
| các service.inbox | consumer, messageId, operationKey, result identity | Chống delivery trùng và business operation trùng |
| các service.outbox | messageId, envelope, state, lease, attempts, nextAttemptAt | Domain change + outbox cùng local transaction |
| các service.audit | actor/action/resource/transition/reason/correlation/time | Audit dữ liệu của service sở hữu |

Catalog mutation cũng cần HTTP idempotency record ở Inventory nếu endpoint yêu cầu key; không chia bảng idempotency chung xuyên DB. Identity refresh rotation là guard token/session riêng, không nhận Idempotency-Key chung. Chỉ Admin sửa hồ sơ/phòng/giá; không cần kiểm tra tenant/chủ sở hữu phòng. Cờ acceptingBookings được kiểm tra nhất quán khi quote/hold, còn các hold đã cấp vẫn được confirm khi hợp lệ. Room version tăng khi sửa metadata, base price hoặc batch daily prices; If-Match của các thao tác đó dùng cùng room version, không có version rời cho giá ngày trong P0.

### Khóa tài khoản và thu hồi phiên

Identity tăng phiên bản thao tác và lưu trạng thái chuyển tiếp trước khi gọi Booking bằng JWT riêng, audience Booking, scope booking:account-gate. Booking dùng cùng một advisory transaction lock theo owner cho kiểm tra đơn đang hoạt động và tạo đơn. Nếu tạo đơn thắng, yêu cầu khóa trả booking cản trở. Nếu khóa thắng, Booking từ chối tạo đơn đến khi được mở khóa. Khi thiếu phản hồi, Identity giữ trạng thái chuyển tiếp và thử lại cùng version để nhận kết quả đã lưu. Mỗi service ghi vào DB của mình.

Đổi mật khẩu hoặc khóa thành công tăng session_version và thu hồi các refresh family trong cùng transaction ở Identity. Access token cũ bị từ chối khi các service xác nhận phiên. Logout thu hồi refresh family của phiên hiện tại và xóa cookie.

### Thống kê doanh thu

Booking tổng hợp trực tiếp bookings và booking_cancellations. Khoản thu gộp được ghi nhận khi đơn được xác nhận, theo ngày tạo đơn giờ Việt Nam. Đơn hủy đã hoàn tất làm giảm doanh thu ròng của ngày đó theo số tiền được duyệt. Kết quả hoàn tiền do Payment báo về Booking chỉ cập nhật chỉ số đã hoàn. Màn thống kê đọc cùng API theo ngày, tuần hoặc tháng.

### 6.1. Quan hệ logic trọng tâm

```mermaid
erDiagram
    PROPERTY_PROFILE ||--o{ ROOM : single_facility_context
    ROOM ||--o{ DAILY_PRICE : has
    ROOM ||--o{ QUOTE : prices
    ROOM ||--o{ RESERVATION : occupies
    QUOTE ||--o| RESERVATION_INTENT : used_for
    BOOKING ||--|| BOOKING_SAGA : coordinates
    BOOKING_SAGA ||--o{ SAGA_STEP : records
    BOOKING ||--o{ RECOVERY_WORKFLOW : may_need
    PAYMENT_ATTEMPT ||--o| RECEIPT_ALLOCATION : paid_by
    RECEIPT ||--o| RECEIPT_ALLOCATION : allocated_once
    RECEIPT ||--o{ PROVIDER_EVENT_ALIAS : identified_by
    RECEIPT ||--o{ REFUND : returned_by
```

Các entity trong sơ đồ thuộc nhiều DB; đường nối thể hiện quan hệ nghiệp vụ, không cho phép join/FK xuyên DB. Quan hệ property_profile–room biểu diễn ngữ cảnh một cơ sở, không yêu cầu propertyId trên room. Payment attempt có thể được liên kết nhiều receipt theo code nhưng chỉ một receipt được allocate; các receipt dư đi review/recovery.

## 7. Inventory: transaction và chống overlap

PostgreSQL có range types/exclusion constraints để biểu diễn không giao nhau; thiết kế chọn `daterange` theo `[)` với ràng buộc loại trừ roomId + overlap cho trạng thái HELD/CONFIRMED. Cần kiểm chứng trên PostgreSQL thật, không coi ORM tự sinh schema là đủ. [Tài liệu PostgreSQL](https://www.postgresql.org/docs/current/rangetypes.html#RANGETYPES-CONSTRAINT).

Trình tự HoldRoom:

1. Validate message/auth/version và operation payload.
2. Mở local transaction; đọc/giữ shared lock ngắn ở profile trước room → intent → reservation theo cùng lock order. Admin đổi acceptingBookings lấy exclusive lock profile; các hold của room khác nhau vẫn cùng giữ shared lock được, không khóa độc quyền toàn cơ sở cho mọi booking.
3. Đọc thời gian DB **sau khi lấy khóa**, không dùng timestamp bắt đầu transaction đã cũ sau thời gian đợi.
4. Nếu intent CLOSED/REJECTED hoặc operation đã xử lý, trả lại kết quả đã lưu; không tạo hold mới.
5. Đóng HELD quá hạn của room, lưu expiry outbox; kiểm tra quote/Customer owner/stay/room active/acceptingBookings/deadline. Guard tắt nhận mới được serialize với thao tác cấp hold để thứ tự commit có nghĩa; không dùng cờ ở cache frontend làm nguồn thẩm quyền.
6. Kiểm tra overlap và insert hold với TTL 10 phút; constraint là hàng rào cuối, không chỉ application check trước insert.
7. Lưu intent result, inbox, domain state và result outbox; commit rồi ACK.

Confirm/Release/Expiry dùng cùng serialize/lock order. Exclusion violation cần rollback/savepoint đúng trước khi ghi result từ chối; không tiếp tục transaction PostgreSQL đã abort. Không đặt điều kiện “now” trong index để kỳ vọng thời gian tự cập nhật trạng thái. Không giữ transaction/row lock suốt 10 phút khách thanh toán.

Confirm lặp khi đã confirmed trả kết quả cũ. Release P0 chỉ đóng hold/intent chưa confirmed; gặp CONFIRMED trả kết quả guard. Điều này ngăn cancellation cũ làm mất reservation hợp lệ.

## 8. Saga và phân phối đáng tin cậy

### 8.1. Quyền quyết định

- Inventory quyết định phòng/TTL; Booking quyết định workflow tổng; Payment quyết định khoản thu/refund.
- Saga chỉ giữ IDs/snapshot cần thiết và kết quả participant. Không truy cập DB participant để tự “sửa cho đồng bộ”.
- Mỗi saga/step xử lý bằng DB row lock hoặc optimistic version CAS; không chỉ mutex trong process.
- Domain state, saga step và command outbox được commit cùng transaction Booking.
- Compensation có thể chưa hoàn tất, cần lưu tiến độ/retry/NEEDS_ATTENTION.

### 8.2. Luồng SePay thành công

```mermaid
sequenceDiagram
    actor C as Customer
    participant G as API Gateway
    participant B as Booking + Saga
    participant I as Inventory
    participant P as Payment
    participant S as SePay sandbox
    C->>G: Create booking từ quote
    G->>B: Forward + JWT + Idempotency-Key
    B->>I: HoldRoom qua RabbitMQ
    I-->>B: RoomHeld(expiresAt) qua RabbitMQ
    C->>G: Pay booking
    G->>B: Forward
    B->>P: PreparePayment qua RabbitMQ
    P-->>B: PaymentReady qua RabbitMQ
    C->>G: GET hướng dẫn QR
    G->>P: GET attempt của owner
    P-->>C: QR / code / amount / deadline
    C->>S: Mô phỏng chuyển khoản đúng
    S->>G: Webhook có API Key
    G->>P: Raw webhook + auth header
    P->>P: Commit receipt + allocation + result outbox
    P-->>S: HTTP 201, verdict hợp lệ
    P-->>B: PaymentSucceeded qua RabbitMQ
    B->>I: ConfirmReservation qua RabbitMQ
    I-->>B: ReservationConfirmed
    B->>B: CONFIRMED / COMPLETED
```

Mũi tên command/result là logic bất đồng bộ, không transaction phân tán. QR có thể được frontend hiển thị từ instruction metadata/URL an toàn do adapter tạo; không tải URL tùy ý do client cung cấp.

### 8.3. Refund cho booking thất bại và hàng rào chống confirm muộn

```mermaid
sequenceDiagram
    participant B as Booking recovery
    participant I as Inventory
    participant P as Payment
    participant S as SePay API sandbox
    P-->>B: Khoản thu hợp lệ, booking có thể đã đóng
    B->>I: REST query; nếu chưa đóng, ReleaseReservation qua broker
    I-->>B: EXPIRED / RELEASED / CLOSED có thẩm quyền
    B->>B: Lưu closed proof + REFUND_PENDING + outbox
    B->>P: RefundReceipt(receiptId, compensationKey, closedProof)
    P->>P: Resolve API UUID; lưu intent/key dưới guard
    P->>S: POST refund cùng key ổn định
    S-->>P: refund_id, pending hoặc terminal
    P->>S: GET refund status
    S-->>P: succeeded / failed / rejected
    P-->>B: RefundSucceeded hoặc RefundRequiresAttention
    B->>B: Kết thúc recovery hoặc MANUAL_REVIEW
```

Nếu query/close trả CONFIRMED, không đi nhánh refund chỉ vì confirm event đến chậm. Release phòng không phải chờ refund provider hoàn tất; thứ tự quan trọng là trước refund phải fence/biết chắc không còn confirm hợp lệ. Booking confirmed nhận receipt thừa chỉ mở ReceiptReviewOpened; Admin có thể hoàn receipt chưa allocate đã xác minh theo use case Payment, không cần/không được release reservation. ReceiptRequiresRefund chỉ dùng cho tiền muộn của luồng booking thất bại. Cơ chế này tách khỏi sequence ở trên.

### 8.4. Outbox/Inbox và retry

Producer commit outbox cùng domain. Relay claim batch bằng lease, publish persistent message với confirm/routing check, rồi mark sent. Consumer validate, inbox + state change + result outbox cùng transaction; ACK sau commit. Publisher confirms và consumer ACK phục vụ hai phía khác nhau. [RabbitMQ](https://www.rabbitmq.com/docs/confirms).

Retry 1s, 3s, 10s, tổng tối đa 4 lần xử lý gồm lần đầu; exhaustion đưa retry/DLQ/attention metadata theo loại lỗi. Không requeue nóng. Republish retry/DLQ phải được confirm trước ACK bản cũ. Broker confirm không có nghĩa participant đã làm xong.

Business reject là result, không DLQ. Schema/version không hỗ trợ là quarantine. Replay có thể có messageId mới nhưng giữ operationKey; operation payload phải khớp fingerprint. Job đối soát có budget riêng, không dừng quan sát tài chính chỉ vì một message đã DLQ.

### 8.5. Runtime View tình huống lỗi: Mất kết quả `ReservationConfirmed` và tự phục hồi (`AT-27`)

```mermaid
sequenceDiagram
    participant B as BookingRecoveryService (Watchdog)
    participant IP as InventoryPort / InventoryHttpAdapter
    participant I as Inventory Internal API
    participant DB as booking_db
    Note over B,I: Payment đã allocate, Booking đã gửi ConfirmReservation nhưng chưa nhận được event trả về trước hạn step_deadline
    B->>DB: Quét booking_sagas có state = WAIT_CONFIRM & step_deadline <= now
    B->>IP: getReservationStatus(reservationId, sagaId)
    IP->>I: GET /internal/v1/inventory/reservations/:id (Service JWT)
    alt Inventory đã commit CONFIRMED
        I-->>IP: { intentStatus: CONFIRMED, reservation: { state: CONFIRMED, confirmedAt }, version }
        B->>DB: BookingAggregate.confirm() + Saga COMPLETED + step INVENTORY_CONFIRM_RECONCILED
    else Inventory đã đóng intent (CLOSED)
        I-->>IP: { intentStatus: CLOSED }
        B->>DB: BookingCompensationService.compensate('CONFIRM_REJECTED') + phát lệnh Refund
    else Chưa ngã ngũ hoặc lỗi mạng tạm thời
        B->>DB: Replay ConfirmReservation.v1 qua Outbox + dời step_deadline thêm 3s
    end
```

## 9. Payment adapter và đối soát

Port theo nghiệp vụ chuyển khoản gồm: chuẩn bị transfer instruction, normalize/verify provider notification ở adapter boundary, list/get transactions, request/get refund. Không đặt tên `charge()` để hàm tạo QR bị hiểu thành đã debit tiền.

Webhook ID dạng integer và API UUID không được hoán đổi. Payment giữ canonical receipt với aliases; bank reference chỉ là dữ liệu đối chiếu. Nếu không xác định mapping một-một, giữ ID_MAPPING_REVIEW; không tạo allocation/refund thứ hai theo suy đoán.

Đối soát mỗi 60 giây trong demo, on-demand có rate limit và cooldown; cursor bền + overlap window 5 phút, đọc đủ trang, chống trùng theo source identity. Đây là cấu hình mặc định theo SRS; nếu quota môi trường thử yêu cầu thay đổi thì profile và báo cáo phải ghi giá trị thực. Poll refund pending/unknown bằng backoff 5s→15s→60s; sau 15 phút chưa rõ hiển thị attention, vẫn giữ job tra cứu và key cũ.

SePay sandbox VietinBank đã qua thử nhận tiền/tiền ra/refund terminal/same-key; chưa kiểm chứng callback outgoing tự sinh từ refund, refund đồng thời/vượt hạn mức/partial hoặc Live. Evidence (`tools/sepay-spike/RESULTS.md`, tài liệu local, không đi kèm Git). Các ca thiếu dùng fault/test adapter có nhãn rõ; không trình bày mô phỏng như bằng chứng provider thật.

## 10. Vận hành, bảo mật và deployment

| Thành phần | Cách triển khai local |
| --- | --- |
| Gateway | Public application port; HTTPS ở cấu hình demo public, chỉ route allowlist |
| Frontend | Một SPA; cùng site/API origin khi demo để đơn giản cookie/CORS |
| Backend nghiệp vụ | Chỉ Docker internal network; live/ready endpoints phục vụ health kiểm tra |
| PostgreSQL | Một server, 4 DB/role, volume bền; app role không quyền DB khác, migration role theo service |
| RabbitMQ | Durable exchanges/queues, permissions theo publish/consume role, volume bền; management chỉ dev profile |
| Identity keys | Private key chỉ Identity, public verification material cho backend; không commit secret |
| SePay credential | Chỉ Payment, sandbox base URL cố định theo profile; fail closed nếu thiếu |
| Test hooks | Profile/network test riêng, không public qua Gateway, không bật mặc định |

API Gateway không lưu/cấu hình API token SePay; webhook API Key header chỉ đi qua proxy, còn secret kiểm chứng nằm ở Payment. Services xác minh quyền và scope nội bộ. Refresh cookie SameSite/HttpOnly/Secure và Origin allowlist theo SRS; không tuyên bố logout thu hồi access token ngay.

Proxy chỉ forward credential/header theo loại route, không ghi Authorization vào log, không chuyển API Key SePay sang Identity/Catalog hoặc để client giả hop-by-hop/actor headers. Phải kiểm thử body/status/header passthrough ở Gateway trước khi coi webhook integration hoàn tất.

Readiness kiểm tra khả năng phục vụ thực tế (DB/consumer bắt buộc nếu route phụ thuộc); liveness chỉ cho biết process còn chạy. Broker tắt không nhất thiết chặn read-only APIs, nhưng Saga mutation không được báo hoàn tất. Một thành phần lỗi không khiến Gateway báo cả hệ thống khỏe giả.

Local một server/broker không HA. Trong test hai Inventory instances dùng cùng DB/queue, cấu hình routing upstream cụ thể và ghi evidence instance IDs; không giả định Compose DNS tự tạo health-aware load balancer. REST read/query client có retry GET hữu hạn; mutation Saga không bị proxy retry.

### 10.1. Deployment View theo `compose.yaml` thực tế

```mermaid
flowchart LR
    Browser["Trình duyệt Customer / Admin"] -->|HTTP :3001| Web["Next.js App (apps/web)"]
    Web -->|Rewrite /api/v1 -> :8080/:18080| Edge["Nginx Edge Container\n(edge :8080 public, :8081-:8084 internal)"]
    SePay["SePay Sandbox"] -->|HTTPS Webhook| Edge

    subgraph ComposeNet["Docker Internal Network (compose.yaml)"]
        Edge -->|:8080 -> :3000| GW["gateway\n(booking-api-gateway)"]
        GW -->|http://edge:8081..8084| Edge
        Edge -->|:8081| ID["identity (:3000)"]
        Edge -->|:8082| INV["inventory x N (:3000)"]
        Edge -->|:8083| BK["booking (:3000)"]
        Edge -->|:8084| PAY["payment (:3000)"]

        ID & INV & BK & PAY <-->|AMQP :5672| MQ[("rabbitmq:4.2\nvol: rabbitmq-data")]
        ID -->|identity_app role| PG[("postgres:17\nvol: postgres-data\n4 logical DBs")]
        INV -->|inventory_app role| PG
        BK -->|booking_app role| PG
        PAY -->|payment_app role| PG
        MIG["*-migrate one-shot jobs\n(identity/inventory/booking/payment)"] -.->|DDL trước khi app start| PG
    end
```

### 10.2. Quy ước nhất quán giữa ORM và SQL chuyên biệt (Persistence Strategy)

Để kiểm soát việc dự án sử dụng Prisma (`Identity`, `Payment`) và TypeORM (`Inventory`, `Booking`) cùng PostgreSQL SQL, toàn bộ truy cập dữ liệu tuân thủ 4 quy tắc:

1. **Cô lập hoàn toàn trong Outbound Persistence Adapter:** Không lớp `domain/` hay `application/` nào được phép import `TypeORM`, `Prisma` hay `SqlSession`. Mọi thao tác đọc/ghi đi qua Repository Port và nhận `TransactionContext` mờ từ `UnitOfWorkPort`.
2. **ORM cho CRUD và ánh xạ thực thể chuẩn:** Dùng Prisma Client / TypeORM Repository cho các thao tác tạo bản ghi, đọc chi tiết, phân trang thông thường và kiểm tra kiểu cột tại thời điểm biên dịch.
3. **SQL chuyên biệt chỉ dùng cho cơ chế đồng thời cấp PostgreSQL:** Chỉ viết câu lệnh SQL trực tiếp bên trong Adapter khi cần `pg_advisory_xact_lock`, khóa thứ tự `FOR SHARE` / `FOR UPDATE SKIP LOCKED`, `SAVEPOINT` bắt vi phạm exclusion constraint `23P01` (`daterange`) hoặc hàm tổng hợp chuỗi thời gian `generate_series` cho thống kê doanh thu.
4. **Chia sẻ chung một Transaction Context:** Mọi câu lệnh ORM (`ormManager(db)` / `paymentSession(db)`) và SQL chuyên biệt trong cùng một Use Case bắt buộc chạy trên cùng một kết nối giao dịch cục bộ cùng với bản ghi `outbox`/`inbox`.

## 11. Liên hệ kiến thức hai môn

| Kiến thức | Áp dụng cụ thể |
| --- | --- |
| Contract chuẩn | HTTP v1, message envelope/version/errors; không truyền ORM entity |
| Loose coupling / abstraction | API/message/ports và snapshot, không query DB chéo |
| Autonomy | Inventory bảo vệ lịch; Payment bảo vệ ledger; Saga không xâm phạm ownership |
| Reusability / composability | Năng lực quote/reserve/receive/refund có ranh giới, Booking phối hợp |
| Statelessness | HTTP instance không giữ state nghiệp vụ trong RAM; DB vẫn lưu reservation/Saga/ledger |
| Discoverability | Service DNS và catalog contract trong repo; không thêm registry vô cớ |
| DDD / Clean | Bounded context, aggregate invariants, feature modules và domain/adapters |
| Tactics correctness/recovery | DB constraint, serialize, Outbox/Inbox, idempotency, reconciliation |
| Arc42 / C4 / ADR | SRS goals/constraints, các view ở tài liệu này, rationale ở ADR, evidence ở acceptance |

Các chủ đề trong tài liệu học như SOAP, GraphQL, gRPC, ESB hoặc registry riêng là kiến thức tham khảo, không phải thành phần triển khai. Hệ thống hiện dùng REST, RabbitMQ và DNS service names. Lý do đánh đổi không dùng Service Registry động và Circuit Breaker/Bulkhead nội bộ được phân tích chi tiết trong [ADR-005](../adr/ADR-005-DISCOVERY-AND-RESILIENCE-TRADEOFFS.md).

## 12. Trạng thái và khả năng kiểm chứng

Backend có bootstrap, migration, Architecture Conformance Tests và Compose cho dev/test; Frontend có đầy đủ màn hình Customer/Admin cùng bộ kiểm thử Vitest + Playwright. [Hướng dẫn chạy](../DEVELOPMENT.md) mô tả setup. [Báo cáo nghiệm thu](../API_ACCEPTANCE_REPORT.md) tổng hợp bằng chứng kiểm thử toàn hệ thống.

## 13. Hồ sơ kiến trúc chuẩn arc42 (12 phần hoàn chỉnh)

| Phần arc42 | Nội dung và tài liệu chuẩn hóa trong kho mã |
| --- | --- |
| **1. Introduction and goals** | Mục tiêu nghiệp vụ đặt phòng một cơ sở, 2 vai trò (`CUSTOMER`, `ADMIN`) và các kịch bản chất lượng NFR-01–24 tại [SRS mục 1 & 10](../requirements/SRS.md). |
| **2. Constraints** | Độc lập build/deploy/DB giữa các microservice, không dùng workspace runtime chung, tiền nguyên đồng `VND` (`BigInt`), múi giờ cơ sở `Asia/Ho_Chi_Minh` ([SRS mục 2 & 11](../requirements/SRS.md), [isolation.test.cjs](../../tests/architecture/isolation.test.cjs)). |
| **3. Context and scope** | Sơ đồ C4 Level 1 (Mục 2 ở trên): ranh giới giữa Customer, Admin, Nền tảng đặt phòng và cổng thanh toán ngoài SePay/Ngân hàng. |
| **4. Solution strategy** | Microservices + Clean/Hexagonal bên trong từng service phức tạp + Saga Orchestration + Outbox/Inbox + PostgreSQL `daterange` constraint ([ADR-001](../adr/ADR-001-SERVICE-BOUNDARIES.md)–[ADR-005](../adr/ADR-005-DISCOVERY-AND-RESILIENCE-TRADEOFFS.md)). |
| **5. Building block view** | C4 Level 2 (Mục 3 ở trên) và **C4 Level 3 Component View** chi tiết cho `Booking`, `Inventory`, `Payment` tại [C4_COMPONENTS.md](C4_COMPONENTS.md). |
| **6. Runtime view** | Luồng thanh toán SePay thành công (Mục 8.2), luồng hoàn tiền khi giữ phòng đã đóng (Mục 8.3), và luồng tự phục hồi khi mất thông điệp `ReservationConfirmed` (Mục 8.5). |
| **7. Deployment view** | Cấu trúc container, cổng nội bộ Nginx (`8080`–`8084`), job migrate và volume bền theo `compose.yaml` (Mục 10 & 10.1). |
| **8. Cross-cutting concepts** | Xác thực JWT/JWKS + Service Token, HTTP Idempotency, Outbox/Inbox + Parity Test ([platform-parity.test.cjs](../../tests/architecture/platform-parity.test.cjs)), đồng bộ OpenAPI (`pnpm run contracts:sync`), và quy ước Persistence ORM vs SQL (Mục 10.2). |
| **9. Architecture decisions** | Bộ 5 quyết định kiến trúc từ [ADR-001 đến ADR-005](../adr/README.md). |
| **10. Quality requirements** | Ma trận nghiệm thu `AT-01`–`AT-66` tại [ACCEPTANCE.md](../requirements/ACCEPTANCE.md) và số đo benchmark p50/p95/p99 tại [API_ACCEPTANCE_REPORT.md](../API_ACCEPTANCE_REPORT.md). |
| **11. Risks and technical debt** | (1) Triển khai local dùng 1 PostgreSQL server & 1 RabbitMQ node (chưa HA đa máy chủ); (2) Topology định vị phụ thuộc cấu hình DNS/Nginx tĩnh ([ADR-005](../adr/ADR-005-DISCOVERY-AND-RESILIENCE-TRADEOFFS.md)); (3) Ba service giữ bản sao `platform/messaging.ts` để đảm bảo độc lập build, được kiểm soát chống lệch bằng test tự động `platform-parity.test.cjs`; (4) `apps/web` chạy độc lập (local/Vercel) qua biến `API_GATEWAY_URL`, chưa đóng gói vào `compose.yaml` của cụm backend. |
| **12. Glossary** | **QuoteSnapshot:** bản chụp giá và kỳ lưu trú bất biến có TTL 120s; **Hold:** giữ phòng tạm 600s bảo vệ bởi `daterange` `[)`; **ReservationIntent:** bản ghi giữ dấu idempotency/tombstone chặn Hold muộn sau khi đã Release; **Attempt:** phiên hướng dẫn chuyển khoản gắn mã `BKxxxxxxxx`; **Canonical Receipt & Alias:** khoản thu chuẩn hóa đối chiếu giữa Webhook ID và API UUID; **ReservationClosedProof:** bằng chứng có thẩm quyền từ Inventory xác nhận phòng không còn hiệu lực trước khi phát lệnh hoàn tiền. |

## Lịch công khai và frontend hiện tại

Inventory Availability đọc snapshot REPEATABLE READ từ rooms/reservations của chính Inventory, chiếu AVAILABLE/HELD/BOOKED cho khoảng [fromDate,toDate), tối đa 42 đêm, 20 phòng/trang. Loại hold hết hạn, không trả booking/reservation ID hay PII; Gateway chỉ route. Calendar này khác calendar Admin có reference chi tiết. FE chọn tuần/tháng bằng URL, polling 30 giây; ô trống không bảo đảm phòng được giữ trước khi Saga cấp hold.

Danh sách phòng dùng RTK Query infinite query pageSize=4, giữ các trang đã tải, nút Xem thêm khi còn dữ liệu. Cả Customer và Admin đều đã có đầy đủ màn hình nghiệp vụ trong `apps/web` (8 phân khu quản trị tại `/admin/*`) cùng bộ kiểm thử tự động Vitest và Playwright. Thương hiệu/ảnh FE không phải seed database: clone mới vẫn có hai phòng trong migration Inventory.
