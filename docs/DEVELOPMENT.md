# Chạy backend khi phát triển

Backend chạy trên máy dev và kết nối PostgreSQL, RabbitMQ trên server. Cần Node.js 24 và pnpm 11.25. Chạy các lệnh từ thư mục gốc.

```sh
pnpm install --frozen-lockfile
pnpm infra:env dev
```

Chạy lệnh tạo cấu hình một lần. Nếu đã có cấu hình remote theo bố cục cũ, lệnh chuyển các giá trị hiện có sang các file mới.

| File | Cấu hình |
| --- | --- |
| `apps/api-gateway/.env.dev` | Cổng Gateway, CORS, JWT issuer và đường dẫn CA |
| `apps/identity/.env.dev` | DB Identity, khóa ký JWT và khóa xác thực service Booking |
| `apps/inventory/.env.dev` | DB Inventory và RabbitMQ |
| `apps/booking/.env.dev` | DB Booking và RabbitMQ |
| `apps/payment/.env.dev` | DB Payment, RabbitMQ và SePay |
| `infra/postgres/.env.dev` | Bốn URL dùng riêng cho tiến trình migration |

Điền URL PostgreSQL và RabbitMQ đã được cấp vào file tương ứng. Các file `.env.dev` được Git bỏ qua. Chia sẻ credential qua kênh riêng.

Server cần bốn database `identity_db`, `inventory_db`, `booking_db`, `payment_db`, với role app và migration tương ứng. Inventory cần extension `btree_gist`. Dịch vụ `migrate` áp dụng schema và seed lên database đích khi khởi động. RabbitMQ cần vhost `booking`, topology v1 và quyền riêng cho ba worker. Xem [PostgreSQL](../infra/postgres/README.md) và [RabbitMQ](../infra/rabbitmq/README.md) để đối chiếu với cấu hình server.

Giới hạn inbound vào IP được phép hoặc dùng SSH tunnel. Với kết nối qua TLS, dùng URL PostgreSQL có `sslmode=verify-full` và URL broker `amqps://` phù hợp chứng thư của server. Chỉ đặt credential trong file local. Hồ sơ test và benchmark vẫn dùng các database, broker và volume local riêng.

Nếu server dùng CA riêng, điền `REMOTE_CA_FILE` trong `apps/api-gateway/.env.dev` bằng đường dẫn đến CA bundle PEM đã được xác nhận. Dùng hostname hoặc IP có trên chứng thư. [Cách Node.js nạp CA bổ sung](https://nodejs.org/api/cli.html#node_extra_ca_certsfile)

```sh
pnpm dev:remote
```

Lệnh build ứng dụng, nạp các file `.env.dev`, chạy migration rồi khởi động Gateway và bốn service trên loopback. Gateway mặc định ở `http://127.0.0.1:8080`. `GET /health/live` kiểm tra tiến trình. `GET /health/ready` kiểm tra kết nối cần thiết. Dùng Ctrl+C trong terminal đã khởi động để dừng các tiến trình.

### Tạo tài khoản

Customer tự đăng ký qua `POST /api/v1/auth/register`. Để cấp tài khoản Admin, chạy lệnh sau từ thư mục gốc sau khi database Identity đã được migrate.

```sh
pnpm identity:create-admin manager@example.test "Quản trị viên"
```

Lệnh sinh mật khẩu ngẫu nhiên và hiển thị một lần trong terminal. Tài khoản được lưu trong PostgreSQL với mật khẩu đã băm. Nếu email đã tồn tại, lệnh trả lỗi. Cả hai vai trò đăng nhập qua `POST /api/v1/auth/login`.

### Chạy backend bằng Docker Compose

```sh
docker compose --env-file apps/api-gateway/.env.dev --env-file apps/identity/.env.dev -f compose.remote.yaml up -d --build --wait
```

Nếu dùng CA riêng, thêm `-f compose.remote-tls.yaml` sau `-f compose.remote.yaml`. Compose tự chạy migration trước khi mở các service.

## Cấu trúc NestJS

Mỗi backend có module gốc tại `apps/<service>/src/*.module.ts` và main tại `src/bootstrap/main.ts`. Controller dùng decorator NestJS, guard xác thực/phân quyền và pipe Zod theo contracts hiện có. Application service điều phối use case; các query SQL và adapters nằm trong data. HTTP module dùng interceptor/filter để giữ response envelope, correlation ID và lỗi thống nhất.

Workers khởi động bằng `OnApplicationBootstrap`, dừng trong `BeforeApplicationShutdown`; database pool đóng ở `OnApplicationShutdown`. Gateway dùng controller catch-all với route allowlist và dịch vụ proxy riêng.

## ORM và quyền sở hữu database

| Service | ORM | Model |
| --- | --- | --- |
| Identity | Prisma | `apps/identity/prisma/schema.prisma` |
| Payment | Prisma | `apps/payment/prisma/schema.prisma` |
| Inventory | TypeORM | `apps/inventory/src/data/entities.ts` |
| Booking | TypeORM | `apps/booking/src/data/entities.ts` |

Mỗi service có client hoặc DataSource và pool riêng, kết nối bằng biến `<SERVICE>_DATABASE_URL`. Entity, Prisma schema và generated client thuộc service đó. Gateway không kết nối database.

`pnpm db:generate` sinh hai Prisma client local trong `apps/<service>/src/generated/prisma`; thư mục này được Git bỏ qua. `pnpm build` và `pnpm typecheck` tự chạy bước generate. Build Docker cũng sinh client trên Linux.

SQL migration trong `apps/<service>/database/migrations` tiếp tục là nguồn quản lý schema, constraint, index, seed và quyền PostgreSQL; chạy qua `pnpm migrate` sau build với migration URL tương ứng. Không chạy `prisma db push`, `prisma migrate` hoặc bật TypeORM `synchronize` trên các database này. Việc đổi ORM dùng lại schema/dữ liệu hiện có và không thêm migration.

CRUD dùng Prisma client hoặc TypeORM repository. Range/exclusion constraint, advisory lock, worker lease và các transition phức tạp vẫn dùng SQL có tham số. `Database.transaction` chạy các câu lệnh này trên transaction của ORM; repository hoặc Prisma transaction client trong callback dùng cùng connection. State nghiệp vụ, idempotency, inbox và outbox commit cùng transaction. Số tiền VND tiếp tục trả về API dưới dạng chuỗi.

## Kiểm thử

```sh
pnpm typecheck
pnpm infra:env test
docker compose --env-file config/test/.env build gateway
docker compose --env-file config/test/.env up -d --wait
pnpm test:integration
docker compose --env-file config/test/.env down
```

Tạo profile test hoặc benchmark khi cần chạy bộ kiểm thử tương ứng. Cấu hình được tạo trong `config/test/` hoặc `config/benchmark/` và được Git bỏ qua. Profile test dùng cổng 18080, DB, broker và volume riêng. Lệnh `down` giữ dữ liệu trong named volumes. Đổi credential của một môi trường đang dùng cần cập nhật DB, role và broker tương ứng.

Kiểm thử tích hợp và tranh phòng tự tạo tài khoản ngẫu nhiên trong database test. Customer được đăng ký qua API, còn Admin được tạo bằng lệnh nội bộ trong container Identity.

Khi phát triển trực tiếp bằng Node, chạy `pnpm build` rồi dùng `pnpm --filter @booking/<tên-app> start` với biến môi trường phù hợp. URL DB, broker và upstream khi đó phải trỏ đến các endpoint mà máy này truy cập được. Tên host bên trong Compose chỉ có hiệu lực trong mạng Compose.


## Kiểm thử tranh phòng

```sh
docker compose --env-file config/test/.env up -d --wait --scale inventory=2
pnpm test:concurrency
```

Bộ test tạo 100 tài khoản Customer, gọi Gateway để tranh một phòng ở 20 khoảng ngày độc lập và truy vấn Inventory DB ở cuối. Profile test nâng giới hạn theo IP để các request từ cùng máy chạy được. Kết quả lần chạy đầu là 20/20 vòng có đúng 1 hold và 99 phản hồi nghiệp vụ `ROOM_UNAVAILABLE`. PostgreSQL lưu đúng một reservation `HELD` mỗi khoảng. Vòng lâu nhất mất 4.055 ms từ lúc gửi các yêu cầu booking đến lúc đọc đủ kết quả.


## Gọi API từ Gateway

File [OpenAPI 3.1](../packages/contracts/openapi/openapi.json) mô tả route, schema và yêu cầu quyền. Các route nghiệp vụ public dùng `/api/v1`. Route `/internal/v1` đi trực tiếp trong mạng backend với service token phù hợp.

| Luồng | Các bước gọi chính |
| --- | --- |
| Khách đặt phòng | `POST /auth/login` → `GET /rooms` → `POST /quotes` → `POST /bookings` với `{ "quoteId": "…" }` |
| Thanh toán | Poll booking đến `AWAITING_PAYMENT` → `POST /bookings/{id}/pay` → đọc `GET /payments/{id}` khi Payment chuẩn bị xong → poll booking đến `CONFIRMED` |
| Hủy trước thanh toán | `POST /bookings/{id}/cancel` khi còn `PENDING_HOLD` hoặc `AWAITING_PAYMENT` → poll đến `CANCELLED` |
| Đối soát khách | `POST /payments/{id}/check` → poll trạng thái booking/payment. Trong 30 giây, một yêu cầu mới cho cùng attempt có thể trả lại job đang có |
| Vận hành Admin | `GET /admin/sagas/{id}` xem timeline. `GET /admin/payments/reviews` và `GET /admin/payments/refunds` xem các khoản cần xử lý |
| Khôi phục và hoàn | Admin gửi `reason` và key riêng cho mỗi yêu cầu. Recover Saga cần cả `expectedVersion`. Refund qua Admin chỉ tiếp nhận receipt đủ điều kiện ở màn review |

Với mutation trả `202`, dùng `statusUrl` và đọc lại khoảng 2 giây một lần. Payment có thể trả 404 trong lúc `PreparePayment` chưa xử lý. Khi mất response hoặc gặp 502/504, dùng lại cùng `Idempotency-Key` và payload. Mỗi ý định mới dùng UUID khác. Khi sửa phòng hoặc giá, đọc version hiện tại rồi gửi `If-Match: "version"`. Refresh và logout dùng refresh cookie cùng `Origin` trong allowlist.

## SePay Test Mode

Profile dev mặc định dùng `PAYMENT_ADAPTER=disabled`. Để thử SePay, đặt `PAYMENT_ADAPTER=sandbox` trong `apps/payment/.env.dev`. Điền `SEPAY_WEBHOOK_KEY`, `SEPAY_SANDBOX_API_TOKEN`, `SEPAY_BANK_CODE`, `SEPAY_BANK_NAME` và `SEPAY_ACCOUNT_NUMBER`. Có thể thêm `SEPAY_BANK_ACCOUNT_ID` nếu đã biết UUID API v2 để giới hạn query tại provider. SePay sinh trường mã `code` từ nội dung chuyển khoản khi bật quy tắc có tiền tố `BK` và cho phép 8 chữ số.

- Cấu hình webhook sandbox dùng **API Key** và **Dùng để xác thực thanh toán**, trỏ tới `POST /webhooks/sepay`. Có thể dùng [SePay CLI listen](https://developer.sepay.vn/vi/agents/cli/webhook-listen) với Gateway ở `localhost:8080`.
- Driver `node tests/integration/sepay-sandbox.cjs prepare` tạo booking giữ chỗ và in mã chuyển khoản cùng số tiền thử. Truyền JSON qua stdin với `adminToken` và `customerToken` lấy từ hai lần đăng nhập. Sau mô phỏng giao dịch trong Test Mode, chạy lại với `report` hoặc `watch CONFIRMED` và `customerToken` của tài khoản đã đặt phòng. Trạng thái thử được lưu trong `test-results/`.
- Dùng `check` để yêu cầu đối soát và `watch REFUNDED` để quan sát hoàn tiền ở một booking thử đã nhận tiền muộn. Driver chỉ gọi API local. Nhà cung cấp xác nhận hoàn qua [API chi tiết hoàn tiền](https://developer.sepay.vn/vi/sepay-api/v2/hoan-tien/chi-tiet).
- Các ca decline xác định và timeout sau lúc gửi yêu cầu hoàn chạy trong `pnpm test:integration`. Test driver gọi private fixture của Payment từ bên trong Compose. Chi tiết kết quả và giới hạn nằm trong [báo cáo nghiệm thu](API_ACCEPTANCE_REPORT.md).

## Đo hiệu năng và quan sát

```sh
pnpm infra:env benchmark
docker compose --env-file config/benchmark/.env build gateway
docker compose --env-file config/benchmark/.env up -d --wait
node --env-file=config/benchmark/.env --env-file=config/benchmark/.env.api-gateway tests/load/availability.cjs
docker compose --env-file config/benchmark/.env down
```

Benchmark availability dùng volume và Gateway riêng ở cổng 18081, giữ rate limit mặc định 1.800 request đọc/phút/IP. Để chạy phép đo xác nhận và mutation trên stack test, đặt `RUN_PAYMENT_BENCHMARK=1` rồi chạy `pnpm test:integration`. Số đo thô lưu trong `test-results/`.

Log JSON HTTP có `correlationId`, status và `durationMs`. Booking ghi riêng thời gian đọc quote từ Inventory. Inventory, Booking và Payment ghi các số đếm outbox và nghiệp vụ theo chu kỳ 30 giây. Dùng timeline Saga để theo message ID và dùng `rabbitmqctl list_queues -p booking name messages` bên trong broker để kiểm tra độ sâu retry/DLQ.
