# Báo cáo nghiệm thu Hệ thống & API đặt phòng

Báo cáo tổng hợp bằng chứng kiểm thử qua các mốc:
- **19/11–20/11/2026:** Nghiệm thu tích hợp PostgreSQL/RabbitMQ, tranh phòng 100 luồng, SePay Sandbox/Test Mode và hiệu năng API trên Docker Desktop.
- **28/11/2026:** Cập nhật nghiệm thu vận hành lưu trú (`stay-operations`), khóa tài khoản & thống kê doanh thu (`AT-64`–`AT-66`), kiểm thử tuân thủ Clean Architecture/DDD (`clean-boundaries.test.cjs`, unit tests cho Domain/Use Cases) và bộ kiểm thử tự động giao diện Web (`AT-53`–`AT-54` với Vitest + Testing Library + Playwright).

Phạm vi bao gồm API Gateway, bốn service nghiệp vụ và ứng dụng Web (`apps/web`) của hệ thống đặt phòng theo đêm cho một cơ sở. Hợp đồng tham chiếu gồm [HTTP API v1](contracts/HTTP_API.md), [message v1](contracts/MESSAGES.md) và [ma trận nghiệm thu](requirements/ACCEPTANCE.md).

## Bằng chứng chạy thực tế

Lần chạy cuối của backend đạt 28/28 ca tích hợp và 3/3 ca hợp đồng. Checklist [API-001 đến API-034](API_TASKS.md) đã được đối chiếu với các kết quả dưới đây.

- **PostgreSQL và RabbitMQ** — [bộ integration](../tests/integration/backend.e2e.cjs) gọi Gateway, truy vấn bất biến trong DB test và điểm fault sau publisher confirm hoặc sau consumer commit. Các tiến trình tự khởi động lại. Thử nghiệm broker tắt xác nhận yêu cầu đã nhận vẫn nằm trong outbox cho đến khi broker chạy lại.
- **Tranh phòng** — [driver](../tests/concurrency/holds.cjs) tạo 100 Customer và chạy 20 vòng cùng phòng, cùng khoảng ngày mỗi vòng. Hai Inventory instances chia sẻ queue và DB. Mỗi vòng có 1 hold và 99 kết quả `ROOM_UNAVAILABLE`. Truy vấn PostgreSQL cuối bài xác nhận đúng 20 reservation, một reservation mỗi khoảng ngày. Vòng lâu nhất 4.055 ms.
- **SePay Test Mode** — Khoản tiền đúng qua webhook HTTPS được ghi `ALLOCATED` với verdict true và booking `CONFIRMED`. Ba khoản cùng mã thuộc nhóm sai tiền, khoản thu thừa và tiền ra có verdict false. Một ca riêng qua đối soát API cũng xác nhận booking khi CLI chuyển callback với HTTP 401. Khi chủ động rút ngắn hold của fixture để tạo ca tiền đến muộn, Payment ghi `LATE_PAYMENT`, ghép được giao dịch API và nhận `SUCCEEDED` cho hoàn tiền 10.000 VND giả lập. Booking ghi recovery `SUCCEEDED`, Saga `COMPENSATED` và booking `CANCELLED`. Webhook đã chuyển về chế độ CLI, chế độ xác thực thanh toán vẫn bật. Quy tắc `BK` trong Test Mode chấp nhận 4–8 chữ số để giữ fixture cũ và hỗ trợ mã 8 chữ số của ứng dụng. [Webhook](https://developer.sepay.vn/vi/sepay-webhooks/tich-hop-webhook) · [Hoàn tiền theo giao dịch](https://developer.sepay.vn/vi/sepay-api/v2/hoan-tien/hoan-tien-giao-dich).
- **Hợp đồng và phân quyền** — [bộ contract](../tests/contracts/contracts.test.ts) kiểm tra OpenAPI và allowlist Gateway trên 46 operation, cùng khả năng đọc message v1 khi có field tùy chọn. Test hạ tầng kiểm tra scope token của Booking, quyền kết nối DB riêng và từ chối routing key ngoài quyền producer.

## Số đo API

Máy Windows build 26200, Intel Core i5-10300H với 8 luồng logic, RAM 15,84 GiB. Docker Desktop được cấp 8 vCPU và khoảng 7,68 GiB RAM. PostgreSQL 17.12, RabbitMQ 4.2.9, Node 24. Availability dùng profile benchmark riêng và một instance mỗi service. Phép đo async dùng profile test, hai Inventory instances và 10 Customer khác nhau. Test adapter cung cấp callback để loại thời gian người dùng và ngân hàng khỏi phép đo.

| Yêu cầu | Phạm vi đo | p50 | p95 | p99 | Kết quả |
| --- | --- | ---: | ---: | ---: | --- |
| NFR-08 | 500 phòng benchmark, 5.000 reservation, trang 20, 6.000 lượt đọc ở 20 RPS trong 299,96 giây sau warm-up | 8,34 ms | 22,86 ms | 33,05 ms | PASS · 0 lỗi kỹ thuật, 0 kết quả sai |
| NFR-09 | Từ thời điểm Payment ghi receipt trong transaction đến lúc Booking ghi CONFIRMED | 1.069 ms | 1.084 ms | 1.084 ms | PASS · 10/10 xác nhận |
| NFR-10 | HTTP POST tạo booking đến khi nhận 202 | 57,31 ms | 108,12 ms | 108,12 ms | PASS · 10/10 |
| NFR-10 | HTTP POST pay đến khi nhận 202 | 32,60 ms | 44,96 ms | 44,96 ms | PASS · 10/10 |
| NFR-10 | Phần gọi Inventory để đọc quote trong thao tác tạo booking | 7,13 ms | 15,40 ms | 15,40 ms | 10 mẫu, đã tách khỏi thời gian Saga |

Benchmark availability đạt 20,003 request/giây, giữ rate limit 1.800 request đọc/phút/IP. Trang được đối chiếu với 252 phòng khả dụng, gồm 250 phòng benchmark và hai phòng seed. Phép đo async dùng timestamp DB ngay trước commit. Mười mẫu phù hợp ca nghiệm thu, p95 và p99 ở đây cùng rơi vào mẫu lớn nhất. [Driver load](../tests/load/availability.cjs) và [hướng dẫn chạy](DEVELOPMENT.md) tái tạo số đo thô trong `test-results/`.

## Truy vết ca nghiệm thu

`PASS` áp dụng cho phần đã chạy theo bằng chứng ở cột cuối. `NOT_RUN` nêu phần chưa chạy đủ để nghiệm thu ca tương ứng. Các nhóm dùng cùng test hoặc cùng giới hạn được gộp để tiện đối chiếu.

| Ca nghiệm thu | Kết quả | Bằng chứng hoặc phạm vi còn thiếu |
| --- | --- | --- |
| AT-01–04 | PASS | Đăng ký, email unique, login sai, JWKS, refresh đồng thời/reuse, revoke đúng một token family |
| AT-05 | PASS | Inventory từ chối JWT sai thuật toán, issuer, audience, chữ ký hoặc hết hạn. Identity từ chối service scope ngoài allowlist |
| AT-06–08 | PASS | Booking người khác trả 404, Customer bị chặn route Admin, lọc ngày, phòng active và version |
| AT-09–11 | PASS | Giá base/override, snapshot giữ nguyên, xóa override, quote hết hạn/sai owner/đã dùng |
| AT-12–14 | PASS | Callback sandbox, decline mô phỏng có bù trừ, 20 vòng tranh phòng |
| AT-15 | PASS | Cùng phòng có bốn quote trùng hẳn, chứa nhau hoặc giao một phần. Chỉ một reservation được giữ |
| AT-16–20 | PASS | Lịch giáp ranh, hai phòng độc lập, create cùng key, quote dùng một lần, pay replay và key mới |
| AT-21–23 | PASS | Guard pay/cancel, Release và Close trước command đến muộn, expiry rồi worker đóng hold |
| AT-24 | PASS | Dừng quét expiry cho một phòng và đặt deadline bằng giờ DB. Lệnh confirm vẫn từ chối hold quá hạn và lịch cấp lại được |
| AT-25 | PASS | Bốn vòng phát cạnh tranh Confirm và Release sau khi mở barrier outbox. Kết quả cuối là phòng CONFIRMED với 0 refund hoặc phòng RELEASED với 1 workflow hoàn |
| AT-26 | PASS | Receipt tiền muộn được hoàn. Booking giữ trạng thái CANCELLED |
| AT-27 | PASS | Giữ kết quả Confirm đã commit trong Inventory outbox. Booking đọc authoritative reservation và xác nhận mà không tạo refund |
| AT-28–31 | PASS | Sai tiền, thiếu mã, outgoing, sai account, replay webhook cho cùng verdict và một allocation |
| AT-32–35 | PASS | Backfill sandbox, mô phỏng hai trang API v2, mapping mơ hồ, reference tái sử dụng, khoản thừa |
| AT-36–39 | PASS | Hoàn sandbox, khóa receipt, timeout/restart, provider từ chối, guard receipt allocated, booking vẫn confirmed |
| AT-40–41 | PASS | Archive bị chặn khi có hold, cờ ngừng nhận mới, receipt thừa giữ booking CONFIRMED |
| AT-42–44 | PASS | Outbox bền khi broker dừng, crash sau confirm và trước ACK, cùng operation chỉ thực thi một lần |
| AT-45 | PASS | Booking khởi động lại ở WAIT_HOLD, WAIT_PAYMENT, WAIT_CONFIRM và WAIT_REFUND. Mỗi ca tiếp tục từ dữ liệu và operation đã lưu |
| AT-46 | PASS | Tắt hai Inventory instances lúc cancel. Saga chờ CANCELLING rồi nhả phòng khi Inventory chạy lại |
| AT-47 | PASS | Sai schema vào DLQ, producer bị chặn routing key không thuộc quyền |
| AT-48 | PASS | Một PreparePayment hết lần retry thứ ba và vào DLQ. Admin replay với version đúng, giữ operation key và tạo một attempt |
| AT-49 | PASS | Giữ response sau khi Booking commit, Gateway trả 504. Replay cùng key trả booking gốc và chỉ có một lệnh giữ phòng |
| AT-50–52 | PASS | Webhook raw/header, 401 sai key, compatibility v1, test adapter và sandbox chạy cùng luồng nghiệp vụ |
| AT-53–54 | PASS (Automated UI & E2E) | Bộ kiểm thử Vitest + Testing Library (`apps/web/src/__tests__/`) và Playwright E2E (`apps/web/e2e/acceptance-flows.spec.ts`) kiểm chứng luồng Customer search→booking→QR→confirmed→history, chặn role Customer vào `/admin` và bắt buộc `reason` + `Idempotency-Key` cho thao tác Admin |
| AT-55 | PASS | Identity và Payment ngừng khởi động khi thiếu secret bắt buộc. Quét các giá trị credential test trong log đã lưu cho kết quả rỗng |
| AT-56–57 | PASS | Kiểm tra CORS, Origin cho refresh, header giả, memo không được dùng thay code, escape HTML chống XSS trên UI (`components-and-guards.test.tsx`), audit Admin và correlation qua timeline |
| AT-58–60 | PASS | Dựng Compose từ Git archive, tạo DB/broker mới, migrate và seed đúng hai phòng. Đã thử role riêng, hai Inventory replicas, upstream down, rate limit auth và test route bị Gateway chặn |
| AT-61–63 | PASS | Hai phép đo theo SRS, PostgreSQL/RabbitMQ restart giữ booking, reservation và named volumes |
| AT-64–66 | PASS | Đổi mật khẩu thu hồi phiên, khóa/mở khóa tài khoản cạnh tranh với tạo đơn (`account_booking_gates`) và thống kê doanh thu theo ngày/tuần/tháng ([ACCOUNT_AND_REVENUE_TASKS.md](ACCOUNT_AND_REVENUE_TASKS.md), [stay-operations.e2e.cjs](../tests/integration/stay-operations.e2e.cjs)) |

## Bảng trạng thái đồng bộ các thành phần (28/11/2026)

| Thành phần | Trạng thái mã nguồn | Kiểm thử tự động bảo vệ |
| --- | --- | --- |
| Kiến trúc Microservices & Isolation | Hoàn thành (5 backend độc lập, 4 DB riêng) | `tests/architecture/isolation.test.cjs`, `tests/architecture/platform-parity.test.cjs` |
| Kiến trúc nội bộ Clean/Hexagonal & DDD | Hoàn thành (`domain`, `application`, `adapters` tại Booking, Inventory, Payment) | `tests/architecture/clean-boundaries.test.cjs`, `apps/*/test/domain-*.test.cjs` |
| Hợp đồng OpenAPI & Event v1 | Hoàn thành & đồng bộ tới Gateway + Web | `pnpm run contracts:sync`, `tests/contracts/openapi.test.cjs`, `wire-compatibility.test.cjs` |
| Giao diện Web (Customer + 8 màn Admin) | Hoàn thành (`apps/web`) | `npm --prefix apps/web test` (Vitest) & `npm --prefix apps/web run test:e2e` (Playwright) |
