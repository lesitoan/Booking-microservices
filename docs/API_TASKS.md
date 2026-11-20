# Checklist triển khai API Microservices

Checklist này theo dõi phần backend P0 của hệ thống đặt phòng theo đêm cho một cơ sở. Phạm vi gồm API Gateway, Identity, Inventory, Booking, Payment, API quản trị, tích hợp SePay sandbox và kiểm thử liên dịch vụ. Mốc kết thúc là API đủ để frontend hoặc công cụ kiểm thử gọi qua Gateway và xác minh các luồng P0. Giao diện React và nghiệm thu UI được theo dõi riêng trong SRS.

Checklist ghi tiến độ triển khai và kiểm thử của từng hạng mục. Ô được đánh dấu sau khi có mã và kết quả kiểm thử tương ứng. Mã `AT-*` dẫn tới kịch bản nghiệm thu hiện có. Thứ tự các mốc phản ánh phụ thuộc kỹ thuật.

- [Cài đặt từ checkout mới](SETUP.md) và [phát triển/vận hành](DEVELOPMENT.md)
- [Yêu cầu nghiệp vụ và chất lượng](requirements/SRS.md)
- [Hợp đồng HTTP v1](contracts/HTTP_API.md) và [hợp đồng RabbitMQ v1](contracts/MESSAGES.md)
- [Kiến trúc](architecture/ARCHITECTURE.md) và [tiêu chí nghiệm thu](requirements/ACCEPTANCE.md)

| Mốc | Kết quả có thể kiểm tra |
| --- | --- |
| M0 | Năm ứng dụng NestJS khởi động được, cấu hình theo môi trường và kết nối được hạ tầng kiểm thử |
| M1 | Khách đăng ký, đăng nhập, làm mới và kết thúc phiên qua Gateway |
| M2 | Admin quản lý phòng và giá, khách tìm phòng và nhận báo giá |
| M3 | Một báo giá tạo được booking và reservation giữ chỗ, xử lý được cạnh tranh và hết hạn |
| M4 | Một lượt thanh toán sandbox xác nhận đúng một booking qua toàn bộ hệ thống |
| M5 | Hủy, nhả phòng, hoàn tiền, đối soát và phục hồi có kết quả kiểm chứng |
| M6 | API P0 có OpenAPI, hướng dẫn khởi động sạch và báo cáo nghiệm thu |

## M0. Chuẩn bị workspace và hạ tầng

- [x] **API-001** Bootstrap năm ứng dụng NestJS độc lập trong `apps`, mỗi ứng dụng có dependency/lockfile/build/test và feature module riêng. Schema HTTP/message, generator và OpenAPI thuộc từng service; Gateway chỉ tổng hợp bản JSON công khai, không dùng contracts source chung.
- [x] **API-002** Chuẩn bị bộ tạo file môi trường, xác thực cấu hình lúc khởi động và tách profile phát triển, kiểm thử và demo. Cấu hình upstream, DB, broker, JWT, CORS và SePay theo môi trường. Ghi hướng dẫn lấy secret qua kênh riêng và giữ giá trị thật ngoài Git, log và mã nguồn.
- [x] **API-003** Xác nhận môi trường PostgreSQL và RabbitMQ phục vụ phát triển. Dùng biến môi trường để kết nối hạ tầng được cấp hoặc hạ tầng test riêng. Kiểm tra TLS nếu kết nối từ xa, bốn DB với một role riêng cho mỗi service, dùng chung cho ứng dụng và migration, `btree_gist` ở Inventory, quyền publish/consume và giới hạn producer theo routing key.
- [x] **API-004** Tạo cấu hình Compose backend để tái lập từ bản checkout sạch. Thêm migration/seed phiên bản đầu cho từng DB, named volumes và dữ liệu demo một cơ sở. Tách dữ liệu thử nghiệm gây lỗi và đo tải khỏi môi trường phát triển dùng chung.
- [x] **API-005** Định nghĩa định dạng lỗi, validation, phân trang, tiền nguyên VND, ngày lưu trú và thời điểm UTC, correlation ID, health live/ready và log có che dữ liệu nhạy cảm. Khởi tạo khung OpenAPI v1 và schema envelope RabbitMQ.

**Điều kiện qua mốc** — Từng app có thể build, đọc cấu hình hợp lệ và báo readiness đúng với phụ thuộc của mình. Kết nối hạ tầng sẵn có chỉ xác nhận bước chuẩn bị, còn AT-58 nghiệm thu bản chạy tái lập từ checkout sạch ở M6.

## M1. Identity và đường vào qua API Gateway

- [x] **API-006** Dựng allowlist Gateway theo method/path và upstream được cấu hình. Giữ status, query, body và các header cần thiết như `Authorization`, `Set-Cookie` và `Idempotency-Key`. Chuẩn bị giới hạn body, CORS, rate limit, correlation ID và lỗi 502/504. Loại header giả danh tác nhân. Tách route webhook và các route nội bộ. Một mutation chỉ được proxy một lần cho mỗi request.
- [x] **API-007** Tạo migration `users`, refresh sessions, service clients và audit theo thiết kế Identity. Cấp tài khoản Admin bằng lệnh nội bộ. Implement đăng ký/login, chuẩn hóa email, hash Argon2id, phát access token ký bất đối xứng và xuất JWKS.
- [x] **API-008** Implement refresh rotation, phát hiện tái sử dụng refresh token, logout, cookie flags và kiểm tra Origin/CSRF theo hợp đồng. Cấp service token theo allowlist, audience và scope cho lời gọi nội bộ. Tích hợp guard JWT ở service sở hữu dữ liệu.
- [x] **API-009** Kiểm tra `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me`, JWKS và cấp service token. Chạy các ca token sai, refresh đồng thời, logout và giả danh qua header. Đối chiếu AT-01–05, AT-55 và phần backend của AT-56.

**Điều kiện qua mốc** — Customer và Admin xác thực qua Gateway. Service xử lý được token sai quyền. Route cấp service token chỉ truy cập được trong môi trường nội bộ.

## M2. Inventory, danh mục và báo giá

- [x] **API-010** Tạo migration hồ sơ cơ sở duy nhất, phòng, giá theo ngày, báo giá, reservation và intent. Seed dữ liệu mẫu có phòng hoạt động, giá cơ sở và giá ghi đè theo ngày.
- [x] **API-011** Implement `GET /property`, `GET /rooms` và chi tiết phòng. Lọc theo ngày nhận/trả, số khách và phân trang. Trả kết quả availability theo khoảng nửa mở `[checkIn, checkOut)`.
- [x] **API-012** Implement các route Admin đọc/sửa hồ sơ, đọc/tạo/sửa/lưu trữ phòng, đọc/thay/xóa giá theo ngày và xem lịch. Kiểm tra role, `If-Match`, idempotency ở route yêu cầu, mã phòng unique, cập nhật giá nguyên tử và điều kiện chặn archive.
- [x] **API-013** Implement `POST /quotes` và route đọc quote nội bộ. Tạo snapshot số đêm, giá từng đêm, tổng tiền, người sở hữu và `expiresAt`. Kiểm tra số khách, ngày lưu trú và trạng thái nhận đặt phòng. Quote có hạn 2 phút và chưa tạo hold.
- [x] **API-014** Kiểm tra truy cập Admin, lọc ngày, tính giá, quote bất biến khi giá phòng thay đổi, xung đột phiên bản và archive. Đối chiếu AT-06–11 và AT-40, gồm các ca dùng booking/hold thực tế bổ sung ở M3.

**Điều kiện qua mốc** — Có thể đi từ danh mục đến quote qua HTTP với dữ liệu seed. Admin cập nhật được phòng và giá, Customer nhận đúng lỗi khi gọi route quản trị.

## M3. Booking, giữ chỗ và nền tảng Saga

- [x] **API-015** Tạo topology RabbitMQ v1, durable queues, quyền riêng cho Inventory/Booking/Payment, retry và DLQ. Implement Outbox relay có publisher confirm và xử lý unroutable message. Consumer kiểm tra schema và operation key, ghi inbox và thay đổi nghiệp vụ cùng transaction rồi mới ACK.
- [x] **API-016** Implement Inventory xử lý `HoldRoom`, `ConfirmReservation` và `ReleaseReservation`. Áp dụng exclusion constraint cùng transaction và khóa phù hợp. Dùng thời gian DB cho deadline. Lưu kết quả thao tác để replay và lưu intent đóng khi Release đến trước Hold. Thêm worker quét giữ chỗ hết hạn và route đọc reservation/closed proof nội bộ.
- [x] **API-017** Tạo migration booking, Saga, bước thực thi, workflow phục hồi và idempotency. Implement `POST /bookings`, `GET /bookings` và `GET /bookings/{id}`. Lấy quote từ Inventory, kiểm tra chủ sở hữu, bảo vệ việc dùng quote một lần và ghi booking cùng `HoldRoom` outbox. Trả `202` kèm `statusUrl`, rồi xử lý kết quả giữ chỗ bất đồng bộ.
- [x] **API-018** Kiểm tra quote hết hạn hoặc dùng lại, request trùng key, cùng key khác payload, khoảng ngày giáp ranh, các phòng độc lập và hold hết hạn. Chạy bài tranh chấp gồm 100 khách, hai instance Inventory và 20 vòng độc lập theo NFR-01. Đối chiếu AT-11, AT-14–19 và AT-23–25 cho phần Inventory. Ghi lại kết quả DB cuối cùng.

**Điều kiện qua mốc** — Tạo booking từ quote thật qua Gateway dẫn đến hold hợp lệ 10 phút hoặc kết quả từ chối có lý do. Mỗi vòng tranh chấp cùng phòng và khoảng ngày chỉ có một hold thành công.

## M4. Thanh toán và xác nhận booking

- [x] **API-019** Implement `POST /bookings/{id}/pay` và consumer `PreparePayment`. Mỗi booking có một attempt và mã chuyển khoản duy nhất theo BR-22. Cùng key trả lại response gốc. Khi đang xử lý thanh toán, key mới trả attempt hiện có. Thêm `GET /payments/{attemptId}` để đọc QR, số tiền, mã chuyển khoản và deadline theo quyền.
- [x] **API-020** Tích hợp adapter SePay sandbox. Kiểm tra cấu hình nhận diện `BK` + 8 chữ số cho ứng dụng. Route `POST /webhooks/sepay` chuyển raw body và header xác thực qua Gateway. Payment kiểm tra API Key, phân loại giao dịch tiền vào/ra, account, code và amount. Ghi receipt, allocation, verdict và outbox cùng transaction. Replay callback trả verdict đã lưu.
- [x] **API-021** Nối `PaymentSucceeded` với `ConfirmReservation` và lưu kết quả `ReservationConfirmed` vào Booking. Cập nhật snapshot và allowed actions trong API đọc. Trạng thái `CONFIRMED` cần kết quả xác nhận có thẩm quyền từ Inventory.
- [x] **API-022** Chạy luồng trọn vẹn qua Gateway và SePay sandbox. Kiểm tra double click pay, sai tiền, sai mã, tiền ra, webhook sai key, callback lặp và hai khoản đúng cùng mã. Đối chiếu AT-12, AT-20, AT-28–31, AT-35 và AT-50. Lưu timeline từ request đầu tới reservation/booking confirmed.

**Điều kiện qua mốc** — Một giao dịch sandbox hợp lệ qua callback tạo đúng một allocation và một xác nhận phòng. Gửi lặp hoặc giao dịch không hợp lệ giữ nguyên các bất biến này.

## M5. Hủy, đối soát, hoàn tiền và phục hồi

- [x] **API-023** Implement `POST /bookings/{id}/cancel`, tranh chấp pay/cancel và nhánh test adapter báo decline xác định. Đóng reservation và hướng dẫn chuyển khoản, kể cả lệnh Release/Close đến trước Hold/Prepare. Chờ kết quả đóng theo hợp đồng trước khi báo đã bù trừ. Đối chiếu AT-13 và AT-21–25.
- [x] **API-024** Implement worker đối soát SePay với cursor, phân trang, cửa sổ overlap và dedup giữa webhook ID và API UUID. Giữ receipt khác nhau dù trùng bank reference. Chuyển mapping mơ hồ sang review. Thêm `POST /payments/{attemptId}/check` với idempotency và cooldown theo hợp đồng. Đối chiếu AT-32–35.
- [x] **API-025** Implement nhánh receipt đến muộn hoặc xác nhận phòng bị từ chối. Dùng read nội bộ và kết quả Inventory đã đóng intent/reservation để chứng minh có thể hoàn. Nếu confirm đã commit nhưng kết quả đến chậm, giữ xác nhận sau đối soát. Booking đã confirmed giữ nguyên khi có khoản thu thừa cần review. Đối chiếu AT-26, AT-27, AT-39 và AT-41.
- [x] **API-026** Implement refund cho Booking recovery và Admin review. Lưu refund intent, giữ hạn mức dưới khóa và dùng cùng provider key khi kết quả chưa rõ. Theo dõi trạng thái qua API SePay, giữ `UNKNOWN`/`PENDING` khi thiếu kết luận và chuyển review khi lỗi cuối theo P0. Thử hoàn sandbox và các ca timeout, restart, cạnh tranh và replay theo AT-36–39.
- [x] **API-027** Hoàn thành các route đọc nội bộ phục vụ phục hồi và toàn bộ route Admin ở mục 6 hợp đồng HTTP. Bao phủ xem Saga/timeline, recover, receipt review, reconcile, refund và retry. Áp dụng role, scope, reason, idempotency, kiểm tra phiên bản và audit theo từng route.
- [x] **API-028** Chạy kiểm thử broker ngừng sau commit, relay mất tiến trình sau confirm, consumer mất tiến trình trước ACK, Booking restart, Inventory gián đoạn lúc bù trừ, message lỗi và replay được phân quyền. Kiểm tra test adapter và fault hook chỉ hoạt động trong profile test. Đối chiếu AT-42–52 và AT-60.

**Điều kiện qua mốc** — Decline nhả phòng và kết thúc Saga đúng trạng thái. Khoản đến muộn được hoàn hoặc chuyển review đúng lý do. Sau lỗi và restart có thể phục hồi từ DB/broker với cùng định danh nghiệp vụ, giữ một lần tác dụng cho mỗi operation.

## M6. Nghiệm thu và bàn giao API

- [x] **API-029** Đối chiếu từng method/path trong hợp đồng HTTP, gồm public, Customer, Admin, webhook và internal. So sánh OpenAPI v1 với route thật, request/response, auth, status, phân trang, idempotency và error codes. Xác thực schema message, ví dụ và khả năng tương thích khi thêm field tùy chọn.
- [x] **API-030** Kiểm tra phân quyền từ Gateway đến service sở hữu. Chạy ca đọc booking/payment người khác, Admin guard, scope nội bộ, Origin/CSRF, header giả, body limit, rate limit, passthrough webhook và phân vùng demo/test. Kiểm tra audit và correlation xuyên HTTP/RabbitMQ, gồm các chỉ báo outbox, Saga, retry/DLQ và refund tồn đọng theo NFR-19–20.
- [x] **API-031** Dựng từ checkout sạch bằng Compose, cấu hình môi trường, chạy migration và seed, kiểm tra health, quyền DB/broker và phục hồi sau restart với named volumes. Kiểm tra route được phép qua Gateway, lỗi upstream và giới hạn truy cập DB/broker ở demo. Đối chiếu AT-58–60 và AT-63.
- [x] **API-032** Đo availability, thời gian chấp nhận mutation và thời gian từ commit receipt hợp lệ đến confirm theo NFR-08–10. Ghi profile, dữ liệu, tải, throughput, p50/p95/p99, lỗi kỹ thuật/lỗi nghiệp vụ và bất biến sau thử. Dùng môi trường cô lập và test adapter cho tải, giữ kiểm chứng SePay riêng theo AT-61–62.
- [x] **API-033** Bàn giao file OpenAPI, hướng dẫn cấu hình/khởi động/migration/seed và ví dụ gọi cho Customer và Admin. Có script hoặc bộ request chạy được cho luồng thành công, decline, hủy trước thanh toán, tiền muộn và refund. Tài liệu nêu cách đọc `202`, `statusUrl`, thời điểm polling và cách gửi lại idempotency key.
- [x] **API-034** Lập báo cáo truy vết các yêu cầu backend đến route, message, test và bằng chứng. Ghi `PASS`, `FAIL`, `BLOCKED` hoặc `NOT_RUN` kèm giới hạn. AT-53/54 có phần kiểm thử giao diện được nghiệm thu riêng, các kiểm tra quyền phía API vẫn thuộc mốc này.

## Tiêu chí hoàn thành phần API

Các kết quả được ghi trong [báo cáo nghiệm thu API](API_ACCEPTANCE_REPORT.md).

- [x] Tất cả route backend P0 tại HTTP_API v1 và command/result v1 liên quan chạy đúng hợp đồng. Bộ kiểm thử xác nhận quyền, dữ liệu và trạng thái cuối, kể cả request replay.
- [x] Bản checkout sạch có thể khởi động API, DB, broker, chạy migration và seed theo hướng dẫn. Người đọc có thể gọi thử qua Gateway bằng cấu hình mẫu và credential được cấp riêng.
- [x] Có bằng chứng cho các luồng thành công, decline nhả phòng, hủy/hết hạn, tranh phòng, refund tiền muộn, đối soát và phục hồi. Các ca P0 còn `FAIL`, `BLOCKED` hoặc `NOT_RUN` được ghi là hạng mục chưa hoàn thành.
- [x] Có OpenAPI, ví dụ request, báo cáo nghiệm thu và số đo theo SRS để đối chiếu kết quả. Bằng chứng nộp kèm đã che dữ liệu nhạy cảm.
