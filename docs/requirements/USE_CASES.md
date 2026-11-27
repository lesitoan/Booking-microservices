# Use cases chi tiết

**Đặc tả thiết kế 0.3 — đọc cùng [SRS](SRS.md).** Các ví dụ là dữ liệu minh họa, không phải giao dịch hay chức năng ứng dụng đã triển khai. Mỗi use case phải được kiểm thử cả luồng chính và các nhánh ảnh hưởng dữ liệu.

## UC-01 — Đăng ký, đăng nhập và kết thúc phiên

| Mục | Nội dung |
| --- | --- |
| Actor | Guest / Customer / Admin |
| Tiền điều kiện | Identity và DB sẵn sàng; Admin đã seed nếu đăng nhập role đó |
| Trigger | Đăng ký hoặc gửi thông tin đăng nhập |
| Liên quan | FR-AU-01–08; NFR-11–17 |

Luồng chính:

1. Guest gửi email, displayName, password. Identity chuẩn hóa email, validate và tạo Customer với hash mật khẩu; không nhận role client.
2. Đăng nhập hợp lệ tạo refresh session và access token role/audience đúng.
3. Frontend giữ access token trong memory, refresh token bằng cookie HttpOnly; đọc `me` để dựng giao diện.
4. Khi token hết hạn/reload, refresh rotation cấp cặp mới, ghi hash token mới và vô hiệu token cũ trong transaction.
5. Logout revoke refresh-token family của phiên login hiện tại và xóa cookie; access token cũ còn tối đa 15 phút như SRS công bố.

Nhánh thay thế/lỗi:

- Email trùng → 409 EMAIL_ALREADY_USED; không tạo user thứ hai.
- Sai email/password → 401 INVALID_CREDENTIALS cùng thông báo; có rate limit.
- Hai refresh đồng thời cùng token → một token được rotate; reuse bị xử lý theo session-family policy. Client chỉ chạy một refresh đang bay để tránh tự tạo reuse.
- Token sai signature/issuer/audience/exp → 401; role sai → 403; không nhận userId tự khai trong header.
- Logout/refresh thiếu Origin/CSRF hợp lệ → bị chặn; không revoke phiên khác theo sessionId client tùy chọn.

Hậu điều kiện: không lộ password/hash/token trong log; session state và audit phản ánh kết quả. Chưa có chức năng tự nâng role hoặc quản trị tài khoản đầy đủ.

## UC-02 — Tìm phòng theo khoảng ngày

Actor: Guest hoặc user đã đăng nhập. Liên quan FR-IV-01–02, BR-01–12, NFR-08.

1. Xem thông tin cơ sở và chọn checkIn, checkOut, guestCount, page; không chọn thành phố/cơ sở.
2. Inventory validate cặp ngày, ngày địa phương, số đêm và sức chứa.
3. Truy vấn room active của cơ sở đang nhận đặt mới, không có reservation CONFIRMED hoặc HELD chưa hết hạn giao stay.
4. Trả danh sách ổn định, basePrice tham khảo mỗi đêm và availabilityCheckedAt khi lọc ngày; tổng giá chính xác thuộc quote, danh sách chưa giữ chỗ.
5. Người dùng mở room detail; kết quả này không cấp quyền chiếm phòng.

Nhánh lỗi: chỉ có một ngày → 422 INVALID_STAY; ngày đã qua/0 đêm/>30 đêm → 422; không có kết quả → 200 danh sách rỗng; DB lỗi → 503 và UI cho thử lại. Hai phòng khác nhau không chặn nhau dù cùng ngày.

Hậu điều kiện: không tạo reservation/payment; kết quả có thể cũ ngay sau response. Khách thua tranh chấp ở bước hold phải nhận lý do nghiệp vụ dễ hiểu.

Guest/user cũng có thể mở lịch tuần/tháng công khai: GET /availability-calendar cho khoảng tối đa 42 đêm, phân trang tối đa 20 phòng. Inventory trả AVAILABLE/HELD/BOOKED từ snapshot DB riêng, không có PII hoặc mã booking/reservation. Ô còn trống dẫn đến chi tiết phòng và một kỳ lưu trú để lấy quote; không tự tạo hold. Lịch hết hạn giữ được loại khỏi trạng thái bận; lịch quản trị chi tiết vẫn yêu cầu Admin.

## UC-03 — Admin quản lý cơ sở, phòng và giá

Actor: Admin. Liên quan FR-IV-03–05/11, BR-12–19/41–42.

1. Admin cập nhật hồ sơ cơ sở duy nhất đã seed, sau đó thêm phòng của cơ sở; không tạo thêm khách sạn/chủ sở hữu.
2. Nhập capacity, room code, basePrice VND, tiện nghi và URL ảnh; Inventory validate và kiểm tra role Admin.
3. Admin đặt giá mùa cho `[fromDate,toDate)`, tối đa 90 ngày/lần; UI thông báo thao tác thay các override trong khoảng này.
4. Inventory cập nhật atomically toàn bộ batch hoặc không cập nhật ngày nào; trả số ngày và summary.
5. Admin xem lịch reservation theo range cho các phòng của cơ sở; chỉ trả dữ liệu cần thiết.

Nhánh lỗi:

- Guest/Customer gọi endpoint quản trị → 401/403; không được sửa hồ sơ, phòng hoặc giá.
- Duplicate room code trong cơ sở → 409 ROOM_CODE_EXISTS.
- Giá không nguyên, âm, vượt ngưỡng hoặc date range sai → 422; không ghi một phần batch.
- Xóa override → giá của đêm đó quay về basePrice, không xóa nightly snapshot của quote/booking cũ.
- Archive khi có hold còn hạn hoặc confirmed chưa kết thúc → 409 ACTIVE_RESERVATIONS_EXIST; giữ dữ liệu nguyên.
- PATCH phòng chỉ cập nhật thông tin. Admin dùng thao tác Tắt hoặc Bật để thay đổi trạng thái. Bật lại phòng giữ nguyên mã phòng, giá và lịch sử đặt.
- Hai phiên Admin cùng sửa room dùng If-Match; trả 409 VERSION_CONFLICT nếu bản UI cũ, không lost update.
- Admin tắt `acceptingBookings` → chặn quote/hold mới, không hủy hoặc chặn confirm hold hợp lệ đã có. Hồ sơ cơ sở không có thao tác archive/xóa/tạo thêm.

Hậu điều kiện: lịch sử reservation và quote cũ vẫn đọc được; audit có actor/resource/reason/outcome. URL ảnh chỉ lưu/hiển thị, backend không tải URL tùy ý.

## UC-04 — Xin báo giá

Actor: Customer. Tiền điều kiện: cơ sở đang nhận đặt mới, room active, stay hợp lệ. Liên quan FR-IV-06, BR-13–19.

1. Customer gửi roomId, stay, guestCount.
2. Inventory lấy actor từ JWT, kiểm tra khả dụng tham khảo, capacity và trạng thái room.
3. Tính từng đêm bằng override hoặc basePrice; tổng bằng phép tính số nguyên chính xác.
4. Lưu quote snapshot immutable với owner và expiresAt sau 2 phút.
5. UI hiển thị nightly breakdown, số đêm, tổng, currency, hạn quote và nút Đặt phòng.

Ví dụ: 20–23/12, ba đêm có giá 500.000/700.000/700.000 → tổng 1.900.000 VND. Checkout ngày 23 không tính thêm đêm.

Nhánh lỗi: không còn phòng tại thời điểm quote → 409 ROOM_UNAVAILABLE; room archive/guestCount quá capacity → từ chối. Quote còn hạn không đóng băng tài nguyên. Đổi giá sau cấp quote không sửa snapshot đã cấp.

## UC-05 — Tạo booking và giữ phòng

Actor: Customer. Input: quoteId và Idempotency-Key; không nhận client amount/customerId/status. Liên quan FR-BK-01–03, FR-IV-07, BR-03–10/15–19.

1. Booking claim idempotency scope `(actor, create-booking, key)` bằng DB; cùng key đang xử lý trả kết quả theo HTTP contract.
2. Booking đọc quote qua Inventory bằng service identity và Customer context được xác thực, kiểm tra owner/deadline.
3. Tạo bookingId/reservationId/attemptId/sagaId ổn định; lưu booking PENDING_HOLD, Saga WAIT_HOLD, idempotency result và HoldRoom outbox trong transaction.
4. Trả 202 có bookingId/statusUrl. UI chuyển trang chờ.
5. Relay phát HoldRoom; Inventory khóa tài nguyên, đóng hold hết hạn, kiểm tra quote/intent/overlap và cấp hoặc từ chối.
6. RoomHeld đến khi Saga còn WAIT_HOLD, có deadline/snapshot hợp lệ → Booking AWAITING_PAYMENT; kết quả từ chối → FAILED với reason.

Nhánh lỗi và cạnh tranh:

- Cùng key/cùng payload → cùng booking; cùng key/payload khác → 409 IDEMPOTENCY_CONFLICT.
- Cùng quote/key khác → chỉ một booking claim thành công; 409 QUOTE_ALREADY_USED cho yêu cầu khác.
- Inventory REST không hoạt động trước khi tạo booking → 503; không tạo booking thiếu snapshot; claim idempotency được giải quyết/retry theo contract, không treo vô hạn.
- Quote hết hạn trong lúc đợi message/khóa → RoomHoldRejected/QUOTE_EXPIRED; không tự lấy giá khác.
- Search còn phòng nhưng đối thủ đã hold → booking nhận 202 ban đầu rồi FAILED/ROOM_UNAVAILABLE; không hứa HTTP 409 đồng bộ cho mọi người thua.
- Cancel/Release đến trước Hold → intent CLOSED, hold cũ bị từ chối. RoomHeld đến sau quyết định đóng luồng phải được release, không chuyển về AWAITING_PAYMENT.
- Timeout bước 15 giây → đóng intent/reconcile; chưa rõ thì CANCELLING/MANUAL_REVIEW, không giả đã nhả.

Hậu điều kiện: một booking/quote; tối đa một active reservation cho cùng room/stay. Mọi thay đổi Saga có outbox bền và lịch sử bước.

## UC-06 — Chuẩn bị QR và thanh toán thành công

Actor: Customer, SePay. Tiền điều kiện: AWAITING_PAYMENT và hold còn hiệu lực. Liên quan FR-BK-04–05, FR-PY-01–06.

1. Customer nhấn Thanh toán, gửi POST pay với key.
2. Booking serialize với cancel, chuyển PAYMENT_PROCESSING và phát PreparePayment cùng attemptId/amount/deadline đã chốt.
3. Payment lưu attempt/mã duy nhất, tạo hướng dẫn QR và phát PaymentReady; chưa có khoản thu.
4. Customer quét QR/chuyển khoản đúng nội dung và số tiền trên SePay Test Mode.
5. SePay gọi Gateway → Payment webhook. Payment verify API Key, normalize, lưu receipt và cấp allocation cho attempt trong local transaction.
6. Payment phát PaymentSucceeded một lần; Booking chuyển CONFIRMING và gửi ConfirmReservation.
7. Inventory xác nhận HELD còn hạn → CONFIRMED; kết quả tới Booking → CONFIRMED/Saga COMPLETED.
8. UI đọc trạng thái cuối; lưu mã booking và snapshot cho khách.

Nhánh lỗi:

- Double click pay/key mới → không tạo attempt thứ hai vì unique bookingId; trả existing status/attempt theo contract.
- Deadline đã hết khi PreparePayment được xử lý → không phát hướng dẫn mới; báo PaymentPreparationRejected, Booking đóng hold.
- Gateway/client mất response → gọi GET/retry cùng key, không tạo ý định mới.
- Token hết hạn trong lúc khách chuyển khoản → yêu cầu đăng nhập/refresh khi xem lại; webhook không phụ thuộc JWT Customer và vẫn ghi nhận tiền.
- PaymentReady đến muộn sau booking đóng → không mở nút chuyển khoản; Payment đóng attempt cho luồng nghiệp vụ nhưng vẫn tiếp nhận tiền muộn.

Hậu điều kiện: một receipt allocation, một payment-success effect, một reservation confirmed. Việc bấm “Tôi đã chuyển khoản” chỉ đọc/yêu cầu reconcile, không có endpoint client đặt PAID.

## UC-07 — Thanh toán decline sau khi giữ phòng

Actor: test runner/Admin test profile, Booking, Inventory, Payment. Tiền điều kiện: hold đã commit HELD; chưa có receipt thật. Liên quan FR-BK-06, FR-PY-12, NFR-03.

1. Test runner arm test adapter cho attemptId ổn định được Booking tạo trước, kết quả decline xác định; không dùng cấu hình do Customer gửi.
2. Booking gửi PreparePayment theo luồng bình thường.
3. Payment test adapter lưu kết quả decline và phát PaymentDeclined có nguồn test rõ ràng; không gọi provider thu tiền.
4. Booking lưu COMPENSATING và ReleaseReservation outbox.
5. Inventory chuyển HELD→RELEASED và intent CLOSED; trả ReservationClosed.
6. ClosePaymentAttempt/PaymentAttemptClosed xác nhận đóng hướng dẫn. Khi cả tài nguyên và hướng dẫn đã đóng, Booking CANCELLED/reason PAYMENT_DECLINED, Saga COMPENSATED.
7. Booking mới cùng room/stay có thể được cấp hold ngay, không đợi TTL.

Nhánh lỗi: Inventory đang tắt → Saga giữ COMPENSATING; phục hồi thì release đúng một lần. Duplicate decline/release không lặp tác dụng. Nếu có receipt thật phát hiện sau đó, mở late-payment recovery riêng, không bỏ tiền vì test đã kết thúc.

Bằng chứng: sequence, thời điểm hold/decline/release, reservation DB cuối, Saga timeline và booking thứ hai giữ được phòng. Không gọi đây là “SePay từ chối do khách thiếu số dư”.

## UC-08 — Hủy trước thanh toán và hết hạn hold

Actor: Customer hoặc Inventory expiry worker. Liên quan FR-BK-08, FR-IV-08–09, BR-06–10/36–40.

Luồng Customer hủy:

1. Customer gọi cancel với key tại PENDING_HOLD/AWAITING_PAYMENT.
2. Booking serialize, chuyển CANCELLING và gửi ReleaseReservation đóng intent/hold.
3. Inventory trả ReservationClosed gồm RELEASED/EXPIRED/ALREADY_CLOSED, hoặc kết quả guard nếu đã CONFIRMED.
4. Booking gửi ClosePaymentAttempt theo attemptId cố định; Payment lưu CLOSED tombstone kể cả prepare chưa đến và trả PaymentAttemptClosed. Khi tài nguyên không active và hướng dẫn đã đóng, Booking CANCELLED, Saga COMPENSATED.

Luồng hết hạn:

1. Worker Inventory quét hold quá hạn theo đồng hồ DB dưới khóa và commit EXPIRED + event.
2. Booking nhận ReservationExpired, đóng luồng và gửi ClosePaymentAttempt. Close đến trước Prepare vẫn chặn QR mới; nếu đã có allocation thì giữ monetary truth và tiếp tục đối soát/hoàn tiền theo closed proof.
3. Không có receipt thì không gọi refund, không sinh PaymentDeclined giả.

Nhánh lỗi: pay thắng cancel → cancel 409 INVALID_STATE; cancel thắng → pay 409. Confirm thắng release/expire → reconcile thành CONFIRMED nếu đúng receipt, không refund hoặc release nhầm. Worker tắt thì confirm vẫn chặn hold quá hạn; hold mới phải đóng hold cũ trong transaction của chính Inventory.

## UC-09 — Tiền đến muộn hoặc confirm không thể hoàn tất

Actor: SePay, Booking/Payment/Inventory. Liên quan FR-BK-07/11, BR-29–35, NFR-05/07.

1. Payment lưu khoản thu đúng code/amount. Thời gian DB tại transaction nhận diện quyết định còn trong payment window; bankTransactionAt không kéo dài hold. Khoản thu có thể tới sau deadline hoặc sau booking CANCELLED.
2. Nếu booking còn nhánh hợp lệ, Booking yêu cầu confirm. Nếu booking đã đóng, tuyệt đối không gửi confirm mới.
3. Khi trạng thái reservation chưa rõ, Booking tra/lặp confirm hoặc close intent theo operation đã lưu; không suy ra từ HTTP timeout.
4. Inventory trả kết quả có thẩm quyền: CONFIRMED → tiếp tục happy path; EXPIRED/RELEASED/CLOSED → nhánh refund.
5. Booking bảo đảm không có hold có thể được confirm nữa rồi gửi RefundReceipt(receiptId, compensationKey), chuyển REFUND_PENDING.
6. Payment xác định API UUID và tạo refund intent/key bền, gọi API sandbox.
7. Pending/unknown → tiếp tục tra cứu; succeeded → phát RefundSucceeded. Khi tài nguyên và payment instructions đã đóng, Booking kết thúc CANCELLED với refund SUCCEEDED.

Nhánh lỗi:

- Chưa map được API UUID → ID_MAPPING_REVIEW, không lấy reference/webhook ID thay thế để gọi refund.
- Refund timeout → UNKNOWN, giữ key; failed/rejected/unsupported → Admin review, không thông báo “đã hoàn”.
- Receipt hợp lệ tới sau Saga terminal → mở recovery workflow gắn booking/receipt; không cần xóa hoặc reset Saga cũ.
- Khoản thu tới trước TTL nhưng xử lý sau khi phòng đã được cấp lại → hoàn tiền, không đẩy người giữ mới ra.

Hậu điều kiện: không vừa refund nhầm vừa giữ booking confirmed; không hồi sinh phòng; khoản thu có disposition và tiến độ xử lý tài chính rõ.

## UC-10 — Webhook trùng, API backfill và nhiều khoản thu cùng mã

Actor: SePay, reconciliation worker. Liên quan FR-PY-03–08, BR-23–28/35.

1. Webhook retry cùng provider webhook ID → đọc verdict đã lưu, không thêm allocation/outbox hiệu lực.
2. API đối soát đọc đủ trang và lọc theo account ID đã cấu hình, thời gian/cursor; không bỏ trang hoặc suy ra từ response rỗng.
3. API UUID và webhook ID được gắn cùng canonical receipt khi có bằng chứng đủ: bank/account/date/type/amount/code/reference và alias một-một không mơ hồ.
4. Mapping không chắc → review; không ghi thêm payment success/refund để “đoán cho xong”.
5. Receipt mới khác ID cùng code sau khi đã có allocation → EXTRA_PAYMENT, tạo review case và ReceiptReviewOpened cho Booking khi biết owner; không cấp thêm phòng hoặc tự khởi tạo refund.

Hai transaction cùng referenceCode vẫn có thể khác nhau; reference không có unique constraint toàn cục. Với hai khoản thiếu tiền, không cộng lại thành paid trong MVP. Một khoản đúng đến sau khoản sai vẫn có thể trả cho attempt đang chờ nếu reservation còn hợp lệ; receipt sai vẫn là review case riêng.

Booking đã CONFIRMED giữ nguyên trạng thái đặt phòng khi có extra receipt/review; vấn đề tài chính bổ sung hiển thị riêng và do Admin review từng receipt chưa allocate. Không hạ booking confirmed thành CANCELLED chỉ để giải quyết khoản thu thừa.

## UC-11 — Admin xử lý khoản thu cần hỗ trợ

Actor: Admin. Liên quan FR-PY-11, FR-BK-12, BR-26–27/31–35/43.

1. Admin mở review case, xem dữ liệu đã che, lý do, mapping và receipt liên quan.
2. Yêu cầu reconcile theo receipt/attempt; hệ thống không cho nhập raw provider token hoặc tùy chọn host URL.
3. Nếu xác minh được receipt chưa allocate và có API UUID rõ, Admin có thể yêu cầu **hoàn toàn bộ receipt** với reason/key; không được gán receipt cho booking khác.
4. Payment khóa receipt, kiểm tra chưa allocate, API UUID rõ, khoản tiền còn có thể hoàn và operation đang có, rồi ghi refund intent/job. Không release phòng liên quan; receipt thừa của booking CONFIRMED hoàn độc lập với khoản tiền đã allocate.
5. Theo dõi kết quả API; đóng review sau bằng chứng phù hợp. Pending không phải hoàn xong.

Nhánh lỗi: receipt đã dùng để xác nhận booking → endpoint refund review từ chối; booking business cancellation không được lách qua Admin refund P0. API mapping mơ hồ → giữ review. Refund chưa rõ không cho tạo operation mới. FAILED/REJECTED không được tạo key/ý định mới trong P0; giữ review để xử lý hỗ trợ. PENDING/UNKNOWN chỉ được lookup/retry cùng key.

## UC-12 — Phục hồi Saga, message và service sau lỗi

Actor: workers/Admin. Liên quan FR-BK-10–12, NFR-02/04/19–23.

1. Service restart đọc trạng thái DB/outbox còn pending; broker redeliver message chưa ACK.
2. Consumer đọc inbox và operation result; duplicate không lặp nghiệp vụ nhưng bảo đảm result outbox hiện có vẫn được relay.
3. Saga worker claim bước đến hạn theo lease/version, tra participant khi kết quả chưa rõ, ghi bước mới + outbox trong transaction.
4. Retry tạm thời hữu hạn; payload lỗi/schema không hỗ trợ đưa DLQ/quarantine có reason.
5. Admin yêu cầu recovery bằng endpoint có reason/key; hệ thống chỉ phát lại bước còn hợp lệ, không sửa state trực tiếp.

Nhánh lỗi: release đến trước hold, result confirm đến sau timeout, publisher chết sau confirm broker nhưng trước mark sent, consumer commit rồi chết trước ACK, refund đã được nhận nhưng response mất. Từng ca phải có test riêng; không dựa vào thứ tự message hoặc sleep cố định để kết luận.

## UC-13 — Đọc trạng thái và quan sát hệ thống

Actor: Customer/Admin theo quyền. Liên quan FR-UI-03–08, FR-BK-09/12, NFR-19–24.

Customer xem booking snapshot, state, reason, allowedActions và trạng thái payment/refund của mình. Admin xem lịch toàn cơ sở, Saga step/age/lastError, queue retry/DLQ metadata, receipt/refund review. Mọi view là read; GET không tạo hold/payment/refund.

UI phải thể hiện “đang xử lý”, “chưa xác định”, “đang hoàn” rõ ràng. Nếu upstream chưa có dữ liệu payment, response/UI thể hiện chưa sẵn sàng, không suy ra khách chưa chuyển tiền. Làm mới trang đọc lại server, không lấy state cache frontend làm sự thật.

## UC-14 — Xem hồ sơ và đổi mật khẩu

1. Khách đăng nhập rồi mở Hồ sơ của tôi. Identity trả tên, email và vai trò từ phiên đang dùng.
2. Khách nhập mật khẩu hiện tại và nhập lại mật khẩu mới. Mật khẩu hiện tại sai trả CURRENT_PASSWORD_INVALID và khách có thể sửa rồi gửi lại.
3. Đổi thành công thu hồi mọi phiên của tài khoản. Web đưa khách đến màn đăng nhập. Các thiết bị khác dùng mật khẩu mới để đăng nhập lại.

## UC-15 — Quản lý tài khoản khách

1. Admin mở Khách hàng, tìm theo tên/email, lọc theo trạng thái, thêm tài khoản Customer hoặc sửa tên/email.
2. Admin chọn Khóa và nhập lý do. Identity yêu cầu Booking quyết định dựa trên các đơn có hiệu lực. Nếu có đơn đang hoạt động, Admin có thể mở đơn được trả về.
3. Nếu khóa thành công, khách không thể đăng nhập hoặc tạo đơn. Admin có thể mở khóa kèm lý do. Tài khoản đã mở khóa cần đăng nhập lại. Nếu chờ kết quả đồng bộ, Admin gửi lại cùng thao tác.

## UC-16 — Xem doanh thu

1. Admin chọn hôm nay, tuần này, tháng này hoặc khoảng tùy chỉnh, rồi chọn gộp theo ngày, tuần hoặc tháng.
2. Web hiển thị tiền thu gộp, khoản hoàn đã duyệt, khoản đã hoàn và doanh thu ròng. Booking gán đơn đã xác nhận về ngày tạo đơn ở Việt Nam.
3. Sau khi hủy hoàn tất, tiền hoàn đã duyệt được trừ ở ngày đặt gốc. Khi nhận kết quả hoàn thành công, Booking cập nhật chỉ số tiền đã hoàn.
