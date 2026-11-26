# Hợp đồng command/result và Saga — v1

**Đặc tả thiết kế 0.3.** Message v1 được kiểm tra qua schema và consumer ứng dụng. Ràng buộc theo [SRS](../requirements/SRS.md), state machine ở mục 7. Schema thực thi thuộc từng service: [Booking](../../apps/booking/src/contracts/events), [Inventory](../../apps/inventory/src/contracts/events), [Payment](../../apps/payment/src/contracts/events).

## 1. Envelope

| Field | Bắt buộc | Ý nghĩa |
| --- | --- | --- |
| messageId | Có | UUID của message delivery identity; giữ khi relay retry cùng outbox record |
| type | Có | Tên command/result có `.v1` |
| schemaVersion | Có | 1; thống nhất với type, khác nhau → reject schema |
| producer | Có | Service phát; quyền thực tế do credential/broker policy, không tin chuỗi tự khai |
| occurredAt | Có | RFC 3339 UTC của sự kiện/intent được commit |
| correlationId | Có | sagaId hoặc recoveryWorkflowId; có bookingId trong payload khi đã biết |
| causationId | Có khi có nguyên nhân | messageId/HTTP request identity kích hoạt; không phải random mới làm mất chuỗi |
| operationKey | Có | Khóa ý định nghiệp vụ; replay có messageId mới vẫn cùng key |
| deadline | Command cần hạn | Không bắt đầu Hold/Prepare/Confirm quá hạn; không dùng để bỏ Refund/Release bắt buộc |
| payload | Có | Schema riêng, tiền chuỗi nguyên, date/ID đúng quy ước |
| traceparent | Tùy chọn | Trace context hợp lệ; không dùng làm authorization |

Ví dụ HoldRoom:

```json
{
  "messageId": "<uuid>",
  "type": "HoldRoom.v1",
  "schemaVersion": 1,
  "producer": "booking",
  "occurredAt": "2026-11-18T10:00:00Z",
  "correlationId": "<saga-uuid>",
  "causationId": "<request-uuid>",
  "operationKey": "hold:<reservation-uuid>",
  "deadline": "2026-11-18T10:00:15Z",
  "payload": {
    "bookingId": "<uuid>",
    "reservationId": "<uuid>",
    "quoteId": "<uuid>",
    "roomId": "<uuid>",
    "ownerId": "<uuid>"
  }
}
```

Đây là ví dụ schema, không phải payload đã chạy. `ownerId` chỉ có giá trị khi tới từ producer được cho phép và đã kiểm tra với quote; không dùng field tùy ý làm bằng chứng danh tính.

## 2. Commands

| Type | Producer → consumer | Payload bắt buộc | Key / guard |
| --- | --- | --- | --- |
| HoldRoom.v1 | Booking → Inventory | bookingId, reservationId, quoteId, roomId, ownerId | `hold:reservationId`; fingerprint quote/room/owner; deadline bước và quote đều còn hạn |
| ConfirmReservation.v1 | Booking → Inventory | bookingId, reservationId, roomId, attemptId, receiptId, amount, currency | `confirm:reservationId`; HELD còn hạn, payment proof do Booking được phép gửi; snapshot amount khớp |
| ReleaseReservation.v1 | Booking → Inventory | bookingId, reservationId, roomId, quoteId, reason | `release:reservationId`; đóng intent kể cả chưa Hold; không release CONFIRMED P0 |
| PreparePayment.v1 | Booking → Payment | bookingId, attemptId, ownerId, amount, currency, reservationId, holdExpiresAt | `prepare:attemptId`; một attempt/booking, deadline không vượt hold |
| ClosePaymentAttempt.v1 | Booking → Payment | bookingId, attemptId, reason | `close:attemptId`; lưu CLOSED tombstone kể cả Prepare chưa đến, ngừng cấp QR mới; không xóa khoản thu/mã đã cấp |
| RefundReceipt.v1 | Booking recovery → Payment | bookingId, recoveryWorkflowId, receiptId, compensationKey, amount, currency, reason, reservationClosedProof | `refund:compensationKey`; receipt đã xác minh; reservationClosedProof có nguồn/ID/version/observedAt của kết quả Inventory lưu tại Booking, kèm command; Payment kiểm tra command được phép/IDs và refund limit |

Admin review/refund/reconcile qua application use case Payment chỉ hoàn receipt tiền vào chưa allocate đã xác minh, không cần đóng reservation của booking confirmed liên quan. Booking chỉ gửi RefundReceipt cho nhánh đặt phòng thất bại có closed proof. Cả hai có cùng local guard, không cần giả danh Booking publish command. Không cho Customer phát command hoặc chọn adapter/outcome qua payload public.

PreparePayment bị bỏ qua do deadline hết vẫn phải phát PaymentPreparationRejected có thẩm quyền. Close/Prepare dùng cùng khóa attempt intent; Booking biết attemptId từ lúc tạo booking nên đóng được kể cả chưa có attempt. Saga bù trừ chỉ kết thúc khi tài nguyên và hướng dẫn đã đóng; một allocation phát hiện trong kết quả đóng phải được đối soát/bù trừ đúng nhánh.

RefundReceipt P0 hoàn toàn bộ receipt được chỉ định, amount phải khớp khoản cần hoàn đã xác minh; không hoàn tổng booking bằng một request nếu có nhiều receipt. Provider key bền do Payment lưu theo compensation intent, không tạo random mỗi retry.

Payment khóa canonical receipt khi tạo intent, unique compensationKey và giữ hạn mức ngay từ INTENT_STORED qua SUBMITTING/PENDING/UNKNOWN đến SUCCEEDED. Chỉ FAILED/REJECTED có kết luận cuối mới nhả hạn mức; P0 không tạo intent mới sau trạng thái cuối đó. Confirm đã xử lý thành công vẫn replay kết quả cũ sau deadline; kiểm tra deadline chỉ áp dụng cho lần thực hiện mới. Release/Close/Refund không bị bỏ vì deadline booking cũ đã hết.

## 3. Results và domain notifications

| Type | Producer → consumer | Payload quan trọng / cách xử lý |
| --- | --- | --- |
| RoomHeld.v1 | Inventory → Booking | bookingId, reservationId, quoteId, roomId, ownerId, stay, guestCount, snapshot, heldAt, expiresAt, reservationVersion; chỉ chuyển khi IDs/snapshot khớp |
| RoomHoldRejected.v1 | Inventory → Booking | IDs, reason: ROOM_UNAVAILABLE/QUOTE_EXPIRED/ROOM_INACTIVE/PROPERTY_NOT_ACCEPTING_BOOKINGS/CAPACITY_EXCEEDED/INTENT_CLOSED/QUOTE_ALREADY_USED; không cấp payment |
| ReservationConfirmed.v1 | Inventory → Booking | bookingId, reservationId, confirmedAt, reservationVersion; chỉ nguồn có thẩm quyền mới hoàn tất booking |
| ReservationConfirmationRejected.v1 | Inventory → Booking | IDs, currentStatus, intentStatus, reason, observedAt, version; phân biệt terminal rejection với unknown/lỗi mạng |
| ReservationClosed.v1 | Inventory → Booking | IDs, closure: RELEASED/EXPIRED/ALREADY_CLOSED/CLOSED_BEFORE_HOLD, version/observedAt; chứng minh không còn confirm hợp lệ |
| ReservationReleaseRejected.v1 | Inventory → Booking | IDs, currentStatus=CONFIRMED, reason=NOT_RELEASABLE_CONFIRMED; reconcile thay vì giả compensated |
| ReservationExpired.v1 | Inventory → Booking | bookingId/reservationId/roomId, expiresAt, expiredAt, version; không tạo decline giả |
| PaymentReady.v1 | Payment → Booking | bookingId, attemptId, state=AWAITING_TRANSFER, holdExpiresAt; UI đọc instruction từ Payment read API |
| PaymentPreparationRejected.v1 | Payment → Booking | bookingId, attemptId, reason=DEADLINE_EXPIRED/INVALID_SNAPSHOT/ATTEMPT_CLOSED; không nghĩa đã có bank decline |
| PaymentAttemptClosed.v1 | Payment → Booking | bookingId, attemptId, instructionsClosed=true, currentState, allocationId nếu có; đóng trước Prepare vẫn trả kết quả bền |
| PaymentSucceeded.v1 | Payment → Booking | bookingId, attemptId, receiptId, amount, currency, bankTransactionAt, observedAt, allocationId; một effect/attempt |
| PaymentDeclined.v1 | Payment test adapter → Booking | bookingId, attemptId, reason, source=TEST_ADAPTER, final=true; không dùng vì thiếu webhook/timeout |
| ReceiptRequiresRefund.v1 | Payment → Booking recovery | bookingId, attemptId, receiptId, reason=LATE_PAYMENT, amount/currency, mappingState; mở workflow riêng/receipt, không cấp thêm phòng |
| ReceiptReviewOpened.v1 | Payment → Booking projection | bookingId/attemptId nếu xác định được, reviewId, reason; reason gồm AMOUNT_MISMATCH/EXTRA_PAYMENT/UNMATCHED/ID_MAPPING_REVIEW; chưa rõ owner thì chỉ Payment Admin view, không đoán booking |
| RefundPending.v1 | Payment → Booking recovery | bookingId, receiptId, compensationKey, refundId nội bộ, state=PENDING/UNKNOWN; không kết thúc compensated |
| RefundSucceeded.v1 | Payment → Booking recovery | IDs/key/amount, succeededAt, providerRefundId; chỉ receipt/key tương ứng mới hoàn tất bước |
| RefundRequiresAttention.v1 | Payment → Booking recovery | IDs/key, terminal/unknown flag, safeReason; MANUAL_REVIEW, không tự đổi key |

SePay payment success chỉ nói khoản thu được nhận diện. Booking còn phải confirm Inventory. Receipt sai amount/unmatched chưa đủ điều kiện auto-refund thì phát review, không phát PaymentSucceeded.

## 4. Late receipt, duplicate và state guards

1. Attempt còn chờ, receipt đúng và chưa hết payment window → allocation + PaymentSucceeded một lần.
   REVIEW_REQUIRED do receipt sai trước đó vẫn nhận được receipt đúng mới nếu instructions chưa đóng và deadline còn hạn; receipt sai tiếp tục review riêng.
2. Receipt đúng nhưng attempt đã đóng/hết window → ghi receipt LATE_PAYMENT + ReceiptRequiresRefund; không cấp allocation mới để hồi sinh booking.
3. Attempt đã có allocation, receipt mới khác provider identity → EXTRA_PAYMENT; giữ receipt riêng, phát ReceiptReviewOpened khi biết booking, Admin review trước khi hoàn; không tự gửi ReceiptRequiresRefund hoặc success lần hai.
4. Booking đang WAIT_PAYMENT nhận PaymentSucceeded → confirm. Booking đã đóng nhận success muộn do message trễ → recovery, không confirm.
5. Booking CONFIRMED có receipt thừa/review → giữ state booking; financial issue/recovery tách riêng.
6. PaymentSucceeded trùng cùng allocation khi booking đã confirmed → no-op theo operation/result đã xử lý, không coi là receipt mới để refund.
7. Inventory result cũ có version thấp hơn state đã biết không được lùi state; nếu mâu thuẫn tài chính/tài nguyên thì authoritative query/review.
8. ClosePaymentAttempt sau allocation giữ RECEIVED và đặt instructionsClosed=true. Close trước Prepare lưu tombstone CLOSED; Prepare muộn trả PaymentPreparationRejected/ATTEMPT_CLOSED, không cấp QR. PaymentAttemptClosed xác nhận đóng hướng dẫn, không phải kết luận chưa từng nhận tiền.

Duplicate ở messageId và duplicate operation là hai lớp. Cùng operationKey mà payload khác → contract/security conflict, không trả success cũ cho ý định khác. Release-before-Hold phải được xử lý dù command Hold chưa có trong inbox.

## 5. Topology và delivery policy

| Thành phần | Thiết kế |
| --- | --- |
| Exchange commands | `booking.commands.v1`, durable, routing theo target/command |
| Exchange results | `booking.results.v1`, durable, routing theo producer/result |
| Queue Inventory | `inventory.commands.v1`, các consumer instance cạnh tranh cùng queue |
| Queue Payment | `payment.commands.v1`, các consumer instance cạnh tranh cùng queue |
| Queue Booking | `booking.results.v1`, xử lý Saga/result/recovery bằng transaction/version guard |
| Retry / DLQ | Queue theo consumer với delay/budget hữu hạn và metadata reason; không hot-loop |

Tên queue/exchange ở bảng trên là tên hợp đồng của thiết kế; cấu hình broker phải khớp. Mỗi service có credential riêng và quyền trong cùng vhost booking chỉ publish/consume đúng route cần thiết. Field producer không thay thế broker identity; test publisher không có quyền giả payment-result trên demo profile.

Message persistent + durable queue/exchange và volume được cấu hình; không suy ra exactly-once hoặc chống mất disk. Với publisher confirms cần xử lý cả unroutable/return trước mark sent.

## 6. Atomicity và điểm lỗi cần thử

| Điểm | Transaction / xử lý |
| --- | --- |
| Booking nhận HTTP | Idempotency record + booking/Saga/step + command outbox cùng transaction sau khi đã có trusted quote |
| Inventory consume | Inbox + intent/reservation + result outbox cùng transaction, ACK sau commit |
| Payment prepare | Inbox + attempt/code + PaymentReady/Rejected outbox cùng transaction; không gọi provider giữ transaction |
| Payment webhook | Provider event identity/alias + receipt/allocation/verdict + result outbox cùng transaction |
| Refund worker | Intent/key đã bền → HTTP ngoài DB transaction → lưu result/refund state + outbox trong transaction khác |
| Result consume | Inbox + Saga version/steps + next outbox cùng transaction |

Relay chết sau publish trước mark sent có thể phát trùng. Consumer chết sau commit trước ACK có thể nhận trùng. Refund timeout sau provider commit có thể chưa biết kết quả. Cả ba đều là kịch bản thiết kế bắt buộc, không “vá” bằng việc tắt retry hoặc chọn key mới.

## 7. Deadline, retry và versioning

Hold step deadline 15 giây, quote lifetime 2 phút, reservation lifetime 10 phút là ba khái niệm khác nhau. Command hết deadline không được bắt đầu cấp tài nguyên/QR mới; Release/Refund recovery không được bỏ chỉ vì deadline của booking cũ đã hết.

Retry lỗi kỹ thuật: xử lý lần đầu + 3 retry sau 1s/3s/10s, sau đó attention/DLQ theo loại lỗi. Result nghiệp vụ bị từ chối không retry như lỗi mạng. Mỗi lần replay giữ operation key và fingerprints; result outbox cũ có thể relay lại an toàn.

Field mới optional ở v1 phải có test consumer cũ. Đổi nghĩa tiền, ID namespace, bắt buộc field mới hoặc đổi transition semantics → version mới; hỗ trợ song song trong giai đoạn chuyển, không sửa payload v1 im lặng.

## 8. Contract tests

Validate mọi example theo schema; producer/consumer tests cho required/optional/unknown fields; version reject; same key khác payload; error/result semantics; consumer cũ với optional field mới; broker permissions; duplicate/out-of-order; deadline/TTL boundary; body tiền/date/source IDs; tất cả negative finance verdicts.

Không đặt token/credential/password/raw Customer memo trong envelope. Correlation/causation dùng để quan sát, không phải giấy phép đọc dữ liệu.

## 9. Hủy reservation đã xác nhận

| Message | Hướng | Nội dung |
| --- | --- | --- |
| `CancelConfirmedReservation.v1` | Booking → Inventory | Booking, phòng, reservation, ID yêu cầu hủy và phiên bản đã xác nhận |
| `ConfirmedReservationCancelled.v1` | Inventory → Booking | ID yêu cầu hủy, phiên bản sau khi giải phóng và thời điểm quan sát |
| `ConfirmedReservationCancellationRejected.v1` | Inventory → Booking | ID yêu cầu hủy và lý do kết quả không khớp |
| `RefundCancelledBooking.v1` | Booking → Payment | ID hủy, receipt gốc, tỷ lệ 80% hoặc 100%, số tiền đã chốt, khóa chống trùng và bằng chứng Inventory đã giải phóng |

Inventory khóa phòng và kiểm tra reservation đã xác nhận đúng phiên bản. Booking chỉ gửi hoàn tiền sau kết quả giải phóng. Payment kiểm tra khoản thu đã gán cho chính booking/reservation, mức hoàn, số tiền và khóa trước khi tạo lệnh. Kết quả hoàn sử dụng `RefundPending`, `RefundSucceeded` và `RefundRequiresAttention` với cùng khóa. Hủy 0% kết thúc sau khi giải phóng.
