# Báo cáo nghiệm thu API đặt phòng

Kiểm thử ngày 19/11/2026 trên Docker Desktop. Phạm vi là Gateway và bốn service nghiệp vụ của hệ thống đặt phòng theo đêm cho một cơ sở. Hợp đồng tham chiếu gồm [HTTP API v1](contracts/HTTP_API.md), [message v1](contracts/MESSAGES.md) và [ma trận nghiệm thu](requirements/ACCEPTANCE.md).

## Bằng chứng chạy thực tế

- **PostgreSQL và RabbitMQ** — [bộ integration](../tests/integration/backend.e2e.cjs) gọi Gateway, truy vấn bất biến trong DB test và điểm fault sau publisher confirm hoặc sau consumer commit. Các tiến trình tự khởi động lại. Thử nghiệm broker tắt xác nhận yêu cầu đã nhận vẫn nằm trong outbox cho đến khi broker chạy lại.
- **Tranh phòng** — [driver](../tests/concurrency/holds.cjs) tạo 100 Customer và chạy 20 vòng cùng phòng, cùng khoảng ngày mỗi vòng. Hai Inventory instances chia sẻ queue và DB. Mỗi vòng có 1 hold và 99 kết quả `ROOM_UNAVAILABLE`. Truy vấn PostgreSQL cuối bài xác nhận đúng 20 reservation, một reservation mỗi khoảng ngày. Vòng lâu nhất 4.055 ms.
- **SePay Test Mode** — Khoản tiền đúng qua webhook HTTPS được ghi `ALLOCATED` với verdict true và booking `CONFIRMED`. Ba khoản cùng mã thuộc nhóm sai tiền, khoản thu thừa và tiền ra có verdict false. Một ca riêng qua đối soát API cũng xác nhận booking khi CLI chuyển callback với HTTP 401. Khi chủ động rút ngắn hold của fixture để tạo ca tiền đến muộn, Payment ghi `LATE_PAYMENT`, ghép được giao dịch API và nhận `SUCCEEDED` cho hoàn tiền 10.000 VND giả lập. Booking ghi recovery `SUCCEEDED`, Saga `COMPENSATED` và booking `CANCELLED`. Webhook đã chuyển về chế độ CLI, chế độ xác thực thanh toán vẫn bật. Quy tắc `BK` trong Test Mode chấp nhận 4–8 chữ số để giữ fixture cũ và hỗ trợ mã 8 chữ số của ứng dụng. [Webhook](https://developer.sepay.vn/vi/sepay-webhooks/tich-hop-webhook) · [Hoàn tiền theo giao dịch](https://developer.sepay.vn/vi/sepay-api/v2/hoan-tien/hoan-tien-giao-dich).
- **Hợp đồng và phân quyền** — [bộ contract](../tests/contracts/contracts.test.ts) kiểm tra OpenAPI và allowlist Gateway trên 46 operation, cùng khả năng đọc message v1 khi có field tùy chọn. Test hạ tầng kiểm tra scope token của Booking, quyền kết nối DB riêng và từ chối routing key ngoài quyền producer.

## Số đo API

Máy Windows build 26200, Intel Core i5-10300H với 8 luồng logic, RAM 15,84 GiB. Docker Desktop được cấp 8 vCPU và khoảng 7,68 GiB RAM. PostgreSQL 17.12, RabbitMQ 4.2.9, Node 24. Availability dùng profile benchmark riêng và một instance mỗi service. Phép đo async dùng profile test, hai Inventory instances và 10 Customer khác nhau. Test adapter cung cấp callback để loại thời gian người dùng và ngân hàng khỏi phép đo.

| Yêu cầu | Phạm vi đo | p50 | p95 | p99 | Kết quả |
| --- | --- | ---: | ---: | ---: | --- |
| NFR-08 | 500 phòng benchmark, 5.000 reservation, trang 20, 6.000 lượt đọc ở 20 RPS trong 299,96 giây sau warm-up | 8,34 ms | 22,86 ms | 33,05 ms | PASS · 0 lỗi kỹ thuật, 0 kết quả sai |
| NFR-09 | Từ thời điểm Payment ghi receipt trong transaction đến lúc Booking ghi CONFIRMED | 909 ms | 922 ms | 922 ms | PASS · 10/10 xác nhận |
| NFR-10 | HTTP POST tạo booking đến khi nhận 202 | 130,50 ms | 165,52 ms | 165,52 ms | PASS · 10/10 |
| NFR-10 | HTTP POST pay đến khi nhận 202 | 131,42 ms | 164,00 ms | 164,00 ms | PASS · 10/10 |
| NFR-10 | Phần gọi Inventory để đọc quote trong thao tác tạo booking | 13,33 ms | 29,48 ms | 29,48 ms | 10 mẫu, đã tách khỏi thời gian Saga |

Benchmark availability đạt 20,003 request/giây, giữ rate limit 1.800 request đọc/phút/IP. Trang được đối chiếu với 252 phòng khả dụng, gồm 250 phòng benchmark và hai phòng seed. Phép đo async dùng timestamp DB ngay trước commit. Mười mẫu phù hợp ca nghiệm thu, p95 và p99 ở đây cùng rơi vào mẫu lớn nhất. [Driver load](../tests/load/availability.cjs) và [hướng dẫn chạy](DEVELOPMENT.md) tái tạo số đo thô trong `test-results/`.

## Truy vết ca nghiệm thu

`PASS` áp dụng cho phần đã chạy theo bằng chứng ở cột cuối. `NOT_RUN` nêu phần chưa chạy đủ để nghiệm thu ca tương ứng. Các nhóm dùng cùng test hoặc cùng giới hạn được gộp để tiện đối chiếu.

| Ca nghiệm thu | Kết quả | Bằng chứng hoặc phạm vi còn thiếu |
| --- | --- | --- |
| AT-01–04 | PASS | Đăng ký, email unique, login sai, JWKS, refresh đồng thời/reuse, revoke đúng một token family |
| AT-05 | NOT_RUN | Token hỏng và scope sai đã thử. Còn bộ ca token ký sai issuer/audience/hết hạn riêng biệt |
| AT-06–08 | PASS | Booking người khác trả 404, Customer bị chặn route Admin, lọc ngày, phòng active và version |
| AT-09–11 | PASS | Giá base/override, snapshot giữ nguyên, xóa override, quote hết hạn/sai owner/đã dùng |
| AT-12–14 | PASS | Callback sandbox, decline mô phỏng có bù trừ, 20 vòng tranh phòng |
| AT-15 | NOT_RUN | Đã kiểm tra overlap trùng hẳn. Chưa chạy fixture đồng thời giao một phần và chứa nhau |
| AT-16–20 | PASS | Lịch giáp ranh, hai phòng độc lập, create cùng key, quote dùng một lần, pay replay và key mới |
| AT-21–23 | PASS | Guard pay/cancel, Release và Close trước command đến muộn, expiry rồi worker đóng hold |
| AT-24–25 | NOT_RUN | Còn bài barrier confirm/expiry chính xác tại TTL và expiry worker bị vô hiệu hóa |
| AT-26 | PASS | Receipt tiền muộn vào recovery và hoàn thành; booking giữ nguyên trạng thái không xác nhận |
| AT-27 | NOT_RUN | Có nhánh đọc authoritative reservation khi confirm chưa có kết quả. Chưa giữ riêng kết quả Confirm đã commit bằng barrier để nghiệm thu |
| AT-28–31 | PASS | Sai tiền, thiếu mã, outgoing, sai account, replay webhook cho cùng verdict và một allocation |
| AT-32–35 | PASS | Backfill sandbox, mô phỏng hai trang API v2, mapping mơ hồ, reference tái sử dụng, khoản thừa |
| AT-36–39 | PASS | Hoàn sandbox, khóa receipt, timeout/restart, provider từ chối, guard receipt allocated, booking vẫn confirmed |
| AT-40–41 | PASS | Archive bị chặn khi có hold, cờ ngừng nhận mới, receipt thừa giữ booking CONFIRMED |
| AT-42–44 | PASS | Outbox bền khi broker dừng, crash sau confirm và trước ACK, cùng operation chỉ thực thi một lần |
| AT-45 | NOT_RUN | Booking restart khi đang chờ kết quả Payment đã thử. Còn diễn tập riêng cho WAIT_HOLD, WAIT_CONFIRM và WAIT_REFUND |
| AT-46 | NOT_RUN | Chưa cô lập tình huống Inventory ngừng đúng lúc đang release |
| AT-47 | PASS | Sai schema vào DLQ, producer bị chặn routing key không thuộc quyền |
| AT-48 | NOT_RUN | Admin replay có version/scope và operation key cũ đã thử. Chưa chạy một message lỗi xuyên hết cả ba lần retry trước replay |
| AT-49 | NOT_RUN | Chưa tạo timeout Gateway sau khi upstream đã commit HTTP bằng barrier riêng |
| AT-50–52 | PASS | Webhook raw/header, 401 sai key, compatibility v1, test adapter và sandbox chạy cùng luồng nghiệp vụ |
| AT-53–54 | NOT_RUN | Nghiệm thu React thuộc phần giao diện. Các guard và route quản trị API đã có test riêng |
| AT-55–57 | NOT_RUN | Có test CORS, CSRF, header giả, audit, log correlation và timeline. Còn chạy ma trận thiếu secret, grep fixture secret và ca escape memo qua UI |
| AT-58–60 | PASS | Tạo DB/broker mới bằng Compose, role riêng, hai Inventory replicas, test route bị Gateway chặn |
| AT-61–63 | PASS | Hai phép đo theo SRS, PostgreSQL/RabbitMQ restart giữ booking, reservation và named volumes |
