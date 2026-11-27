# Tiêu chí nghiệm thu và ma trận truy vết

**Đây là kế hoạch kiểm thử, chưa có ca nào được đánh dấu PASS cho ứng dụng.** Evidence SePay spike chỉ áp dụng phần provider/handler đã thử; không thay kiểm thử 4 service thật. Nguồn yêu cầu: [SRS](SRS.md), hành vi chi tiết: [USE_CASES](USE_CASES.md).

## 1. Điều kiện và cách ghi kết quả

- Mỗi ca có ID, phiên bản source/contract, ngày chạy, cấu hình, input, quan sát DB/service và kết quả PASS/FAIL/BLOCKED/NOT_RUN.
- Không ghi PASS dựa vào log “success” nếu không đối chiếu invariant/trạng thái cuối.
- Test DB/broker dùng môi trường cô lập, migrations thật và volume khi thử restart; không chạm dữ liệu sandbox cũ mặc định.
- Không chạy load hàng loạt vào SePay. Dùng adapter test cho khối lượng lớn, vài giao dịch sandbox cho kiểm chứng tích hợp.
- Các ngưỡng thời gian có ý nghĩa khi phụ thuộc đã phục hồi/sẵn sàng và profile tải ghi rõ.
- Test tiền đều sandbox; reset/cleanup không mặc định xóa tài khoản/giao dịch provider.

## 2. Các ca nghiệm thu chức năng và tính đúng đắn

| ID | Given / When | Then cần quan sát | Truy vết |
| --- | --- | --- | --- |
| AT-01 | Guest đăng ký email mới rồi login | Một Customer, mật khẩu hash, access token/refresh session đúng; không lộ secret | FR-AU-01–03; UC-01 |
| AT-02 | Client gửi role Admin; email trùng hoặc sai credentials | Không nâng quyền; conflict/401 đúng contract, không tạo user dư | FR-AU-01/06; UC-01 |
| AT-03 | Refresh token một lần rồi reuse/refresh đồng thời | Rotation đúng, hạn family không kéo dài quá 7 ngày; reuse/logout revoke family hiện tại, các login khác vẫn độc lập | FR-AU-04; NFR-13 |
| AT-04 | Logout rồi dùng lại refresh; dùng access token chưa hết hạn | Refresh bị từ chối; access token còn hiệu lực đúng giới hạn đã công bố | FR-AU-05; UC-01 |
| AT-05 | Token sai signature/issuer/audience/exp; token service sai scope | 401/403 ở backend sở hữu, kể cả bỏ qua Gateway trong test nội bộ | FR-AU-07/08; NFR-11/16 |
| AT-06 | Customer A đọc booking/payment B; Customer gọi API quản trị cơ sở/phòng/giá | 404/403 đúng policy; không lộ dữ liệu B hoặc cho Customer quyền Admin | FR-BK-09; FR-IV-03/04; BR-42 |
| AT-07 | Search stay hợp lệ và malformed, guestCount quá capacity | Kết quả đúng; range không hợp lệ bị chặn; GET không tạo tài nguyên | FR-IV-01/02; BR-02/11 |
| AT-08 | Admin sửa hồ sơ cơ sở, tạo room, trùng code hoặc sửa version cũ | Chỉ một profile, code unique/version guard đúng; không lost update, không tạo thêm cơ sở | FR-IV-03/04; UC-03 |
| AT-09 | Giá base/override cho 3 đêm; thay giá sau cấp quote | Breakdown/tổng đúng, quote cũ giữ giá; override mới áp dụng quote mới | BR-13–16; FR-IV-05/06 |
| AT-10 | Batch giá có ngày/input lỗi hoặc xóa override | Atomic batch; không ghi một phần; xóa về basePrice | FR-IV-05; UC-03 |
| AT-11 | Quote hết hạn/khác owner/đã dùng | Không cấp hold bằng quote sai; một quote không tạo hai booking | BR-15–18; FR-BK-01 |
| AT-12 | Happy path qua Gateway→Booking→Inventory→Payment→SePay sandbox | Một hold, một allocation, một success effect, reservation/booking CONFIRMED; HTTP/webhook/audit liên kết được | FR-BK-01–05; FR-PY-01–06; UC-05/06 |
| AT-13 | Room HELD, test adapter decline xác định | Release trước TTL, booking CANCELLED, Saga COMPENSATED, phòng cấp lại được, không refund khi chưa thu | SRC-03; FR-BK-06; NFR-03; UC-07 |
| AT-14 | 100 principal tranh cùng room/stay, 2 Inventory instances, 20 vòng | Mỗi vòng đúng 1 hold; những booking khác có kết quả nghiệp vụ; query DB không có active overlap | BR-03–05; NFR-01 |
| AT-15 | Range trùng hẳn/chứa nhau/giao một phần cùng phòng | Không cùng có hiệu lực; không dựa khóa RAM | BR-03/04; FR-IV-07 |
| AT-16 | Range giáp ngày `[10,12)` và `[12,14)` | Cả hai giữ được, không tính checkout thành đêm chiếm phòng | BR-03; FR-IV-07 |
| AT-17 | Hai room khác nhau cùng ngày; cùng room hai range không overlap | Đều cấp được nếu không có blocker; không global lock hoặc giữ DB lock suốt TTL | BR-01/03; NFR-01 |
| AT-18 | Concurrent create cùng key/cùng payload | Một booking/quote claim, một reservation intent; replay response đúng | FR-BK-01/02; UC-05 |
| AT-19 | Cùng key khác payload; cùng quote với key khác | 409 đúng reason; không tạo tác dụng thứ hai hoặc dùng nhầm response | BR-17; FR-BK-01 |
| AT-20 | Pay double click/key mới; retry sau mất response | Một attempt/code; cùng key replay response ban đầu, key mới khi processing trả cùng attemptId; state khác trả 409; pay không tạo khoản thu | BR-20/21; FR-BK-04; FR-PY-01 |
| AT-21 | Pay và cancel tranh nhau | Booking DB chọn một nhánh hợp lệ; không vừa mở payment vừa báo cancel hoàn tất | BR-36/37; UC-08 |
| AT-22 | Cancel trong PENDING_HOLD; Release giao trước Hold | Reservation/payment intents CLOSED; Hold/Prepare muộn bị chặn; không chiếm lại phòng hoặc cấp QR; có kết quả đóng bền | BR-09; FR-BK-08 |
| AT-23 | Không chuyển tiền, hết TTL; worker bình thường | EXPIRED, phòng cấp lại được mục tiêu ≤5 giây; không tự PaymentDeclined/refund | BR-06/07/28/39; NFR-06 |
| AT-24 | Worker expiry dừng; confirm đúng/sau biên TTL | Không confirm quá hạn dù row status chưa đổi; hold mới đóng row hết hạn an toàn | BR-07/10; NFR-05 |
| AT-25 | Confirm và expire/release đồng thời, chạy nhiều vòng có barrier | Một kết quả có thẩm quyền; không vừa refund vừa reservation confirmed | BR-07/40; UC-08/09 |
| AT-26 | Tiền đúng đến sau booking hết hạn/hủy, phòng có thể đã cấp lại | Không hồi sinh phòng; refund workflow đúng receipt; pending hiển thị rõ | BR-29/30; FR-BK-07/11; UC-09 |
| AT-27 | Confirm đã commit nhưng result đến chậm/timeout | Reconcile ra confirmed, không refund nhầm hoặc gọi generic release confirmed | BR-40; FR-BK-05/07 |
| AT-28 | Sai amount: thiếu/thừa; hai khoản thiếu cùng code | Lưu từng receipt review, không tự PAID/ghép tiền; full refund review có guard | BR-26; FR-PY-04/11; UC-10/11 |
| AT-29 | Receipt không code hoặc code lạ | UNMATCHED, không regex/gán nhầm; không auto-allocate theo amount/time | BR-24/27; FR-PY-04 |
| AT-30 | Tiền ra, sai bank/account | Lưu disposition phù hợp, webhook verdict false; không cấp payment success | BR-23/34; FR-PY-04 |
| AT-31 | Replay cùng webhook ID, kể cả sau restart | Cùng verdict/disposition gốc; DUPLICATE là kết quả delivery, không overwrite receipt; một allocation/outbox effect | FR-PY-05/06; UC-10 |
| AT-32 | API backfill trước/sau webhook; API pagination >1 trang | Đọc đủ, mapping nguồn đúng, không allocate/refund hai lần | BR-35; FR-PY-07/08 |
| AT-33 | Hai transaction khác ID cùng bank reference | Được giữ là hai receipt; không có global unique reference loại bỏ khoản thu thật | BR-25/35; UC-10 |
| AT-34 | Mapping API/webhook thiếu/mơ hồ | Review; không đoán API UUID hoặc tạo refund kép | BR-31/35; FR-PY-08 |
| AT-35 | Hai khoản đúng khác UUID cùng code, kể cả đồng thời | Một allocation/success; extra receipt mở review, không tự refund hoặc cấp phòng thứ hai | BR-25; FR-PY-05; UC-10 |
| AT-36 | Refund receipt đã xác minh; replay cùng key; hai yêu cầu hoàn cùng receipt đồng thời | Một intent giữ hạn mức từ INTENT_STORED, cùng operation/refund_id; UNKNOWN không nhả hạn mức; chỉ succeeded báo hoàn xong | BR-31/32; FR-PY-09/10; UC-09 |
| AT-37 | Refund API đã nhận nhưng drop response; Payment restart | UNKNOWN/pending giữ key bền, lookup/retry không tạo hoàn mới | NFR-07; FR-PY-09/10 |
| AT-38 | Refund failed/rejected hoặc lỗi unsupported/not available | Review, lưu code; P0 không tạo ý định/key mới sau FAILED/REJECTED, không REFUNDED giả | BR-33; UC-09/11 |
| AT-39 | Admin yêu cầu refund receipt đang allocated cho confirmed booking | Receipt allocated bị từ chối; extra receipt chưa allocate đủ điều kiện được hoàn riêng mà booking vẫn confirmed; không release phòng | BR-40/43; UC-11 |
| AT-40 | Archive room có hold/confirmed tương lai; PATCH active/status; tắt acceptingBookings | Archive 409 khi còn blocker, PATCH không bypass; profile ngừng nhận mới chặn quote/hold mới nhưng confirm hold hợp lệ vẫn được; profile không archive/create/delete | BR-12/41; FR-IV-03/11 |
| AT-40a | Admin tắt rồi bật lại phòng | Phòng ẩn khỏi danh sách khách khi tắt, xuất hiện lại khi bật, giữ nguyên ID và giá. Request bật lại có Idempotency-Key và If-Match. Gửi lại cùng key trả kết quả cũ | BR-41 |
| AT-41 | Booking confirmed nhận extra receipt/review | Booking vẫn CONFIRMED; financial issue/recovery tách riêng, không nhả phòng | BR-25/30/40; UC-10 |

## 3. Các ca chịu lỗi và hợp đồng

| ID | Gây lỗi | Then cần quan sát | Truy vết |
| --- | --- | --- | --- |
| AT-42 | Broker dừng ngay sau local domain commit | Outbox còn pending; broker lên thì relay; không mất bước | NFR-04; FR-BK-02 |
| AT-43 | Publisher được confirm nhưng chết trước mark sent | Delivery có thể trùng, business effect vẫn một | NFR-02; message contract |
| AT-44 | Consumer commit rồi chết trước ACK | Redelivery đọc inbox/operation result, không lặp tác dụng | NFR-02; UC-12 |
| AT-45 | Booking chết khi chờ hold/payment/confirm/refund | Khôi phục state/operationId từ DB, không dựa RAM; tiếp tục đúng nhánh | FR-BK-10; UC-12 |
| AT-46 | Inventory tắt khi đang release compensation | Saga chưa COMPENSATED; khôi phục release đúng một lần | FR-BK-06/10; UC-07/12 |
| AT-47 | Message thiếu field/sai version/producer không có quyền | Quarantine/DLQ hoặc reject theo policy, không hot-loop và không đổi domain | NFR-16/22; messages |
| AT-48 | Retry lỗi tạm hết budget; Admin replay cùng operationKey | Không vô hạn; có reason/audit; chỉ thực thi bước còn hợp lệ | FR-BK-12; BR-43 |
| AT-49 | Gateway timeout sau khi upstream đã nhận POST | Gateway không retry mutation; client GET/retry key cũ không lặp | FR-GW-02/05 |
| AT-50 | Webhook đi qua Gateway, missing/wrong API Key, raw body/header | Auth đúng tới Payment; bad auth 401; lỗi không bị wrap; admin/internal không public | FR-GW-06; FR-PY-03/06 |
| AT-51 | Thêm optional field message v1 rồi chạy consumer cũ | Consumer vẫn đọc được; semantic/type breaking phải version mới | NFR-22 |
| AT-52 | Đổi SePay adapter bằng test adapter theo port | Rules Booking/Inventory không đổi; tests invariant vẫn pass | NFR-21; ADR |

## 4. UI, bảo mật, quan sát và vận hành

| ID | Kiểm tra | Tiêu chí |
| --- | --- | --- |
| AT-53 | UI search→quote→booking→QR→status→history | Đủ FR-UI-01–06, có loading/empty/error, refresh/relogin không mất sự thật server |
| AT-54 | UI Admin quản lý cơ sở/phòng/giá/lịch và operations | FR-UI-07/08; Customer không vào API quản trị; không có chọn/tạo nhiều cơ sở; Admin recovery cần reason |
| AT-55 | Secret thiếu, credential sai, log grep theo fixture secret | Fail closed; không lộ secret trong response/log/event/source; kiểm tra NFR-14/18 |
| AT-56 | Refresh/logout CSRF và CORS, X-User-Id giả, memo có HTML | Request bị chặn/escape đúng; không dùng header giả làm principal |
| AT-57 | Audit và correlation qua HTTP/broker | Theo được một booking đến hold/payment/refund; audit đủ actor/action/resource/time/reason/result |
| AT-58 | Clean checkout + local secrets + Compose/migrations/seed | Mọi backend/hạ tầng ready, role DB riêng; không có cross-DB query; không cần dữ liệu máy tác giả |
| AT-59 | Hai instances Inventory; Gateway/routing upstream lỗi | Service DNS/config đúng; failure không biến thành 200; health/readiness có nghĩa |
| AT-60 | Test/demo profile boundaries | Fault injection chỉ test network/profile; không public; SePay token chỉ sandbox trong demo |
| AT-61 | Availability load theo NFR-08 | Lưu p50/p95/p99, throughput, technical/business errors và invariant cuối; ghi PASS/FAIL theo số đo thật |
| AT-62 | Async latency theo NFR-09 và mutation NFR-10 | Phạm vi đo đúng; không tính thời gian khách/bank thành thời gian app; giữ rate limit 1.800 read/phút/IP khi đo 20 RPS; ghi profile, không đổi mục tiêu để che fail |
| AT-63 | Khởi động lại PostgreSQL/RabbitMQ với volume bền | Phục hồi trong phạm vi một máy; không tuyên bố HA hoặc chịu mất disk |
| AT-64 | Hồ sơ và đổi mật khẩu | Customer thấy hồ sơ của mình. Mật khẩu cũ sai trả lỗi. Sau khi đổi thành công, access token và refresh cookie cũ đều bị từ chối, mật khẩu mới đăng nhập được. |
| AT-65 | Admin quản lý khách và khóa đồng thời với tạo đơn | Tìm, lọc và sửa đúng Customer. Chặn khóa khi có đơn đang hoạt động. Nếu khóa thắng khi chạy đồng thời, không tạo đơn mới. Mở khóa không làm token cũ hợp lệ lại. |
| AT-66 | Thống kê doanh thu theo ngày tạo đơn | Tổng theo ngày, tuần và tháng bằng nhau trên cùng khoảng. Đơn chưa xác nhận không tính. Hủy xong trừ tiền hoàn được duyệt vào kỳ gốc; hoàn thành công không trừ lần hai. |

## 5. Truy vết yêu cầu

| Nhóm yêu cầu | Use case | Acceptance chính |
| --- | --- | --- |
| FR-GW-01–06 | UC-01/06/12/13 | AT-05/49/50/56/59 |
| FR-AU-01–10 | UC-01/14/15 | AT-01–06/55/56/64/65 |
| FR-IV-01–06/11 | UC-02/03/04 | AT-07–11/40 |
| FR-IV-07–10 | UC-05/07/08/09 | AT-12–17/22–27/46 |
| FR-BK-01–12 | UC-05–09/12/13 | AT-12–27/41–49/57 |
| FR-PY-01–12 | UC-06/07/09/10/11 | AT-12/13/20/26–39/50/52/60 |
| FR-UI-01–08 | UC-01–06/08/11/13 | AT-53/54/56 |
| Thống kê doanh thu | UC-16 | AT-66 |
| NFR-01–07 | UC-05–12 | AT-13–17/23–27/36–48 |
| NFR-08–10 | UC-02/06 | AT-61/62 |
| NFR-11–18 | UC-01/03/06/11 | AT-01–06/39/50/55/56/60 |
| NFR-19–24 | UC-12/13 | AT-51–54/57–59/63 |

Mỗi BR được bao phủ bởi các ca trong bảng 2; khi thay BR phải xác định lại ca tương ứng, không chỉ sửa văn bản. Đây là ma trận phạm vi, không phải báo cáo test đã chạy.

## 6. Gói minh chứng nghiệm thu

1. Sequence success và decline→release, late receipt→refund, timeout/recovery.
2. Query kiểm tra không overlap active, số operation/allocation/refund effects và trạng thái cuối.
3. Timeline có correlationId, sagaId, command/result và commit/ACK fault point.
4. Báo cáo các ca trên với evidence path; ca chưa đạt có giải thích và giới hạn công khai.
5. Báo cáo benchmark gồm môi trường, script/inputs/raw results và đối chiếu mục tiêu.
6. Hướng dẫn chạy sạch, migration và luồng tạo tài khoản Admin, Customer.

## 7. Phương pháp kiểm thử

Các ca được phân nhóm theo giá/quote, cạnh tranh tài nguyên, Saga, tài chính/phục hồi, bảo mật và hiệu năng. Mỗi nhóm phải ghi bằng chứng phù hợp với ranh giới xử lý được kiểm tra.

Tests unit chỉ kiểm tra rule/state machine. Ràng buộc PostgreSQL, lock, RabbitMQ ACK/confirm và restart phải dùng integration thật. Fault trước/sau commit cần barrier/hook có kiểm soát; sleep đơn thuần không đủ chứng minh đã chạm điểm lỗi.
