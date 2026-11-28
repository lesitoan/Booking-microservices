# Phát triển và chạy hệ thống

Người cài lần đầu làm theo [SETUP](SETUP.md): Docker local + web, CORS, Customer/Admin và dữ liệu seed. Tài liệu này dành cho phát triển/vận hành sau khi có cấu hình. Không cần root node_modules để build/chạy backend bằng Docker.

Mỗi thư mục trong `apps/identity`, `apps/inventory`, `apps/booking`, `apps/payment`, `apps/api-gateway` là một dự án Node/NestJS độc lập. Có thể chép riêng một thư mục, chạy `npm ci`, build và tạo Docker image mà không cần root repository. Node.js 24 trở lên.

## Chạy hệ thống local

Từ root, cần Node.js 24+ và Docker Compose v2:

```sh
node infra/docker/prepare-env.mjs test
# Thêm CORS web vào env Identity/Gateway theo SETUP trước khi up.
docker compose --env-file config/test/.env up -d --build --wait
```

API ở `http://localhost:18080/api/v1`, readiness ở `http://localhost:18080/health/ready`. Profile test dùng PostgreSQL/RabbitMQ local và payment adapter giả lập. Named volumes giữ dữ liệu qua `docker compose down`; không dùng `down -v` nếu muốn giữ dữ liệu.

## Chạy web với SePay Sandbox

Chỉ khi đã cấu hình hạ tầng dev, Payment sandbox, CLI và cloudflared theo [hướng dẫn](../apps/web/docs/SANDBOX_PAYMENT.md), dùng: `node infra/docker/start-sandbox.mjs --https`, sau đó `npm run dev` trong `apps/web`. Giữ terminal đầu mở để callback HTTPS hoạt động. Web ở 3001, Gateway ở 18080. Script dừng bộ test nội bộ nhưng giữ nguyên dữ liệu/volume. Bộ `config/test` ở hướng dẫn trên phục vụ test tự động, không có QR SePay.

Xem [hướng dẫn mô phỏng chuyển khoản và vận hành webhook](../apps/web/docs/SANDBOX_PAYMENT.md). Token và khóa chỉ nằm ở Payment; không dán vào chat hay đưa lên FE.

## Chạy web local với backend EC2

Đặt API_GATEWAY_URL=https://api-booking.mediconnect.io.vn trong apps/web/.env.local và để NEXT_PUBLIC_API_ORIGIN trống. Chạy npm run dev trong apps/web. Next.js proxy /api/v1 nên trình duyệt gọi cùng origin với web. Cấu hình CORS của Identity và Gateway vẫn phải nhận origin web cho refresh/logout. Xem [quy trình phát hành và tag đang dùng](DEPLOY_BACKEND_TASKS.md).

## Build và phát hành riêng

```sh
cd apps/inventory
npm ci
npm run build
npm test
docker build -t booking-inventory:my-version .
cd ../..
```

Mỗi backend có Dockerfile, package-lock.json, .dockerignore, .env.example và tsconfig riêng; bốn service nghiệp vụ có migration, Gateway không có DB/migration. Compose chỉ ghép các image. Biến `IDENTITY_IMAGE_TAG`, `INVENTORY_IMAGE_TAG`, `BOOKING_IMAGE_TAG`, `PAYMENT_IMAGE_TAG`, `GATEWAY_IMAGE_TAG` chọn phiên bản độc lập. Khi có image mới, cập nhật đúng service; không cần rebuild các service còn lại.

```sh
docker compose --env-file config/test/.env build inventory
docker compose --env-file config/test/.env run --rm --no-deps inventory-migrate
docker compose --env-file config/test/.env up -d --no-deps inventory
```

Ví dụ trên build Inventory rồi chạy job migration bằng cùng image trước khi cập nhật runtime. Nếu dùng image tag khác local, đặt INVENTORY_IMAGE_TAG đúng bản phát hành. Migration lỗi thì dừng cập nhật runtime và kiểm tra log. Mỗi job dùng cùng file env và cùng tài khoản database với runtime của service tương ứng. Các service đợi riêng migration của mình; Gateway và Nginx không buộc các backend khởi động lại theo.

## Module và database

| Service | ORM | Modules chính |
| --- | --- | --- |
| Identity | Prisma | Auth, Service Auth, Database |
| Inventory | TypeORM | Catalog, Quotes, Reservations, Availability, Internal API |
| Booking | TypeORM | Bookings, Workflow, Sagas, Participants |
| Payment | Prisma | Attempts, Webhooks, Operations, Providers |
| API Gateway | Không DB | Routing |

Schema/client Prisma và entity/DataSource thuộc từng service. SQL migration hiện có quản lý schema, constraint và quyền; không bật TypeORM synchronize hoặc dùng prisma db push. CRUD dùng ORM; lock/range/lease phức tạp dùng SQL có tham số trên cùng transaction ORM. Mỗi replica có pool giới hạn 10 connection; cần tính tổng pool khi tăng replica.

## Scale và thay thế replica

```sh
docker compose --env-file config/test/.env up -d --wait --scale identity=2 --scale inventory=2 --scale booking=2 --scale payment=2 --scale gateway=2
```

Nginx dùng Docker DNS để cập nhật địa chỉ replica và round-robin HTTP; chỉ cổng của Nginx được bind ra máy. RabbitMQ chia command/result cho consumer; state, inbox/outbox, lease và khóa đặt phòng nằm ở database, không dùng mutex RAM để đảm bảo nghiệp vụ. Proxy không tự retry mutation. Khi tắt đột ngột một replica, có thể có request lỗi trong lúc Docker DNS/Nginx cập nhật; kiểm thử yêu cầu routing hồi phục trong 20 giây và sau đó 12 request liên tiếp thành công. Rate budget trong Gateway hiện áp dụng theo replica; khi public nhiều Gateway cần cấu hình quota tổng tại ingress/API management theo tải thực tế.

## IP khách và rate limit

Gateway tính quota theo 60 giây cho từng nhóm. Quota chuẩn là auth 10, session 120, booking 30, write 500, read 1800, webhook 600. Profile test dùng quota test hiện có; đặt GATEWAY_STANDARD_RATE=true để đo quota chuẩn. Bộ đếm nằm trong RAM từng Gateway replica.

API yêu cầu đăng nhập xác minh JWT rồi dùng userId làm khóa, gồm đọc booking, báo giá, Payment, hồ sơ và admin. API công khai, đăng nhập/đăng ký, refresh/logout và webhook dùng IP đã xác thực. Đổi mật khẩu dùng userId với nhóm auth. Các API trong cùng một nhóm cộng chung quota của user/IP đó. Booking và Payment polling nhanh nhất 2 giây, khoảng 60 request/phút cho hai truy vấn, có dư địa trên ba lần trong read 1800. Refresh tự động có quota session 120; thao tác kiểm tra thanh toán cách nhau ít nhất 30 giây, thuộc write 500.

Next.js giữ rewrites hiện có và ký IP trong src/proxy.ts trước khi chuyển /api/v1. Đặt WEB_IP_FORWARDING_SECRET giống nhau trong env Gateway và env server của web, tối thiểu 32 ký tự ngẫu nhiên. Vercel yêu cầu secret này. Proxy dùng X-Forwarded-For do Vercel ghi đè ở ingress; khi chạy web dev local, địa chỉ là 127.0.0.1. Header chữ ký do người gọi gửi sẽ được ghi đè. Chữ ký HMAC ràng buộc IP, timestamp, method, đường dẫn/query và protocol, có hiệu lực 60 giây. Secret chỉ nằm phía server. Khi cập nhật, cấu hình Gateway trước rồi mới cập nhật web.

Với request gọi trực tiếp API, Nginx EC2 cần include infra/nginx/cloudflare-real-ip.conf trong virtual host Booking và cập nhật dải IP từ nguồn Cloudflare trước khi deploy. Trong location chuyển tới edge, ghi đè X-Forwarded-For bằng $remote_addr sau real-ip và X-Forwarded-Proto bằng $scheme. Header CF-Connecting-IP chỉ được tin khi socket đến từ dải Cloudflare. Giữ HTTPS/certificate và các header proxy khác của virtual host đang chạy.

Trong file env topology của Compose, đặt EDGE_TRUSTED_PROXY là IP/CIDR của host ingress nhìn từ container edge, ưu tiên một địa chỉ /32 hoặc /128. Xác định bằng network thực tế và access log edge. Giá trị mặc định 127.0.0.1 phù hợp khi edge nhận trực tiếp traffic local và tự bỏ qua X-Forwarded-For từ bên ngoài. Edge dùng Nginx envsubst với biến này khi khởi động; thay giá trị cần recreate edge. Chỉ cổng edge được publish trên loopback.

Gateway Docker tin các proxy trong private network qua GATEWAY_TRUSTED_PROXIES=uniquelocal; có thể thu hẹp bằng GATEWAY_PROXY_CIDRS trong env topology. Khi chạy Gateway bằng terminal, khai báo GATEWAY_TRUSTED_PROXIES với các proxy cụ thể trong env service, hoặc để trống để lấy IP socket. Cổng Gateway chỉ truy cập từ proxy được tin cậy. Gateway không đọc trực tiếp header Cloudflare từ người gọi.

Gateway ghi clientIp và rateLimitGroup vào log HTTP cùng correlationId. Khi vượt quota, trả 429 RATE_LIMITED và Retry-After. Kiểm thử chữ ký Next.js, quota, tách IP/user, IPv6 và chống giả mạo qua `npm run test:rate-limit` sau khi build Gateway và cài dependencies của web/Gateway.

Nguồn kỹ thuật [Vercel request headers](https://vercel.com/docs/headers/request-headers), [Express proxy trust](https://expressjs.com/en/guide/behind-proxies/), [Cloudflare IPv4](https://www.cloudflare.com/ips-v4), [Cloudflare IPv6](https://www.cloudflare.com/ips-v6).

## Cấu hình phát triển với hạ tầng remote

Mỗi service sở hữu đầy đủ `apps/<service>/.env.dev`, có cùng danh sách biến với `.env.example`. API và migration dùng chung một `*_DATABASE_URL` trong `.env.dev`; không có file `.env.migration` hay URL migration riêng. Mỗi service vẫn sở hữu một database/tài khoản riêng với đủ quyền DDL và đọc/ghi dữ liệu. Gateway không giữ cấu hình chung của backend khác.

`node infra/docker/prepare-env.mjs dev` tạo hoặc nâng cấp các file cũ, giữ nguyên credential và các tùy chỉnh đã nằm trong đúng service. Sau khi nâng cấp, đổi port/URL/JWT/CORS của một service không thay cấu hình service khác. Có thể chép riêng service và chạy:

```sh
cd apps/inventory
npm ci
npm run build
npm run migrate:dev
npm run dev
```

Cài mới bằng generator dev chỉ sinh key/secret và mẫu env, **để trống DB/broker**; người dùng phải tạo bốn DB/role và quyền RabbitMQ rồi điền URL riêng. Nó không tự dựng hạ tầng remote. Thêm CORS origin 3001 trong Identity/Gateway nếu dùng web. Không sao chép nguyên env của người khác.

Cấu hình mẫu dùng Identity 8081, Inventory 8082, Booking 8083, Payment 8084 và Gateway 8080 trên máy. `npm run dev` chỉ đọc `.env.dev` trong thư mục đó. `npm run migrate:dev` cũng đọc `.env.dev` và dùng đúng tài khoản của API. Một service có thể chạy khi thiếu file env của tất cả service khác, miễn các dependency bên ngoài theo URL của nó đang hoạt động. Biến được export trong shell có độ ưu tiên cao hơn file, theo quy tắc Node `--env-file`.

Identity dùng BOOKING_URL cho thao tác khóa/mở khóa khách. Dùng http://localhost:8083 khi Booking chạy trên host theo cổng mặc định; Compose dùng http://edge:8083. Booking, Inventory và Payment dùng IDENTITY_URL để kiểm tra phiên người dùng. Hai migration cho tính năng này là Identity 003_account_sessions.sql và Booking 009_account_booking_gates.sql. Báo cáo doanh thu dùng bảng của Booking hiện có.

Khi chạy host service riêng, `npm run dev` chạy mã đã build, không watch/rebuild tự động. Sau khi sửa source cần build và restart. `npm run dev:remote` ở root chạy migration rồi các backend, cần tất cả app đã được npm ci/build; không chạy đồng thời với backend Compose cùng cổng.

`config/dev/.env` chỉ chứa cấu hình ghép hệ thống (project name, published port, profile, đường dẫn file/image). Compose cho hạ tầng remote:

```sh
docker compose --env-file config/dev/.env up -d --build --wait
```

Compose chỉ ghi đè bind/port và địa chỉ HTTP trong mạng container. JWT issuer, CORS, profile ứng dụng, service secret, database và broker được đọc từ env riêng của từng service. Với TLS, cấu hình `NODE_EXTRA_CA_CERTS` trong env của từng service để chạy riêng; `REMOTE_CA_FILE` trong file topology dùng để mount CA vào container. Không tắt kiểm tra TLS.

Profile test/benchmark cũng dùng một file `config/<profile>/.env.<service>` cho cả API và migration. Khi nâng cấp env cũ, generator chọn URL của tài khoản sở hữu schema (migration cũ) nếu có, kiểm tra cùng host/port/database, ghi thành `*_DATABASE_URL` rồi xóa file migration đã gộp. Không đổi dữ liệu hoặc mật khẩu; các tài khoản PostgreSQL cũ chưa được xóa tự động.

## Kiểm thử

```sh
npm run install:services
npm run build
npm test
# Dependency jose chỉ cần cho test harness xuyên service ở root:
npm install --package-lock=false
npm run test:integration
npm run test:scaling
npm run test:concurrency
```

`npm test` chạy boundary test của từng service, architecture check, contract và kiểm tra scope môi trường. Integration kiểm tra auth, CRUD, booking/payment, rollback ORM/SQL, outbox/inbox, timeout/restart và hoàn tiền giả lập. Scaling test kiểm tra Nginx thực sự phân phối tới các replica. Concurrency test dùng 100 Customer và hai Inventory qua 20 vòng tranh phòng. Chỉ chạy các bài này trên profile test riêng.

Spec HTTP ở [OpenAPI](../apps/api-gateway/docs/openapi.json); command/result ở [Messages](contracts/MESSAGES.md). Schema/DTO và generator thuộc service sở hữu; không còn thư mục contracts ở root. OpenAPI từng backend nằm tại `apps/<service>/docs/openapi.json`; bản public của Gateway tổng hợp từ snapshot JSON do từng backend phát hành. Mỗi thay đổi wire cần giữ tương thích hoặc phát hành phiên bản mới.

## Gọi API từ Gateway

File [OpenAPI 3.1](../apps/api-gateway/docs/openapi.json) mô tả route, schema và yêu cầu quyền. Các route nghiệp vụ public dùng `/api/v1`. Route `/internal/v1` đi trực tiếp trong mạng backend với service token phù hợp.

| Luồng | Các bước gọi chính |
| --- | --- |
| Lịch công khai | `GET /availability-calendar?fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD&page=1&pageSize=12` (không token), tối đa 42 đêm và 20 phòng/trang |
| Khách đặt phòng | `POST /auth/login` → `GET /rooms` → `POST /quotes` → `POST /bookings` với `{ "quoteId": "…" }` |
| Thanh toán | Poll booking đến `AWAITING_PAYMENT` → `POST /bookings/{id}/pay` → đọc `GET /payments/{id}` khi Payment chuẩn bị xong → poll booking đến `CONFIRMED` |
| Hủy trước thanh toán | `POST /bookings/{id}/cancel` khi còn `PENDING_HOLD` hoặc `AWAITING_PAYMENT` → poll đến `CANCELLED` |
| Đối soát khách | `POST /payments/{id}/check` → poll trạng thái booking/payment. Trong 30 giây, một yêu cầu mới cho cùng attempt có thể trả lại job đang có |
| Vận hành Admin | `GET /admin/sagas/{id}` xem timeline. `GET /admin/payments/reviews` và `GET /admin/payments/refunds` xem các khoản cần xử lý |
| Hồ sơ khách | GET /auth/me. POST /auth/password với mật khẩu hiện tại và mật khẩu mới, sau đó đăng nhập lại |
| Quản trị khách | GET /admin/users để tìm và lọc. POST/PATCH để thêm hoặc sửa. POST /admin/users/{id}/lock hoặc /unlock cần lý do |
| Thống kê | GET /admin/statistics/revenue với fromDate, toDate và groupBy là day, week hoặc month |
| Khôi phục và hoàn | Admin gửi `reason` và key riêng cho mỗi yêu cầu. Recover Saga cần cả `expectedVersion`. Refund qua Admin chỉ tiếp nhận receipt đủ điều kiện ở màn review |

Với mutation trả `202`, dùng `statusUrl` và đọc lại khoảng 2 giây một lần. Payment có thể trả 404 trong lúc `PreparePayment` chưa xử lý. Khi mất response hoặc gặp 502/504, dùng lại cùng `Idempotency-Key` và payload. Mỗi ý định mới dùng UUID khác. Khi sửa phòng hoặc giá, đọc version hiện tại rồi gửi `If-Match: "version"`. Refresh và logout dùng refresh cookie cùng `Origin` trong allowlist.

## SePay Test Mode

Profile dev mặc định dùng `PAYMENT_ADAPTER=disabled`. Để thử SePay, đặt `PAYMENT_ADAPTER=sandbox` trong `apps/payment/.env.dev`. Điền `SEPAY_WEBHOOK_KEY`, `SEPAY_SANDBOX_API_TOKEN`, `SEPAY_BANK_CODE`, `SEPAY_BANK_NAME` và `SEPAY_ACCOUNT_NUMBER`. Có thể thêm `SEPAY_BANK_ACCOUNT_ID` nếu đã biết UUID API v2 để giới hạn query tại provider. SePay sinh trường mã `code` từ nội dung chuyển khoản khi bật quy tắc có tiền tố `BK` và cho phép 8 chữ số.

- Cấu hình webhook sandbox dùng **API Key** và **Dùng để xác thực thanh toán**, trỏ tới `POST /webhooks/sepay`. Có thể dùng [SePay CLI listen](https://developer.sepay.vn/vi/agents/cli/webhook-listen) với Gateway ở `localhost:18080` (hoặc cổng đã chọn).
- Driver `node tests/integration/sepay-sandbox.cjs prepare` tạo booking giữ chỗ và in mã chuyển khoản cùng số tiền thử. Truyền JSON qua stdin với `adminToken` và `customerToken` lấy từ hai lần đăng nhập. Sau mô phỏng giao dịch trong Test Mode, chạy lại với `report` hoặc `watch CONFIRMED` và `customerToken` của tài khoản đã đặt phòng. Trạng thái thử được lưu trong `test-results/`.
- Dùng `check` để yêu cầu đối soát và `watch REFUNDED` để quan sát hoàn tiền ở một booking thử đã nhận tiền muộn. Driver chỉ gọi API local. Nhà cung cấp xác nhận hoàn qua [API chi tiết hoàn tiền](https://developer.sepay.vn/vi/sepay-api/v2/hoan-tien/chi-tiet).
- Các ca decline xác định và timeout sau lúc gửi yêu cầu hoàn chạy trong `npm run test:integration`. Test driver gọi private fixture của Payment từ bên trong Compose. Chi tiết kết quả và giới hạn nằm trong [báo cáo nghiệm thu](API_ACCEPTANCE_REPORT.md).

## Đo hiệu năng và quan sát

```sh
node infra/docker/prepare-env.mjs benchmark
docker compose --env-file config/benchmark/.env build gateway
docker compose --env-file config/benchmark/.env up -d --wait
node --env-file=config/benchmark/.env --env-file=config/benchmark/.env.api-gateway tests/load/availability.cjs
docker compose --env-file config/benchmark/.env down
```

Benchmark availability dùng volume và Gateway riêng ở cổng 18081, giữ rate limit mặc định 1.800 request đọc/phút/IP. Để chạy phép đo xác nhận và mutation trên stack test, đặt `RUN_PAYMENT_BENCHMARK=1` rồi chạy `npm run test:integration`. Số đo thô lưu trong `test-results/`.

Log JSON HTTP có `correlationId`, status và `durationMs`. Booking ghi riêng thời gian đọc quote từ Inventory. Inventory, Booking và Payment ghi các số đếm outbox và nghiệp vụ theo chu kỳ 30 giây. Dùng timeline Saga để theo message ID và dùng `rabbitmqctl list_queues -p booking name messages` bên trong broker để kiểm tra độ sâu retry/DLQ.

Bằng chứng kiểm thử sau khi tách service nằm trong [báo cáo tách service](SERVICE_ISOLATION_REPORT.md).

Root manifest dùng pnpm 11.25.0 làm packageManager được ghim, nhưng các lệnh Node/npm ở trên không cần pnpm và không tạo workspace runtime. `install:services`/`build`/`test` ở root chỉ xử lý năm backend, không cài/build web. Các bài integration có thể tạo/sửa dữ liệu, restart container hoặc scale; chỉ dùng bộ config/test riêng và giữ cổng 18080 không trùng dev. `test:concurrency` cần hai Inventory replica, `test:scaling` tự scale năm backend lên hai replica và có thể restart replica để đo hồi phục.

Lệnh dev/migrate của mỗi service nạp `.env.dev` trước khi tạo tiến trình Node ứng dụng. Điều này bảo đảm `NODE_EXTRA_CA_CERTS` có hiệu lực ngay khi Node khởi động; biến được export trong shell vẫn có độ ưu tiên cao hơn file. Runner nằm riêng trong `apps/<service>/scripts`, không phụ thuộc launcher root.

## Sinh OpenAPI thuộc từng service

Trong thư mục service, chạy `npm run build` rồi `npm run openapi`; kết quả ở `docs/openapi.json`. Generator chỉ import validator/DTO từ build của chính service, không cần dependency hoặc contracts ở root. Identity, Inventory, Booking và Payment công bố cả HTTP public/internal của mình.

Gateway tạo spec public từ các bản JSON đã xuất, giữ tại `apps/api-gateway/docs/upstreams`. Khi chủ động cập nhật API, chạy `npm run openapi` từ root để sinh lại bốn spec backend, cập nhật snapshot Gateway rồi sinh spec public; công cụ root chỉ điều phối lệnh và chép JSON. Có thể cập nhật riêng snapshot của một backend khi phát hành, rồi chạy `npm run openapi` trong Gateway. Tên component được thêm namespace service để tránh xung đột schema. Các route `/internal/*` không được đưa vào spec public Gateway.

`node tools/check-standalone.mjs inventory` kiểm chứng một service được chép ra ngoài repository có thể cài/build/sinh OpenAPI/test độc lập. Thư mục `tests/contracts` ở root chỉ chạy kiểm thử hệ thống; không chứa schema dùng chung cho runtime.
