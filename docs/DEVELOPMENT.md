# Chạy backend ở local

Cần Node.js 24, pnpm 11.25 và Docker Compose v2 trở lên. Chạy các lệnh dưới đây từ thư mục gốc.

```sh
pnpm install --frozen-lockfile
pnpm infra:env dev
docker compose --env-file .env.booking build gateway
docker compose --env-file .env.booking up -d --wait
```

Gateway nghe tại `http://localhost:8080`. Các service nghiệp vụ, PostgreSQL và RabbitMQ dùng mạng nội bộ của Compose. `GET /health/live` kiểm tra tiến trình Gateway. `GET /health/ready` kiểm tra các upstream và kết nối mà chúng cần để sẵn sàng.

Lệnh tạo môi trường sinh khóa JWT, mật khẩu và cấu hình broker riêng trong các file đã được Git ignore. File môi trường chỉ dành cho máy cục bộ. Nếu cần cấp credential cho người khác, dùng kênh riêng. Không gửi nội dung file môi trường hoặc kết quả `docker compose config` đã nội suy vào báo cáo. Compose tự chạy migration trước khi mở các service.

## Dev với PostgreSQL và RabbitMQ trên server

Dùng [Compose backend](../compose.remote.yaml) cùng [mẫu biến môi trường remote](../.env.remote.example) để chỉ chạy ứng dụng trên máy dev. Chạy `pnpm infra:env remote` để tạo `.env.booking-remote` với khóa JWT và mật khẩu dev riêng. Điền các URL kết nối được cấp cho ứng dụng vào file này.

```sh
docker compose --env-file .env.booking-remote -f compose.remote.yaml build gateway
docker compose --env-file .env.booking-remote -f compose.remote.yaml up -d --wait
```

Server cần bốn database `identity_db`, `inventory_db`, `booking_db`, `payment_db`, với role app và migration tương ứng. Inventory cần extension `btree_gist`. Dịch vụ `migrate` áp dụng schema và seed lên database đích khi khởi động. RabbitMQ cần vhost `booking`, topology v1 và quyền riêng cho ba worker. Xem [PostgreSQL](../infra/postgres/README.md) và [RabbitMQ](../infra/rabbitmq/README.md) để đối chiếu với cấu hình server.

Giới hạn inbound vào IP được phép hoặc dùng SSH tunnel. Với kết nối qua TLS, dùng URL PostgreSQL có `sslmode=verify-full` và URL broker `amqps://` phù hợp chứng thư của server. Chỉ đặt credential trong file local. Hồ sơ test và benchmark vẫn dùng các database, broker và volume local riêng.

Nếu server dùng CA riêng, điền `REMOTE_CA_FILE` trong `.env.booking-remote` bằng đường dẫn đến CA bundle PEM đã được xác nhận. Dùng hostname hoặc IP có trên chứng thư. Thêm file Compose TLS khi chạy. [Cách Node.js nạp CA bổ sung](https://nodejs.org/api/cli.html#node_extra_ca_certsfile)

```sh
docker compose --env-file .env.booking-remote -f compose.remote.yaml -f compose.remote-tls.yaml up -d --build --wait
```

### Chạy backend bằng Node.js

```sh
pnpm dev:remote
```

Lệnh build ứng dụng, chạy migration trên bốn database từ `.env.booking-remote`, rồi khởi động Gateway và bốn service trên loopback. Gateway mặc định ở `http://127.0.0.1:8080`. Cấu hình `REMOTE_CA_FILE` cũng áp dụng cho cách chạy này. Dùng Ctrl+C trong terminal đã khởi động để dừng cả nhóm tiến trình.

Tiền tố `.env.booking` dùng tên dự án. Mỗi môi trường có một file cấu hình chung cho backend. Compose và bộ khởi chạy Node.js cấp biến theo từng tiến trình. Ví dụ `INVENTORY_DATABASE_URL` cấp cho Inventory, `SEPAY_SANDBOX_API_TOKEN` cấp cho Payment và các URL `*_MIGRATION_URL` cấp cho tiến trình migration.

## Kiểm thử

```sh
pnpm typecheck
pnpm infra:env test
docker compose --env-file .env.booking-test build gateway
docker compose --env-file .env.booking-test up -d --wait
pnpm test:integration
docker compose --env-file .env.booking-test down
```

Profile test dùng cổng 18080, DB, broker và volume riêng. Chỉ chạy tạo môi trường một lần cho mỗi profile. Lệnh `down` giữ dữ liệu trong named volumes. Đổi file credential của một môi trường đang dùng cần cập nhật DB/role/broker tương ứng. Các luồng SePay sandbox sẽ dùng cấu hình riêng của Payment.

Khi phát triển trực tiếp bằng Node, chạy `pnpm build` rồi dùng `pnpm --filter @booking/<tên-app> start` với biến môi trường phù hợp. URL DB, broker và upstream khi đó phải trỏ đến các endpoint mà máy này truy cập được. Tên host bên trong Compose chỉ có hiệu lực trong mạng Compose.


## Kiểm thử tranh phòng

```sh
docker compose --env-file .env.booking-test up -d --wait --scale inventory=2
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

Profile dev mặc định dùng `PAYMENT_ADAPTER=disabled`. Để thử SePay, đặt `PAYMENT_ADAPTER=sandbox` trong file môi trường dev và điền `SEPAY_WEBHOOK_KEY`, `SEPAY_SANDBOX_API_TOKEN`, `SEPAY_BANK_CODE`, `SEPAY_BANK_NAME` và `SEPAY_ACCOUNT_NUMBER`. Có thể thêm `SEPAY_BANK_ACCOUNT_ID` nếu đã biết UUID API v2 để giới hạn query tại provider. Backend dùng host sandbox và lưu credential ở Payment. Có thể nạp cấu hình bằng nhiều cờ `--env-file`, với tệp đè sandbox đặt cuối. SePay sinh trường mã `code` từ nội dung chuyển khoản khi bật quy tắc có tiền tố `BK` và cho phép 8 chữ số.

- Cấu hình webhook sandbox dùng **API Key** và **Dùng để xác thực thanh toán**, trỏ tới `POST /webhooks/sepay`. Có thể dùng [SePay CLI listen](https://developer.sepay.vn/vi/agents/cli/webhook-listen) với Gateway ở `localhost:8080`.
- `node --env-file=.env.booking tests/integration/sepay-sandbox.cjs prepare` tạo booking giữ chỗ và in mã chuyển khoản cùng số tiền thử. Sau mô phỏng giao dịch trong Test Mode, chạy script với `report` hoặc `watch CONFIRMED` để đọc kết quả.
- Dùng `check` để yêu cầu đối soát và `watch REFUNDED` để quan sát hoàn tiền ở một booking thử đã nhận tiền muộn. Driver chỉ gọi API local. Nhà cung cấp xác nhận hoàn qua [API chi tiết hoàn tiền](https://developer.sepay.vn/vi/sepay-api/v2/hoan-tien/chi-tiet).
- Các ca decline xác định và timeout sau lúc gửi yêu cầu hoàn chạy trong `pnpm test:integration`. Test driver gọi private fixture của Payment từ bên trong Compose. Chi tiết kết quả và giới hạn nằm trong [báo cáo nghiệm thu](API_ACCEPTANCE_REPORT.md).

## Đo hiệu năng và quan sát

```sh
pnpm infra:env benchmark
docker compose --env-file .env.booking-benchmark build gateway
docker compose --env-file .env.booking-benchmark up -d --wait
node --env-file=.env.booking-benchmark tests/load/availability.cjs
docker compose --env-file .env.booking-benchmark down
```

Benchmark availability dùng volume và Gateway riêng ở cổng 18081, giữ rate limit mặc định 1.800 request đọc/phút/IP. Để chạy phép đo xác nhận và mutation trên stack test, đặt `RUN_PAYMENT_BENCHMARK=1` rồi chạy `pnpm test:integration`. Số đo thô lưu trong `test-results/`.

Log JSON HTTP có `correlationId`, status và `durationMs`. Booking ghi riêng thời gian đọc quote từ Inventory. Inventory, Booking và Payment ghi các số đếm outbox và nghiệp vụ theo chu kỳ 30 giây. Dùng timeline Saga để theo message ID và dùng `rabbitmqctl list_queues -p booking name messages` bên trong broker để kiểm tra độ sâu retry/DLQ.
