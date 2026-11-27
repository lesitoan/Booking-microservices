# Hợp đồng HTTP — v1

**Đặc tả thiết kế 0.3.** [OpenAPI thực thi](../../apps/api-gateway/docs/openapi.json) đi cùng mã backend. Nghiệp vụ theo [SRS](../requirements/SRS.md). Contract này quy định route, quyền và semantics HTTP; schema thực thi phải khớp đặc tả, không suy ra trực tiếp từ ORM entity.

OpenAPI ở Gateway chỉ mô tả API công khai. HTTP nội bộ thuộc spec của từng service: [Identity](../../apps/identity/docs/openapi.json), [Inventory](../../apps/inventory/docs/openapi.json), [Booking](../../apps/booking/docs/openapi.json), [Payment](../../apps/payment/docs/openapi.json).

## 1. Quy ước chung

- Public base `/api/v1` qua Gateway; internal base `/internal/v1` không public; webhook `/webhooks/sepay` là contract provider riêng.
- JSON UTF-8, UUID cho ID nội bộ; date `YYYY-MM-DD`, instant RFC 3339 UTC. VND là chuỗi nguyên, currency cố định `VND`.
- User auth: `Authorization: Bearer <access-token>`; service nhận request kiểm tra JWT/role/owner và xác nhận phiên người dùng với Identity trước khi xử lý. Provider auth: header API Key riêng, không dùng JWT Customer.
- Success JSON: `{ "data": ..., "meta": { "correlationId": "..." } }`; list thêm `page,pageSize,total` trong meta. Không áp envelope này cho webhook, JWKS, image hoặc health.
- Error JSON: `{ "error": { "code": "...", "message": "...", "details": [] }, "correlationId": "..." }`; không stack trace/SQL/provider secret.
- `X-Correlation-Id` chấp nhận UUID hợp lệ hoặc server cấp mới; business actor không lấy từ `X-User-*`.
- Body field ngoài schema bị reject 422 ở mutation quan trọng; client không gửi customerId/amount/status hoặc chọn cơ sở khác để vượt server truth.
- Resource không tồn tại hoặc không thuộc owner → 404; role không có khả năng gọi endpoint → 403.
- GET không tạo hold/payment/refund hoặc tự chạy reconcile gây tác dụng ghi nghiệp vụ.

### 1.1. Idempotency và version

Idempotency-Key bắt buộc cho POST create-booking/pay/cancel, POST tạo/tắt/bật phòng và mọi Admin recovery/refund/reconcile. Key là UUID, tối đa 128 ký tự, không chứa PII. POST quote không yêu cầu/không xử lý Idempotency-Key trong v1: mỗi request hợp lệ có thể tạo quote mới, không cấp phòng. Client gửi trường/header không được hỗ trợ phải được tài liệu OpenAPI mô tả rõ; không dùng quote request làm reservation.

Scope `(actorId, operationName, resourceId nếu có, key)`; hash canonical validated payload. Claim unique ở DB, không chỉ cache memory. Cùng key/cùng payload đã hoàn tất → replay response HTTP/body ban đầu; client GET statusUrl để đọc state mới. Cùng key/khác payload → 409 IDEMPOTENCY_CONFLICT. Claim đang xử lý → 409 REQUEST_IN_PROGRESS và Retry-After 1 giây; claim lease/recovery tránh treo sau crash.

Không cache lỗi trước commit như quote dependency 503 thành thất bại vĩnh viễn; rollback/giải quyết claim để cùng key retry an toàn. Nếu domain commit đã xảy ra, lưu response hoặc khôi phục response từ operation bền; không tạo domain record lần nữa.

PATCH/PUT/DELETE cập nhật catalog và POST archive/restore gửi header If-Match chứa version hiện tại, ví dụ `"7"`. Thiếu header trả 428 PRECONDITION_REQUIRED; version mismatch trả 409 VERSION_CONFLICT. Không dùng Idempotency-Key thay optimistic concurrency khi hai phiên thực sự sửa cùng tài nguyên.

### 1.2. HTTP status

| Status | Ý nghĩa |
| --- | --- |
| 200 | Read/update/replay có kết quả theo contract; không mặc định booking thành công |
| 201 | Tạo resource đồng bộ thành công; webhook nhận/lưu hợp lệ theo verdict riêng |
| 202 | Đã nhận workflow/job bất đồng bộ; phải đọc status, chưa phải kết quả cuối |
| 401 / 403 / 404 | Không xác thực / không có quyền endpoint / resource không thấy hoặc không sở hữu |
| 409 | State/conflict/idempotency/version/availability rejection đồng bộ |
| 413 / 422 / 428 / 429 | Body quá lớn / dữ liệu sai / thiếu If-Match / rate limit |
| 502 / 503 / 504 | Upstream không kết nối / phụ thuộc chưa sẵn sàng / timeout; không chứng minh mutation chưa commit |

## 2. Identity

| Method + path | Auth | Input / output chính |
| --- | --- | --- |
| POST `/auth/register` | Public | email, displayName, password → 201 user Customer; không tự login |
| POST `/auth/login` | Public | email, password → 200 accessToken, expiresIn, user; refresh cookie HttpOnly |
| POST `/auth/refresh` | Refresh cookie + Origin/CSRF policy | Không userId/role từ body → 200 accessToken mới, rotate cookie |
| POST `/auth/logout` | Refresh cookie + Origin/CSRF policy | Revoke refresh-token family của phiên login hiện tại, giữ phiên khác, 200 loggedOut; clear cookie |
| GET `/auth/me` | User | Hồ sơ id/email/displayName/role và xác nhận access token còn hiệu lực |
| POST `/auth/password` | User | `{currentPassword,newPassword}` → 200 `{changed:true}`, thu hồi tất cả phiên access/refresh và xóa refresh cookie |
| GET `/auth/.well-known/jwks.json` | Public read | Chỉ public keys; chuẩn response JWKS, không bọc envelope |

Refresh cookie có Path=/api/v1/auth, HttpOnly, SameSite=Strict và Secure khi HTTPS. Refresh/logout kiểm tra exact Origin allowlist và từ chối Origin thiếu/sai ở browser flow. Mỗi login tạo một token family; rotation giữ nguyên hạn tối đa 7 ngày từ login. Reuse/logout revoke toàn family đó, không revoke các login khác. Không đưa refresh token vào response body hoặc query string. Đổi mật khẩu kiểm tra mật khẩu hiện tại, yêu cầu mật khẩu khác từ 10 đến 128 ký tự, rồi tăng session version và revoke các refresh family trong cùng transaction. Khóa tài khoản thành công cũng thu hồi mọi phiên.

Internal Identity: POST `/internal/v1/identity/service-tokens`, client credential được allowlist, audience/scopes bị giới hạn theo client. Không phải endpoint login user hoặc triển khai đầy đủ OAuth/OIDC. Không cho Gateway chuyển route này từ Internet.

## 3. Inventory/Catalog public

| Method + path | Auth | Input / output chính |
| --- | --- | --- |
| GET `/property` | Public | Hồ sơ cơ sở duy nhất: tên, địa chỉ, thành phố, mô tả, ảnh, timezone, acceptingBookings; không pagination |
| GET `/rooms` | Public | checkIn/checkOut, guestCount, page/pageSize → rooms của cơ sở và availabilityCheckedAt nếu lọc ngày; không city/propertyId |
| GET `/rooms/{roomId}` | Public | Room active, capacity, basePrice, amenities/images; thuộc cơ sở duy nhất |
| GET `/availability-calendar` | Public | fromDate/toDate, roomId (tùy chọn), page/pageSize → snapshot trạng thái theo đêm, tối đa 42 đêm và 20 phòng/trang; không có PII |
| POST `/quotes` | Customer | roomId, checkIn, checkOut, guestCount → 201 quote snapshot; không xử lý Idempotency-Key |

### Lịch công khai

Khoảng nửa mở [fromDate,toDate), ngày trả phòng không chiếm thêm đêm. Response data gồm fromDate/toDate, timezone, today, observedAt, acceptingBookings và rooms. Mỗi room chỉ có roomId/code/capacity và days[{date,status}], với status AVAILABLE, HELD hoặc BOOKED. meta gồm page/pageSize/total/correlationId. Chỉ phòng active; hold đã hết hạn và reservation đã nhả không tính bận. Đây là snapshot tham khảo, không phải hold hoặc bảo đảm availability. Không trả bookingId, reservationId, tên khách hay số tiền; đọc riêng database Inventory, không gọi DB Booking. Lịch Admin bên dưới vẫn giữ quyền Admin và reference theo contract.

Quote response tối thiểu:

```json
{
  "data": {
    "quoteId": "<uuid>",
    "roomId": "<uuid>",
    "roomCode": "AN-101",
    "checkIn": "2026-12-20",
    "checkOut": "2026-12-23",
    "guestCount": 2,
    "nights": 3,
    "nightlyPrices": [
      { "date": "2026-12-20", "amount": "500000" },
      { "date": "2026-12-21", "amount": "700000" },
      { "date": "2026-12-22", "amount": "700000" }
    ],
    "totalAmount": "1900000",
    "currency": "VND",
    "expiresAt": "2026-11-18T10:02:00Z",
    "availabilityGuaranteed": false
  },
  "meta": { "correlationId": "<uuid>" }
}
```

Ví dụ mô tả schema, không phải quote thật hay deadline đang còn hiệu lực.

### 3.1. Admin quản lý cơ sở và phòng

| Method + path | Auth | Semantics |
| --- | --- | --- |
| GET `/admin/property` | Admin | Hồ sơ cơ sở duy nhất kèm version |
| PATCH `/admin/property` | Admin + version | Sửa metadata/acceptingBookings; timezone demo cố định; không tạo/xóa hồ sơ hoặc chọn chủ sở hữu |
| GET `/admin/rooms` | Admin | List phòng toàn cơ sở, gồm archived khi yêu cầu, pagination |
| GET `/admin/rooms/{id}` | Admin | Chi tiết phòng kể cả archived, kèm room version và giá cơ sở |
| POST `/admin/rooms` | Admin + key | Tạo phòng, room code unique toàn hệ thống; không nhận propertyId |
| PATCH `/admin/rooms/{id}` | Admin + version | Sửa metadata/capacity/basePrice theo policy |
| POST `/admin/rooms/{id}/archive` | Admin + key/version | Tắt phòng theo BR-41, giữ dữ liệu phòng |
| POST `/admin/rooms/{id}/restore` | Admin + key/version | Bật lại phòng, giữ nguyên mã phòng, giá và lịch sử đặt |
| GET `/admin/rooms/{id}/prices` | Admin | fromDate/toDate → base + daily overrides |
| PUT `/admin/rooms/{id}/prices` | Admin + version | fromDate, toDate, amount → replace override trong range, atomic, ≤90 ngày |
| DELETE `/admin/rooms/{id}/prices` | Admin + version | fromDate/toDate query → remove overrides trong range, atomic |
| GET `/admin/rooms/{id}/calendar` | Admin | fromDate/toDate ≤90 ngày → reservation range/status/reference tối thiểu |

Các mutation sửa phòng, chỉnh giá, tắt và bật phòng dùng If-Match của room version. Khi thay đổi dữ liệu, API trả version mới. Hồ sơ cơ sở dùng profile version riêng. POST tạo phòng bắt buộc Idempotency-Key.

PATCH phòng chỉ sửa code, mô tả, capacity, basePrice, amenities và imageUrls. Phòng mới có `active=true`. Endpoint archive kiểm tra các lượt giữ và đặt theo BR-41 trước khi đặt `active=false`. Endpoint restore đặt `active=true`. Điều kiện nhận đặt mới của cơ sở vẫn áp dụng sau khi bật lại phòng.

Không có endpoint liệt kê/tạo/xóa nhiều cơ sở. `acceptingBookings=false` chỉ chặn quote/hold mới, vẫn cho confirm hold hợp lệ đã cấp; hồ sơ public vẫn đọc được để hiển thị thông báo ngừng nhận đặt mới.

Metadata giới hạn: name 1–120, description≤2.000, city 1–100, address≤255, room code 1–30; imageUrls≤5 HTTPS URL, amenities≤20 mục. Backend không fetch URL ảnh tùy ý. Pagination/response không trả hash, raw provider payload hoặc Customer PII không cần thiết.

## 4. Booking

| Method + path | Auth | Input / output chính |
| --- | --- | --- |
| POST `/bookings` | Customer + key | `{quoteId}` → 202 bookingId, PENDING_HOLD, statusUrl |
| GET `/bookings` | Customer | List của mình; filter state/page, snapshot tóm tắt |
| GET `/bookings/{id}` | Owner Customer / Admin read | Snapshot, state/reason, hold deadline, attemptId, financial summary, allowedActions, version |
| POST `/bookings/{id}/pay` | Owner Customer + key | Body rỗng → 202 attemptId/statusUrl; cùng key replay response gốc. Key mới khi đang PAYMENT_PROCESSING trả cùng attemptId, state không cho pay trả 409 |
| POST `/bookings/{id}/cancel` | Owner Customer + key | Optional reason≤255 → 202 CANCELLING/statusUrl nếu hợp lệ |

Booking response không đọc chéo DB. Summary payment/refund tại Booking là projection từ result, có updatedAt; cần chi tiết receipt thì gọi API Payment theo quyền. Thiếu projection không được suy ra chưa có tiền.

Create response ví dụ:

```json
{
  "data": {
    "bookingId": "<uuid>",
    "state": "PENDING_HOLD",
    "statusUrl": "/api/v1/bookings/<uuid>"
  },
  "meta": { "correlationId": "<uuid>" }
}
```

Booking `allowedActions`: VIEW, PAY, CANCEL, VIEW_PAYMENT, CREATE_NEW_BOOKING. Backend kiểm tra lại trạng thái khi nhận mutation. Hủy đơn đã xác nhận dùng các route vận hành lưu trú bên dưới.

## 5. Payment read và webhook

| Method + path | Auth | Semantics |
| --- | --- | --- |
| GET `/payments/{attemptId}` | Owner Customer / Admin | attempt state, bookingId, amount/currency, transfer instruction nếu có, deadline, refund/review summary đã che |
| POST `/payments/{attemptId}/check` | Owner Customer + key | 202 reconcile job hoặc trạng thái job đang có; cooldown 30 giây/attempt; không trực tiếp xác nhận PAID |
| POST `/webhooks/sepay` | Provider API Key | Raw schema provider → 200/201 `{success:boolean}` theo verdict; không public JSON envelope |

Instruction có bank display name, account number cần chuyển, expected amount, paymentCode, deadline và QR representation/URL an toàn do Payment tạo. QR/data được cấp chỉ cho owner/Admin, không chứa API token. UI hiển thị QR theo dữ liệu adapter được xác minh lúc triển khai; không tự ghép bank BIN từ giá trị client.

### 5.1. Verdict webhook

| Tình huống | Response |
| --- | --- |
| Auth thiếu/sai | 401, không coi là delivery hợp lệ |
| JSON không parse được / JSON sai schema | 400 / 422 tương ứng; diagnostic an toàn, không tạo payment |
| Chưa lưu được do DB/lỗi tạm | 503; cho phép provider retry |
| Receipt đúng được allocate cho attempt | 201 `{ "success": true }`; nghĩa khoản thu được nhận diện, chưa có nghĩa Inventory đã confirm |
| Wrong bank/account, outgoing, unknown code, sai amount, extra, late không allocate, mapping review | 201 `{ "success": false }`; lưu review/disposition phù hợp |
| Delivery ID lặp | Trả verdict đã lưu cho chính delivery gốc; không đổi theo booking state hiện tại |

Payment xét state và thời gian DB tại transaction nhận diện so với holdExpiresAt để phân loại late; bankTransactionAt chỉ dùng đối soát/audit, không kéo dài hạn; khi late receipt không allocate, vẫn gửi tín hiệu recovery theo [MESSAGES](MESSAGES.md). Nếu receipt đã allocate nhưng Inventory sau đó từ chối confirm, original webhook verdict không bị đổi ngược; Booking xử lý refund riêng. Không dùng success webhook để cam kết “đã có phòng”.

## 6. Admin operations

Các mutation trong mục Admin operations này ghi audit actor/reason/operation/result, yêu cầu Idempotency-Key và reason. Mutation catalog ở mục 3.1 dùng If-Match/Idempotency-Key theo từng route, không bắt buộc reason cho mọi chỉnh sửa metadata. Không nhận arbitrary provider host/SQL/message payload để replay.

| Method + path | Service | Output / guard |
| --- | --- | --- |
| GET `/admin/sagas` | Booking | State/age/lastError/bookingId, pagination |
| GET `/admin/sagas/{id}` | Booking | Timeline steps/command/result IDs, deadline, recovery history |
| POST `/admin/sagas/{id}/recover` | Booking | `{expectedVersion, reason}` → 202 recovery command đúng bước hiện tại |
| GET `/admin/payments/reviews` | Payment | Review cases, disposition, tuổi case, dữ liệu đã che |
| GET `/admin/payments/receipts/{id}` | Payment | Receipt/aliases/refund status được phép; raw payload không trả mặc định |
| GET `/admin/payments/refunds` | Payment | Refund state/age/provider code không chứa credential |
| GET `/admin/payments/refunds/{id}` | Payment | Chi tiết hoàn tiền. `bankAccountId` và `providerRefundId` dùng làm `ba_xid` và `refund_id` khi tra cứu trên SePay. Giá trị có thể là `null`. |
| POST `/admin/payments/reconcile` | Payment | `{attemptId? hoặc receiptId?, reason}` → 202 job; chỉ scope cấu hình hệ thống |
| POST `/admin/payments/receipts/{id}/refund` | Payment | Full-refund review receipt chưa allocate, API UUID rõ, reason/key; 409 nếu allocated/unknown active operation |
| POST `/admin/payments/refunds/{id}/retry` | Payment | UNKNOWN/PENDING → lookup/same key; FAILED/REJECTED → 409 REFUND_REQUIRES_REVIEW trong P0, không tạo key/ý định mới |

Booking compensation và Admin refund review dùng chung Payment guard/limit. Receipt allocated chỉ hoàn qua Booking thất bại có closed proof; Admin endpoint chỉ nhận receipt tiền vào chưa allocate và mapping rõ. Receipt thừa của một booking confirmed có thể được Admin hoàn mà không đổi booking hoặc release phòng. Không tạo lệnh hoàn mới sau trạng thái cuối FAILED/REJECTED trong P0; chuyển hỗ trợ ngoài luồng tự động.

### 6.1. Quản lý tài khoản khách

| Method + path | Input / output chính |
| --- | --- |
| GET `/admin/users` | Lọc theo `q` (tên hoặc email) và `state`, phân trang bằng `page/pageSize` |
| POST `/admin/users` | `{email,displayName,password}` → 201 tài khoản Customer |
| GET `/admin/users/{id}` | Hồ sơ khách gồm id, email, displayName, accountState, createdAt |
| PATCH `/admin/users/{id}` | Cập nhật một hoặc hai trường `email`, `displayName` |
| POST `/admin/users/{id}/lock` | `{reason}` → 200 `LOCKED` hoặc 409 `ACTIVE_BOOKING_EXISTS` kèm `error.details[{bookingId,state}]` |
| POST `/admin/users/{id}/unlock` | `{reason}` → 200 `ACTIVE` |

Các route yêu cầu Admin và chỉ thao tác trên Customer. Tài khoản có trạng thái `ACTIVE`, `LOCKING`, `LOCKED` hoặc `UNLOCKING`. Khi gặp `ACCOUNT_CHANGE_PENDING`, thử lại cùng thao tác để Identity xác nhận kết quả đồng bộ với Booking.

### 6.2. Thống kê doanh thu theo ngày tạo đơn

`GET /admin/statistics/revenue?fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD&groupBy=day|week|month` yêu cầu Admin. Khoảng gồm cả hai ngày, tối đa 366 ngày. Tuần bắt đầu thứ Hai theo giờ Việt Nam.

Response gồm khoảng ngày, múi giờ, tiền tệ, `totals` và `periods[]` theo `periodStart`. Đơn đã được xác nhận đóng góp `grossAmount` vào ngày tạo đơn. Khi đơn đã hủy, tiền hoàn đã duyệt vào `refundDueAmount`, còn `refundedAmount` chỉ tính các khoản đã hoàn thành công. `netAmount = grossAmount - refundDueAmount`. Các số tiền VND là chuỗi số nguyên. Các kỳ rỗng trả giá trị 0.

## 7. Hợp đồng HTTP nội bộ

| Method + internal path | Caller / scope | Output |
| --- | --- | --- |
| GET `/inventory/quotes/{id}` | Booking, quote:read + trusted actor context | Immutable quote; owner/stay/amount/deadline |
| GET `/inventory/reservations/{id}` | Booking, reservation:read | Status, intent closed proof, room/stay, expiresAt, version |
| GET `/payment/attempts/{id}` | Booking, payment:read | State, receipt allocation, deadline, review/refund summary |
| GET `/payment/receipts/{id}` | Booking recovery, receipt:read | Receipt status/amount/disposition, refundable mapping readiness; không token |
| POST `/identity/service-tokens` | Allowlisted service client | Token audience/scopes giới hạn |
| PUT `/booking/account-gates/{ownerId}` | Identity, JWT audience Booking và scope `booking:account-gate` | `{version,blocked}` → kết quả chặn và booking cản trở nếu có. Gửi lại cùng phiên bản trả kết quả đã lưu. |

Reservation query trả được intent CLOSED cùng reservation=null khi Release đến trước Hold. Không tìm thấy cả intent và reservation trả 404; 404 hoặc một read trạng thái HELD không phải closed proof. Muốn ngăn confirm muộn phải dùng ReleaseReservation và nhận kết quả đóng có thẩm quyền.

Các path đầy đủ có prefix `/internal/v1`. Context actor trong query đọc quote không được tin chỉ vì có header; caller phải là Booking có scope phù hợp, đối chiếu Customer principal đã được Booking xác thực. Không route internal qua Gateway.

Hold/Confirm/Release/PreparePayment/RefundReceipt không có REST mutation nội bộ trong MVP; dùng message contract duy nhất để tránh hai đường trạng thái không đồng nhất.

## 8. Error codes theo nhóm

| Nhóm | Code tiêu biểu |
| --- | --- |
| Input | VALIDATION_ERROR, INVALID_STAY, INVALID_GUEST_COUNT, INVALID_MONEY, PAYLOAD_TOO_LARGE |
| Auth | INVALID_CREDENTIALS, UNAUTHENTICATED, TOKEN_INVALID, FORBIDDEN, NOT_FOUND, SESSION_REVOKED |
| Catalog/quote | ROOM_UNAVAILABLE, QUOTE_EXPIRED, QUOTE_ALREADY_USED, ROOM_INACTIVE, PROPERTY_NOT_ACCEPTING_BOOKINGS, CAPACITY_EXCEEDED, ACTIVE_RESERVATIONS_EXIST, ROOM_CODE_EXISTS |
| Lifecycle | INVALID_STATE, HOLD_EXPIRED, RESERVATION_NOT_RELEASABLE, VERSION_CONFLICT, PRECONDITION_REQUIRED |
| Idempotency | IDEMPOTENCY_KEY_REQUIRED, IDEMPOTENCY_CONFLICT, REQUEST_IN_PROGRESS |
| Finance | RECEIPT_NOT_REFUNDABLE, RECEIPT_MAPPING_REQUIRED, REFUND_IN_PROGRESS, REFUND_REQUIRES_REVIEW |
| Dependency | DEPENDENCY_UNAVAILABLE, DEPENDENCY_TIMEOUT, RATE_LIMITED |

Async business reject xuất hiện ở booking reason/Saga result, không retroactively đổi HTTP 202 đã trả. Provider error_code được lưu ở Payment, chỉ đưa thông tin an toàn và ngữ nghĩa phù hợp ra client.

## 9. Health và giới hạn hợp đồng

Mỗi app cung cấp `/health/live`, `/health/ready` phục vụ vận hành, không dùng cho business logic, không lộ connection string. Gateway có health riêng; không chuyển route tùy ý tới health nội bộ từ public.

OpenAPI v1 sau khi triển khai phải có security, request/response schema, examples, status/error, idempotency semantics và pagination; test schema và backwards compatibility trước khi đổi. Hợp đồng SePay được adapter xử lý riêng theo tài liệu provider, không tự đổi payload provider thành public v1.

## Hủy đơn đã xác nhận và vận hành lưu trú

| Route | Quyền | Dữ liệu chính |
| --- | --- | --- |
| `POST /bookings/{id}/cancellations` | Customer sở hữu đơn | `expectedRefundPercent` là 80 hoặc 100, `reason` tùy chọn |
| `GET /admin/bookings` | Admin | `view` là `ARRIVING_TODAY`, `IN_HOUSE`, `DEPARTING_TODAY` hoặc `CANCELLATION_REQUESTS`. Có phân trang. |
| `POST /admin/bookings/{id}/cancellations/{cancellationId}/decision` | Admin | `decision` là `APPROVE` hoặc `REJECT`. Khi từ chối cần lý do. |
| `POST /admin/bookings/{id}/cancel` | Admin | `refundPercent` là 0 hoặc 100 và có `reason` |
| `POST /admin/bookings/{id}/check-in` | Admin | Body `{code}` gồm mã nhận phòng 7 ký tự do khách cung cấp, ghi giờ nhận phòng thực tế |
| `POST /admin/bookings/{id}/check-out` | Admin | Body rỗng, ghi giờ thực tế khi trả phòng |

Các route trên nằm dưới `/api/v1`. POST yêu cầu `Idempotency-Key`. `GET /bookings/{id}` trả giờ dự kiến, giờ thực tế, mã phòng trong snapshot (có thể thiếu ở đơn cũ), mã nhận phòng khi khách được phép xem, yêu cầu hủy gần nhất và các thao tác hợp lệ. Booking trả `CANCELLATION_TERMS_CHANGED` nếu tỷ lệ khách xác nhận đã thay đổi và `CANCELLATION_WINDOW_CLOSED` nếu đã qua mốc tối thiểu 24 giờ. Chi tiết schema nằm trong Gateway OpenAPI.
