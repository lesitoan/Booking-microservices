# SRS — Nền tảng đặt phòng khách sạn / homestay

| Thuộc tính | Nội dung |
| --- | --- |
| Phiên bản | 0.3 — đặc tả thiết kế thống nhất |
| Ngày | 18/11/2026 |
| Trạng thái | Đặc tả mục tiêu; ứng dụng chưa triển khai, chưa có kết quả nghiệm thu |
| Stack | TypeScript/NestJS, React; API Gateway là ứng dụng riêng |
| Đối tượng đọc | Người đánh giá sản phẩm, kiến trúc sư, lập trình viên và người kiểm thử |

Tài liệu quy định **hành vi cần đạt** của ứng dụng. Các ngưỡng hiệu năng là mục tiêu nghiệm thu. Xem trạng thái triển khai và kiểm chứng trong [README dự án](../../README.md).

## Mục lục

1. Mục đích và căn cứ
2. Phạm vi và ưu tiên
3. Tác nhân, quyền và ranh giới dịch vụ
4. Thuật ngữ và quy ước dữ liệu
5. Quy tắc nghiệp vụ
6. Yêu cầu chức năng
7. Trạng thái và tính nhất quán
8. Yêu cầu giao diện và tích hợp
9. Yêu cầu phi chức năng
10. Dữ liệu, lưu trữ và audit
11. Ràng buộc triển khai và bàn giao
12. Giới hạn và rủi ro

Tài liệu bổ trợ: [Use cases](USE_CASES.md), [nghiệm thu](ACCEPTANCE.md), [kiến trúc](../architecture/ARCHITECTURE.md), [HTTP](../contracts/HTTP_API.md), [messages](../contracts/MESSAGES.md).

## 1. Mục đích và căn cứ

### 1.1. Bài toán

Hệ thống phục vụ **một cơ sở khách sạn/homestay duy nhất** có nhiều phòng. Khách chọn một phòng cụ thể và một khoảng ngày lưu trú. Nhiều khách có thể cùng nhìn thấy phòng trống và đồng thời gửi yêu cầu giữ chỗ. Hệ thống phải cấp tài nguyên đúng, giữ tạm trong thời hạn hữu hạn, tiếp nhận chuyển khoản, xác nhận đặt phòng hoặc bù trừ khi thanh toán/quy trình gặp lỗi.

Tính đúng đắn được đánh giá cả khi message gửi lặp, tiến trình chết, kết quả đến chậm và thông tin thanh toán chưa rõ. Một trang UI báo thành công hoặc một HTTP 200 chưa đủ chứng minh hệ thống nhất quán.

### 1.2. Căn cứ và mục tiêu đánh giá

| Mã căn cứ | Yêu cầu | Cách thể hiện trong dự án |
| --- | --- | --- |
| SRC-01 | Tối thiểu Identity/Auth, Inventory/Catalog, Order/Booking, Payment | 4 backend nghiệp vụ có ownership và DB riêng |
| SRC-02 | Cạnh tranh tài nguyên hữu hạn | Cùng phòng, khoảng ngày chồng lấn; thử nhiều request và 2 Inventory instances |
| SRC-03 | Payment lỗi sau khi Inventory đã trừ/giữ tài nguyên | Saga giải phóng reservation; có sequence diagram và trạng thái DB cuối |
| SRC-04 | Giao tiếp service bằng REST hoặc gRPC | REST cho truy vấn, RabbitMQ command/result cho workflow; không bắt buộc gRPC |
| SRC-05 | Booking theo date-range, giá mùa | Khoảng ngày nửa mở, giá từng đêm, báo giá bất biến |
| SRC-06 | Liên hệ hai môn KTPM/KTHDV | QA scenarios, C4, arc42, ADR, contracts, resilience, security và thực nghiệm |

SRC-01–05 mô tả bài toán giao dịch phân tán và booking; SRC-06 đối chiếu các nội dung KTPM/KTHDV trong tài liệu tham khảo. Ngưỡng flash-sale 500 RPS không thuộc yêu cầu hệ thống này; mục tiêu booking quy định tại mục 9.

### 1.3. Mục tiêu sản phẩm

- Khách thực hiện được tìm phòng → báo giá → giữ phòng → xem QR → chuyển khoản → nhận xác nhận.
- Admin quản lý thông tin cơ sở duy nhất, phòng, giá và lịch chiếm dụng.
- Admin theo dõi được các Saga lỗi, khoản thu cần đối soát và tiến độ hoàn tiền.
- Các ca kiểm thử tái lập chứng minh không cấp trùng, bù trừ đúng và phục hồi được.

## 2. Phạm vi và ưu tiên

### 2.1. P0 — phạm vi bắt buộc

| Nhóm | Phạm vi |
| --- | --- |
| Danh tính | Customer đăng ký, đăng nhập, xem hồ sơ và đổi mật khẩu. Admin quản lý tài khoản Customer. Backend kiểm tra phiên, role và quyền sở hữu. |
| Danh mục | Hồ sơ một cơ sở được seed, phòng cụ thể, sức chứa, tiện nghi đơn giản, URL ảnh; active/archive cho phòng |
| Giá | Giá cơ sở/đêm, giá ghi đè theo ngày, báo giá có chi tiết từng đêm và hạn dùng |
| Đặt phòng | Một phòng/một khoảng ngày/một khách đặt; giữ tạm; xem/hủy trong trạng thái cho phép |
| Đồng thời | Không overlap reservation có hiệu lực; TTL; tranh chấp hold/confirm/expire/cancel |
| Thanh toán | Toàn bộ giá trị bằng chuyển khoản SePay sandbox; QR, webhook, đối soát, theo dõi khoản thu |
| Bù trừ | Decline giả lập có kiểm soát → nhả phòng; tiền đến muộn/không thể confirm → hoàn tiền |
| Độ tin cậy | Saga lưu bền trong Booking, Outbox/Inbox, idempotency, retry hữu hạn, DLQ và phục hồi |
| Quan sát | Log có correlation ID, trạng thái Saga, lịch sử bước, lỗi gần nhất; Ops recovery có guard |
| Giao diện | Web Next.js App Router + React, Redux Toolkit; Có giao diện Customer và Admin, gồm quản lý tài khoản, vận hành lưu trú và thống kê doanh thu |
| Bàn giao | Khởi động local bằng Compose sau triển khai; migration/seed; test và hồ sơ kiến trúc |

### 2.2. P1 — mở rộng, không thuộc nghiệm thu P0

Email xác nhận, cập nhật UI bằng push, dashboard quan sát hạ tầng và tracing, VA động theo từng đơn; tìm kiếm nâng cao; triển khai Live sau khi xác minh điều kiện riêng.

### 2.3. Không làm trong MVP

Giỏ nhiều phòng, pool room-type tự phân phòng, quản lý nhiều cơ sở hoặc tài khoản đối tác/chủ cơ sở riêng, đặt cọc, thanh toán nhiều đợt, ghép nhiều khoản chuyển thiếu để đủ tiền, voucher/thuế/phí nhiều tầng, đổi phòng/đổi ngày, quản lý dọn phòng, OTA, chat/review, upload ảnh, đa tiền tệ, chia tiền cho đối tác, hệ thống kế toán hoặc hóa đơn điện tử.

Không xây provider simulator như một service thường trực và không có `provider_sim_db` trong demo chính. Giữ test adapter nhỏ để gây lỗi xác định; dữ liệu test adapter phải bền hoặc fixture tái lập nếu dùng để chứng minh phục hồi, không lấy Map RAM làm bằng chứng.

### 2.4. Mô hình vận hành

Ứng dụng đặt phòng trực tiếp cho **một cơ sở duy nhất**. Chỉ có hai role đăng nhập: **Customer** và **Admin**; Guest là người chưa đăng nhập. Admin quản lý toàn bộ phòng/giá và vận hành của cơ sở. Toàn bộ chuyển khoản demo đi vào **một tài khoản SePay sandbox của cơ sở**, credential nằm ở Payment, không cho Customer cấu hình.

Inventory có đúng một `property_profile` được seed để lưu tên, địa chỉ, thành phố, mô tả, ảnh, múi giờ và cờ `acceptingBookings`. Admin sửa hồ sơ này, không có danh sách/tạo thêm/chọn chủ sở hữu cơ sở. Mọi phòng thuộc ngầm định cơ sở đó; không cần `propertyId` trên API đặt phòng hoặc bộ lọc thành phố/cơ sở. Customer tìm phòng theo ngày và số khách.

## 3. Tác nhân, quyền và ranh giới dịch vụ

### 3.1. Tác nhân

| Tác nhân | Khả năng |
| --- | --- |
| Guest | Xem danh mục, tìm phòng, lịch trạng thái công khai không PII, đăng ký/đăng nhập |
| Customer | Quản lý mật khẩu, tạo quote/booking cho mình, xem QR và mã nhận phòng, gửi yêu cầu hủy khi đủ điều kiện và xem kết quả hoàn |
| Admin / Ops | Quản lý cơ sở, phòng, giá, lịch và khách hàng. Check-in/check-out, xử lý hủy đơn, theo dõi doanh thu và đối soát theo các thao tác được cấp quyền. |
| SePay | Gửi webhook có xác thực, cung cấp API giao dịch và refund sandbox |
| Worker / service identity | Thực thi command, expiry, đối soát và phục hồi theo quyền nội bộ |

Một tài khoản có một role trong MVP: Customer hoặc Admin. Admin được seed, không có public API tự nâng quyền. Dùng tài khoản Customer riêng nếu người quản trị muốn thử đặt phòng.

### 3.2. Ma trận phân quyền

| Hành động | Guest | Customer | Admin |
| --- | --- | --- | --- |
| Xem thông tin cơ sở/phòng active | Có | Có | Có |
| Tạo quote / booking | Không | Của mình | Không đặt hộ |
| Xem/hủy booking | Không | Của mình | Xem để hỗ trợ và hủy đơn chưa check-in theo mục 5.5 |
| Xem QR/payment | Không | Booking của mình | Có để điều tra |
| Sửa hồ sơ cơ sở/phòng/giá | Không | Không | Có theo validation và version guard |
| Xem trạng thái trống/giữ/đã đặt theo ngày (lịch công khai) | Có, không có thông tin khách/booking | Có, không có thông tin khách/booking | Có |
| Xem chi tiết reservation trên lịch quản trị | Không | Không | Toàn bộ phòng của cơ sở, dữ liệu cần thiết |
| Xem Saga/refund/reconcile | Không | Chỉ trạng thái booking của mình | Có theo endpoint và audit |
| Xem hồ sơ và đổi mật khẩu | Không | Của mình | Của mình qua API |
| Quản lý tài khoản Customer | Không | Không | Thêm, tìm, sửa, khóa/mở khóa |
| Xem thống kê doanh thu | Không | Không | Có |
| Gọi webhook | Không | Không | Không dùng quyền Admin để giả provider |

Webhook chỉ nhận credential provider hợp lệ; không dùng JWT người dùng để xác nhận chuyển khoản.

Truy cập ID của người khác trả 404 để không tiết lộ sự tồn tại; role không có khả năng gọi endpoint trả 403. Mọi service tự kiểm tra JWT/ownership; Gateway không thay thế kiểm tra này.

### 3.3. Service chịu trách nhiệm

| Ứng dụng | Sở hữu | Không chịu trách nhiệm |
| --- | --- | --- |
| API Gateway | Định tuyến public HTTP, giới hạn đầu vào, correlation ID, CORS, chính sách rate limit | Không DB nghiệp vụ, không Saga, không tự retry mutation |
| Identity | Tài khoản, hash mật khẩu, phiên refresh, phát/kiểm chứng token | Không quản lý phòng/giá/booking/receipt |
| Inventory/Catalog | Hồ sơ một cơ sở, room, giá, quote, reservation và đồng hồ TTL có thẩm quyền | Không thu/hoàn tiền, không quyết định booking toàn cục |
| Booking | Booking snapshot, quyền Customer, điều phối Saga và tiến độ compensation | Không tự trừ lịch phòng hoặc sửa ledger Payment |
| Payment | Attempt, mã chuyển khoản, receipt, webhook, đối soát và refund | Không tính giá mùa, không quyết định phòng còn trống |

Saga là module trong Booking, không có Saga service hay DB thứ năm. Các job chạy trong service sở hữu; chưa tách worker app riêng trong MVP.

## 4. Thuật ngữ và quy ước dữ liệu

| Thuật ngữ | Nghĩa |
| --- | --- |
| Property profile | Hồ sơ duy nhất của khách sạn/homestay mà hệ thống phục vụ; được seed và do Admin cập nhật |
| Room | Một tài nguyên vật lý cụ thể có mã riêng; một căn homestay cũng có thể là một Room |
| Stay | Khoảng lưu trú `[checkIn, checkOut)` theo ngày của cơ sở |
| Quote | Báo giá bất biến do Inventory cấp cho Customer, room, stay, guestCount và giá từng đêm |
| Hold / HELD | Reservation giữ chỗ tạm có deadline; không phải DB lock kéo dài |
| Reservation | Bản ghi tài nguyên theo khoảng ngày do Inventory quản lý |
| Booking | Đơn đặt phòng do Booking quản lý; CONFIRMED chỉ sau kết quả confirm của Inventory |
| Payment attempt | Ý định thanh toán của booking, có mã chuyển khoản duy nhất |
| Receipt | Bản ghi chuẩn hóa giao dịch tiền vào hoặc tiền ra do provider báo; chỉ tiền vào đủ điều kiện mới được allocate cho booking |
| Refund | Lệnh hoàn gắn một receipt đã thu; có key và trạng thái độc lập |
| Compensation | Giao dịch mới để bù kết quả nghiệp vụ: nhả hold hoặc hoàn khoản thu |
| UNKNOWN | Kết quả tài chính chưa rõ; khác DECLINED và khác không có tiền |
| Terminal | Kết thúc workflow đang xét; vẫn phải tiếp nhận khoản thu muộn và mở xử lý tài chính bổ sung |

- ID nội bộ dùng UUID; ID provider giữ nguyên kiểu/ngữ nghĩa trong namespace của nguồn.
- Date: `YYYY-MM-DD`; cơ sở demo dùng `Asia/Ho_Chi_Minh`. Số đêm tính theo lịch, không chia milliseconds cho 24 giờ.
- Deadline/audit: RFC 3339 UTC trên wire, `timestamptz` trong DB; hiển thị giờ Việt Nam.
- Tiền: VND nguyên đồng, chuỗi số trên API (`"1200000"`), số nguyên chính xác trong domain/DB. Adapter chuyển sang kiểu provider sau kiểm tra miền an toàn.
- Giá demo: 1.000–100.000.000 VND/đêm; tổng quote không vượt 400.000.000 VND. Đây là giới hạn sản phẩm trong demo, không tuyên bố là hạn mức tài khoản SePay.
- Pagination: page bắt đầu 1, mặc định 20, tối đa 50; thứ tự ổn định có ID làm tie-breaker.
- Thông số mặc định ở mục 4.1; profile test thay giá trị phải ghi rõ trong báo cáo.

### 4.1. Thông số mặc định

| Thông số | Giá trị / ngữ nghĩa |
| --- | --- |
| Đơn vị lưu trú | Theo đêm, `[checkIn,checkOut)`; không thuê theo giờ hoặc cam kết đủ 24 giờ |
| Stay | 1–30 đêm; checkIn trong 365 ngày tới theo lịch cơ sở |
| Quote / hold | 2 phút / 10 phút; quote chỉ giữ giá, hold giữ phòng; không gia hạn |
| Khởi tạo Hold | Deadline bước 15 giây từ lúc Booking ghi intent; quá hạn đóng intent/reconcile |
| Access / refresh | 15 phút / tối đa 7 ngày từ login; rotation không kéo dài hạn family |
| Retry message | Lần đầu + 3 retry sau 1s, 3s, 10s; lỗi nghiệp vụ không retry như lỗi mạng |
| Poll UI | 2 giây; backoff 5–15 giây khi lỗi/tab ẩn |
| Đối soát / cooldown | 60 giây, overlap 5 phút; check theo yêu cầu tối đa một job/30 giây/attempt |

Mốc nhận/trả phòng thực tế được mô hình hóa theo mục 5.5. Nhận sớm, trả muộn có phí và thời gian dọn phòng nằm ngoài phạm vi. Lịch khả dụng P0 theo ngày, Customer không chọn giờ. Một đêm đặt phòng không được diễn giải thành quyền sử dụng đủ 24 giờ.

## 5. Quy tắc nghiệp vụ

### 5.1. Lịch phòng và tài nguyên

| ID | Quy tắc |
| --- | --- |
| BR-01 | Một booking gồm đúng một Room, một stay liên tục, một Customer; không đổi room/stay sau khi tạo |
| BR-02 | `checkOut > checkIn`, 1–30 đêm, checkIn không trước ngày hiện tại của cơ sở, checkIn tối đa 365 ngày tới |
| BR-03 | Hai stay cùng phòng xung đột khi có ít nhất một đêm chung. `[10,12)` và `[12,14)` không xung đột |
| BR-04 | HELD chưa được đóng và CONFIRMED là trạng thái chặn lịch; không có hai reservation active overlap |
| BR-05 | Search/quote chỉ cung cấp thông tin; cấp hold tại Inventory là quyết định cuối về khả dụng |
| BR-06 | Hold 10 phút từ thời điểm Inventory cấp thành công. Inventory DB quyết định deadline và confirm; browser/Gateway/Booking không được gia hạn |
| BR-07 | Đúng tại `now >= expiresAt`, hold không được confirm. Worker chậm không làm hold hợp lệ thêm |
| BR-08 | Release/expire xử lý đúng reservation, không cộng số lượng tồn kho chung; lặp không giải phóng tài nguyên khác |
| BR-09 | Release trước Hold phải đóng intent/tombstone; Hold đến sau không được tái giữ chỗ cho booking đã hủy |
| BR-10 | Không confirm lại EXPIRED/RELEASED; không gia hạn, đổi ngày hay thay room để cứu khoản tiền đến muộn |
| BR-11 | Customer guestCount 1–10 và không vượt room capacity; capacity không thay đổi reservation/quote đã chốt |
| BR-12 | Cơ sở phải `acceptingBookings=true` và room active khi tạo quote/cấp hold. Tắt nhận đặt mới không hủy hold đã cấp; confirm hold hợp lệ vẫn thực hiện. Archive phòng không xóa lịch sử |

Search phải bỏ qua hold hết hạn theo deadline trong kết quả đọc; đường cấp hold phải đóng hold hết hạn bằng transaction trước khi cấp mới. Sự khác nhau giữa “đã quá hạn” và “worker đã cập nhật EXPIRED” phải được kiểm thử.

### 5.2. Giá và báo giá

| ID | Quy tắc |
| --- | --- |
| BR-13 | Mỗi đêm lấy một giá: daily override nếu có, nếu không dùng base price; không phụ thu/thuế/voucher trong P0 |
| BR-14 | Admin nhập khoảng áp dụng giá theo `[fromDate,toDate)`; thay thế override của các ngày đó theo xác nhận thao tác, ngoài khoảng giữ nguyên |
| BR-15 | Quote có owner, room, stay, guestCount, nightly breakdown, total, currency và expiresAt; hạn 2 phút từ lúc cấp |
| BR-16 | Quote còn hạn được tôn trọng dù Admin đổi giá. Capacity/trạng thái phòng và cờ nhận đặt mới của cơ sở được kiểm tra lại lúc hold; không hứa quote bảo đảm giữ phòng |
| BR-17 | Quote hết hạn phải lấy lại; không tự đổi giá trên booking cũ. Một quote chỉ được gắn một booking trong MVP |
| BR-18 | Booking lấy snapshot từ Inventory; client gửi amount/customerId/status hoặc chọn cơ sở khác không được dùng để quyết định nghiệp vụ |
| BR-19 | Sau RoomHeld, snapshot và amount từ kết quả Inventory phải khớp dữ liệu quote; sai khác đưa NEEDS_ATTENTION và đóng tài nguyên an toàn, không phát QR thu tiền sai |

### 5.3. Thanh toán và hoàn tiền

| ID | Quy tắc |
| --- | --- |
| BR-20 | Một payment attempt/booking, thanh toán toàn bộ đúng amount VND; sau thất bại muốn đặt lại phải tạo booking mới |
| BR-21 | Nút Thanh toán chỉ yêu cầu chuẩn bị hướng dẫn chuyển khoản/QR. Backend không tự trừ tiền khách khi tạo attempt |
| BR-22 | Mã chuyển khoản do Payment cấp: `BK` + 8 chữ số, unique và không tái sử dụng; cấu hình nhận diện SePay của ứng dụng phải khớp. Mã BK + 4 chữ số trong spike là fixture độc lập |
| BR-23 | Chỉ receipt tiền vào, đúng bank/account, code do SePay nhận diện, đúng amount, attempt còn mở và được xử lý trước holdExpiresAt mới được allocate. Payment dùng thời gian DB tại transaction nhận diện, không dùng giờ browser/bankTransactionAt để kéo dài hạn |
| BR-24 | Không tự regex code từ nội dung chuyển khoản. Không dùng amount + thời điểm làm khóa nhận diện booking |
| BR-25 | Một attempt chỉ có một allocation và một PaymentSucceeded effect. Khoản thu khác cùng mã là EXTRA_PAYMENT, mở review; không tự hoàn hoặc thay đổi booking đã CONFIRMED |
| BR-26 | Tiền thiếu/thừa: lưu review, không tự PAID, không ghép các khoản thiếu. Admin xác minh khoản thu và chỉ được yêu cầu hoàn toàn bộ từng receipt qua luồng được kiểm soát |
| BR-27 | Tiền không có code/không xác định owner: lưu unmatched, không tự gán booking; chỉ đối soát, chưa có tính năng Admin gán tay sang booking trong P0 |
| BR-28 | Không có webhook, API trả danh sách rỗng hoặc lỗi mạng không phải bằng chứng thanh toán bị từ chối |
| BR-29 | Reservation đã mất thì không hồi sinh dù bank transactionDate trước deadline. Tiền hợp lệ mà không thể confirm phải được xử lý hoàn |
| BR-30 | Tiền đến sau hủy/hết hạn: ghi receipt và yêu cầu bù trừ tài chính; không chuyển booking thành CONFIRMED |
| BR-31 | Refund gắn receipt có UUID giao dịch API provider xác định; dưới khóa receipt, mọi intent chưa bị từ chối/thất bại cuối cùng và refund SUCCEEDED đều giữ hạn mức. Tổng tiền giữ hạn mức không vượt khoản thu; không dùng webhook integer ID/referenceCode để gọi refund |
| BR-32 | Lưu refund intent và key trước gọi API; timeout giữ nguyên key, tra cứu/gửi lại cùng key; chỉ GET trạng thái `succeeded` hoặc phản hồi tương đương có thẩm quyền mới xác nhận hoàn xong |
| BR-33 | Refund FAILED/REJECTED chuyển review và không tạo ý định/key mới trong P0. Chỉ PENDING/UNKNOWN được lookup/gửi lại cùng key; trường hợp cuối cần xử lý hỗ trợ ngoài luồng tự động |
| BR-34 | Sự kiện tiền ra chỉ để audit/đối soát; không xác nhận payment đã thu và không tự suy ra một refund cụ thể đã hoàn |
| BR-35 | Bank reference không duy nhất. Webhook ID và API transaction UUID là hai namespace; mapping thiếu/không rõ phải review, không hoàn/ghi nhận hai lần |

Số tiền đúng và code đúng là điều kiện nhận diện khoản thu, chưa bảo đảm booking thành công. Booking phải nhận `ReservationConfirmed` từ Inventory mới hiển thị CONFIRMED.

### 5.3.1. Hai luồng hoàn tiền độc lập

| Trường hợp | Khởi tạo / điều kiện | Ảnh hưởng lịch phòng |
| --- | --- | --- |
| Receipt allocate nhưng không thể confirm; hoặc tiền đúng đến sau booking đóng | Booking recovery; phải có bằng chứng intent/reservation đã đóng và không còn confirm hợp lệ | Booking không thành công; chưa rõ kết quả confirm thì chưa được refund |
| Receipt thừa, sai amount hoặc unmatched đã xác minh | Admin review trong Payment; receipt tiền vào chưa allocate, API UUID rõ, không có refund đang giữ hạn mức | Không release phòng/hạ trạng thái booking CONFIRMED; receipt này không phải khoản tiền đã trả cho booking |

P0 hoàn toàn bộ từng receipt, không hoàn một phần. Receipt đã allocate được hoàn qua nhánh Booking thất bại có closed proof hoặc luồng hủy đơn đã xác nhận theo mục 5.5. Endpoint Admin review xử lý các khoản thu chưa gán. EXTRA_PAYMENT chỉ mở review, không tự phát RefundReceipt. Mapping mơ hồ hoặc refund UNKNOWN/PENDING phải tiếp tục đối soát, không tạo ý định mới.

### 5.4. Hủy, đóng luồng và dữ liệu quản trị

| ID | Quy tắc |
| --- | --- |
| BR-36 | Customer được hủy tại PENDING_HOLD hoặc AWAITING_PAYMENT trước khi yêu cầu chuẩn bị payment được chấp nhận; sau PAYMENT_PROCESSING chưa hỗ trợ hủy chủ động P0 |
| BR-37 | Pay/cancel được serialize trong Booking. Một nhánh thắng, nhánh còn lại nhận INVALID_STATE; không chỉ disable nút ở UI |
| BR-38 | Không gọi booking là hủy hoàn tất trước khi chắc chắn reservation không còn hiệu lực. Khoản thu phát hiện muộn có thể mở REFUND_PENDING nhưng không phục hồi booking |
| BR-39 | Không hoàn tiền khi đã xác định chưa có khoản thu; decline test chỉ nhả hold. Nếu sau đó có receipt thật muộn, xử lý theo BR-30 |
| BR-40 | Không tự release reservation CONFIRMED vì timeout hoặc message cũ. Lệnh release đóng intent/hold chưa xác nhận; đơn đã xác nhận đi qua quy trình hủy mục 5.5 |
| BR-41 | Tắt phòng bị từ chối khi có lượt giữ còn hiệu lực hoặc lượt đặt đã xác nhận có ngày trả phòng sau ngày hiện tại. Admin có thể bật lại phòng đã tắt và giữ nguyên mã phòng, giá và lịch sử. Sửa mô tả/giá không thay snapshot cũ. Hồ sơ cơ sở không có chức năng lưu trữ, xóa hoặc thêm cơ sở trong MVP |
| BR-42 | Chỉ Admin được quản lý hồ sơ cơ sở/phòng/giá và xem lịch toàn cơ sở; Customer chỉ đọc booking/payment của mình. Các view không trả credential, raw bank payload hoặc PII không cần thiết |
| BR-43 | Admin không có endpoint set booking/payment/reservation status tùy ý; recovery phải là command/use case có guard, idempotency và audit |

### 5.5. Hủy đơn đã xác nhận và vận hành lưu trú

- Giờ nhận phòng chuẩn là 12:00 và giờ trả phòng chuẩn là 10:00 theo múi giờ `Asia/Ho_Chi_Minh`. Booking lưu giờ dự kiến của từng đơn. Phòng tiếp tục được quản lý theo đêm và dùng chung giờ mặc định.
- Khách chỉ có thể yêu cầu hủy toàn bộ một đơn đã xác nhận, chưa nhận phòng và còn ít nhất 24 giờ đến giờ nhận dự kiến. Backend chốt hoàn 100% khi còn từ 48 giờ, hoàn 80% khi còn từ 24 đến dưới 48 giờ. Số tiền làm tròn đến đồng gần nhất. Nếu tỷ lệ thay đổi sau khi khách xem, khách phải xác nhận lại.
- Mỗi đơn có tối đa một yêu cầu hủy đang chờ duyệt. Trong lúc chờ, đơn vẫn có hiệu lực và phòng vẫn được giữ. Admin duyệt theo số tiền đã chốt hoặc từ chối kèm lý do. Admin cũng có thể chủ động hủy đơn đã xác nhận chưa nhận phòng, chọn hoàn 100% hoặc 0% và nhập lý do.
- Check-in ghi nhận khi lễ tân dùng đúng mã 7 ký tự của khách và xác nhận giao phòng trong khoảng giờ lưu trú dự kiến. Yêu cầu hủy đang chờ phải được xử lý trước khi check-in. Check-out ghi nhận khi khách đã nhận phòng và vừa bàn giao lại phòng. Trả sớm được ghi nhận trong đơn và kỳ lưu trú vẫn chiếm lịch đến ngày trả dự kiến.
- Booking đánh dấu đơn đã hủy sau khi Inventory xác nhận giải phóng toàn bộ ngày của đúng reservation. Payment hoàn khoản đã chốt về giao dịch gốc. Kết quả hoàn được theo dõi riêng, gồm đang hoàn, đã hoàn và cần kiểm tra. Hoàn thất bại giữ quyết định hủy và lịch đã giải phóng.
- Booking ghi nhật ký người thực hiện check-in, check-out, duyệt hoặc hủy đơn. Các thao tác cùng khóa dòng booking để loại trừ check-in và duyệt hủy đồng thời.

## 6. Yêu cầu chức năng

Tất cả FR dưới đây là P0, trừ khi ghi rõ P1. Kết quả nghiệm thu tương ứng nằm trong [ACCEPTANCE.md](ACCEPTANCE.md).

### 6.1. API Gateway

| ID | Yêu cầu |
| --- | --- |
| FR-GW-01 | Cung cấp một cửa vào public `/api/v1/*` và `/webhooks/sepay`; upstream theo tên service cấu hình, không hard-code IP |
| FR-GW-02 | Chuyển tiếp method, path, query, status, Idempotency-Key và credential cần thiết; không đổi lỗi nghiệp vụ thành HTTP 200 |
| FR-GW-03 | Tạo/kiểm tra correlation ID có giới hạn độ dài; chuyển trace context hợp lệ, không tin các header giả danh user do client gửi |
| FR-GW-04 | Giới hạn body, CORS allowlist và rate limit nhóm endpoint; báo lỗi rõ khi upstream không hoạt động |
| FR-GW-05 | Không tự retry POST booking/pay/cancel/refund, không fan-out mutation, không tổng hợp trạng thái thay service |
| FR-GW-06 | Webhook được chuyển raw body/header xác thực tới Payment, không đòi JWT Customer; `/internal/*`, fault endpoints và DB/broker management không public |

### 6.2. Identity/Auth

| ID | Yêu cầu |
| --- | --- |
| FR-AU-01 | Customer đăng ký với email, mật khẩu, displayName; email trim/lowercase và unique; không nhận role từ client |
| FR-AU-02 | Đăng nhập trả access token và thiết lập refresh session; sai email/mật khẩu có cùng thông báo chung |
| FR-AU-03 | `me` trả id, role, displayName, email của chính principal; không trả hash/secret |
| FR-AU-04 | Refresh token rotation: token cũ chỉ dùng một lần; reuse bị phát hiện thì revoke session family; dữ liệu refresh lưu hash |
| FR-AU-05 | Logout revoke refresh-token family của phiên đăng nhập hiện tại và xóa cookie, không revoke phiên khác. Access token đã cấp vẫn có thể còn hiệu lực tối đa 15 phút |
| FR-AU-06 | Customer tự đăng ký. Người vận hành cấp tài khoản Admin bằng lệnh quản trị nội bộ. API công khai cho phép đăng ký Customer và đăng nhập theo hai vai trò Customer/Admin |
| FR-AU-07 | Cấp service token cho danh tính allowlist ở mạng nội bộ; audience/scopes giới hạn, không dùng token Customer để giả worker |
| FR-AU-08 | Public verification key/JWKS chỉ chứa public material; backend xác minh chữ ký bằng khóa trong cache. Với access token người dùng, backend hỏi Identity để xác nhận phiên còn hiệu lực |
| FR-AU-09 | Đổi mật khẩu phải khớp mật khẩu hiện tại, kiểm tra mật khẩu mới khác và thu hồi toàn bộ phiên access/refresh ngay sau khi lưu |
| FR-AU-10 | Admin thêm, lọc, sửa và khóa/mở khóa Customer. Khi khách còn đơn hiệu lực đang xử lý, chờ/đang lưu trú hoặc đang hủy, trả 409 với đơn cản trở |

### 6.3. Catalog, giá và reservation

| ID | Yêu cầu |
| --- | --- |
| FR-IV-01 | Guest xem hồ sơ cơ sở duy nhất và danh sách/chi tiết room active; lọc guestCount, khoảng ngày nếu đủ cặp ngày, pagination; không chọn thành phố/cơ sở |
| FR-IV-02 | Search theo stay lọc đúng overlap; kết quả ghi rõ chỉ khả dụng tại thời điểm kiểm tra, không cấp hold |
| FR-IV-03 | Admin sửa hồ sơ cơ sở duy nhất đã seed: name, city, address, description, imageUrls, acceptingBookings; không tạo thêm/xóa cơ sở hoặc đổi timezone demo |
| FR-IV-04 | Admin tạo/sửa room của cơ sở; room code unique toàn hệ thống; capacity, basePrice, amenities, ảnh |
| FR-IV-05 | Admin xem/đặt/xóa daily price override theo khoảng tối đa 90 ngày/lần; trả số ngày thay đổi và bản tổng hợp |
| FR-IV-06 | Customer nhận quote theo BR-13–19; response có từng đêm, tổng, số đêm và expiresAt |
| FR-IV-07 | Nhận HoldRoom và xử lý cấp/từ chối trong local transaction; bảo vệ invariant cả khi nhiều instance |
| FR-IV-08 | Confirm/Release idempotent, kiểm tra operation/booking identity; Confirm mới kiểm tra deadline, Release đóng tài nguyên ngay cả sau deadline. Operation đã xử lý trả kết quả đã lưu; phát kết quả có thẩm quyền |
| FR-IV-09 | Worker expire hold, đóng intent và phát ReservationExpired; sau restart phải quét bù hold quá hạn |
| FR-IV-10 | Tra cứu reservation nội bộ phục vụ recovery và lịch phòng Admin; không cho client gọi mutation nội bộ |
| FR-IV-11 | Archive theo BR-41; không hard-delete dữ liệu đã tham gia quote/booking/reservation |

### 6.4. Booking và Saga

| ID | Yêu cầu |
| --- | --- |
| FR-BK-01 | Tạo booking từ quoteId bằng Idempotency-Key; lấy quote đáng tin cậy và owner từ token; trả 202 cùng status URL |
| FR-BK-02 | Lưu booking, Saga, bước hiện tại và HoldRoom outbox atomically; duplicate request không tạo booking/reservation mới |
| FR-BK-03 | RoomHeld hợp lệ khi còn WAIT_HOLD chuyển AWAITING_PAYMENT; RoomHoldRejected chuyển booking/Saga FAILED với reason. RoomHeld muộn sau quyết định đóng luồng phải được release, không mở lại booking |
| FR-BK-04 | Pay hợp lệ khóa/chuyển trạng thái rồi phát PreparePayment một lần. Cùng key replay response ban đầu; GET đọc trạng thái mới. Key mới tại PAYMENT_PROCESSING trả 202 cùng attemptId, không tạo attempt mới; state không cho pay trả 409 |
| FR-BK-05 | Sau PaymentSucceeded yêu cầu Inventory confirm; chỉ ReservationConfirmed mới hoàn tất booking |
| FR-BK-06 | Khi PaymentDeclined xác định, phát ReleaseReservation; sau xác nhận tài nguyên đóng thì CANCELLED/COMPENSATED |
| FR-BK-07 | Tiền đã nhận nhưng confirm bị từ chối có thẩm quyền: bảo đảm reservation không active và yêu cầu hoàn đúng receipt; theo dõi REFUND_PENDING |
| FR-BK-08 | Customer hủy theo BR-36; hỗ trợ cancel-before-hold bằng đóng intent, không chờ TTL để giả bù trừ |
| FR-BK-09 | Xem danh sách/chi tiết booking của mình, snapshot, lý do lỗi, trạng thái hold/payment/refund và action được phép |
| FR-BK-10 | Worker khôi phục Saga nonterminal/deadline từ DB; nhiều worker không thực hiện hai bước mâu thuẫn |
| FR-BK-11 | Xử lý late/trùng/sai thứ tự bằng operation key, state guard và recovery; không bỏ receipt muộn chỉ vì Saga terminal |
| FR-BK-12 | Admin xem Saga timeline/lastError/retry count; yêu cầu retry/reconcile bước hợp lệ, không sửa DB trực tiếp |

### 6.5. Payment/SePay

| ID | Yêu cầu |
| --- | --- |
| FR-PY-01 | Nhận PreparePayment từ Booking, kiểm tra deadline/amount/owner snapshot và tạo đúng một attempt cùng mã chuyển khoản |
| FR-PY-02 | Cung cấp hướng dẫn ngân hàng, số tài khoản, amount, code, QR và deadline; attempt mới không có nghĩa đã thu tiền |
| FR-PY-03 | Nhận webhook, xác thực API Key ở Payment, giới hạn/validate payload và lưu receipt/disposition trước response |
| FR-PY-04 | Phân loại PAID allocation, outgoing, wrong account, unmatched, sai amount, duplicate và extra receipt theo BR-23–35 |
| FR-PY-05 | Ghi payment transition + outbox cùng local transaction; chỉ một PaymentSucceeded effect cho attempt dù delivery/nguồn lặp |
| FR-PY-06 | Response webhook có verdict đúng; duplicate trả verdict đã lưu. Lỗi chưa lưu được trả 5xx; không trả success true chỉ vì nhận HTTP |
| FR-PY-07 | Job đối soát API có pagination/cursor/overlap window, chuẩn hóa source IDs và khôi phục receipt thiếu; thiếu dữ liệu không kết luận DECLINED |
| FR-PY-08 | Lưu mapping webhook ID ↔ API UUID khi đủ bằng chứng; mơ hồ đưa review trước refund hoặc duplicate allocation |
| FR-PY-09 | RefundReceipt từ Booking hoặc use case Admin hợp lệ dùng chung guard hoàn tiền tại mục 5.3.1; lưu intent/key và kiểm tra hạn mức dưới transaction trước provider call, không giữ DB transaction qua mạng |
| FR-PY-10 | Theo dõi pending tới succeeded/failed/rejected bằng API; retry/reconcile cùng key khi chưa rõ; không phụ thuộc outgoing webhook để xác nhận hoàn |
| FR-PY-11 | Admin xem receipt/refund/review có dữ liệu che; reconcile/retry có audit; không dùng UI public để tự đặt trạng thái PAID/REFUNDED |
| FR-PY-12 | Test profile tạo decline/fault xác định cho attemptId ổn định được Booking cấp trước; bị tắt ở demo bình thường, không public qua Gateway. ClosePaymentAttempt có kết quả PaymentAttemptClosed và tombstone chặn Prepare muộn |

### 6.6. Frontend

| ID | Yêu cầu |
| --- | --- |
| FR-UI-01 | Trang danh sách/chi tiết room, bộ lọc stay/guestCount, giá và trạng thái loading/empty/error |
| FR-UI-02 | Đăng ký/đăng nhập và guard giao diện theo role; backend vẫn quyết định quyền |
| FR-UI-03 | Trang quote/booking hiển thị từng đêm, tổng tiền, hold countdown theo server deadline, trạng thái và action hợp lệ |
| FR-UI-04 | Trang payment hiển thị QR, code copy, amount chính xác; nút “Tôi đã chuyển khoản” chỉ yêu cầu kiểm tra trạng thái, không xác nhận PAID |
| FR-UI-05 | Poll trạng thái khi đang xử lý; backoff khi tab ẩn/lỗi; dừng khi workflow hiện tại kết thúc; mở lại trang phải đọc lại server để thấy receipt muộn |
| FR-UI-06 | Booking history thể hiện đang hoàn/hoàn xong/cần hỗ trợ; không gộp REFUND_PENDING thành hủy xong |
| FR-UI-07 | Admin có form hồ sơ cơ sở/room/daily pricing và lịch reservation tối giản |
| FR-UI-08 | Admin có bảng Saga/review/refund và chi tiết timeline; thao tác recovery phải có reason và xác nhận thao tác cụ thể |

### Thống kê doanh thu

Admin chọn kỳ ngày, tuần, tháng hoặc khoảng tùy chỉnh gồm tối đa 366 ngày. Booking ghi doanh thu gộp cho đơn đã xác nhận theo ngày tạo đơn tại Việt Nam. Khi hủy xong, tiền hoàn đã duyệt giảm doanh thu ròng của ngày tạo đơn, kể cả khi Payment còn xử lý. Ghi nhận kết quả hoàn thành công vào chỉ số đã hoàn, giữ nguyên công thức doanh thu ròng.

## 7. Trạng thái và tính nhất quán

### 7.1. Booking — trạng thái hiển thị

| Trạng thái | Ý nghĩa | Hành động Customer |
| --- | --- | --- |
| PENDING_HOLD | Đã nhận yêu cầu, chưa biết Inventory cấp được hay không | Xem, hủy |
| AWAITING_PAYMENT | Đã giữ phòng, chưa bắt đầu chuẩn bị payment | Xem, thanh toán, hủy |
| PAYMENT_PROCESSING | Đang chuẩn bị hướng dẫn hoặc chờ receipt hợp lệ | Xem QR/trạng thái; không hủy P0 |
| CONFIRMING | Có receipt hợp lệ, đang chờ Inventory confirm | Chờ kết quả |
| CONFIRMED | Inventory xác nhận reservation thành công | Xem; hủy sau confirm thuộc P1 |
| CANCELLING | Đang đóng intent/hold; chưa chứng minh tài nguyên đã nhả | Chờ kết quả |
| CANCELLED | Đã đóng luồng đặt phòng và không có khoản thu chưa xử lý đã biết | Xem/đặt booking mới |
| FAILED | Không cấp được hold/quote không hợp lệ trước khi thanh toán | Xem reason/đặt lại |
| REFUND_PENDING | Booking không hoàn tất, có khoản thu đang được xử lý hoàn | Xem tiến độ, không tự thanh toán lại |
| MANUAL_REVIEW | Tài chính hoặc kết quả participant chưa rõ/cần can thiệp | Xem hướng dẫn hỗ trợ |

`reasonCode` lưu nguyên nhân như CUSTOMER_CANCELLED, HOLD_EXPIRED, PAYMENT_DECLINED, ROOM_UNAVAILABLE, CONFIRM_REJECTED, RECEIPT_REVIEW. Lý do không thay thế state. CANCELLED/FAILED có thể mở lại **workflow tài chính** khi có receipt muộn; không được mở lại việc cấp phòng.

Booking đã CONFIRMED giữ nguyên trạng thái đặt phòng nếu nhận thêm khoản thu thừa/sai; hiển thị `financialIssues` và recovery riêng theo receipt, không hạ booking thành CANCELLED/MANUAL_REVIEW rồi nhả phòng. MANUAL_REVIEW là trạng thái luồng chính khi chưa confirm và kết quả không thể tự kết luận.

### 7.2. Reservation và intent

Reservation: `HELD → CONFIRMED` hoặc `HELD → RELEASED/EXPIRED`. CONFIRMED không chuyển sang RELEASED bằng generic command P0. Release CONFIRMED phải trả `NOT_RELEASABLE_CONFIRMED`, yêu cầu reconcile trước quyết định tiếp.

Intent: `OPEN / HELD / REJECTED / CLOSED`; OPEN có thể được đóng trước khi reservation tồn tại. Mỗi intent có roomId, bookingId, reservationId và operation identity ổn định; lệnh khác payload cùng key bị từ chối.

### 7.3. Payment và receipt

| Đối tượng | Trạng thái |
| --- | --- |
| Attempt | PREPARING, AWAITING_TRANSFER, RECEIVED, DECLINED_TEST, CLOSED, REVIEW_REQUIRED |
| Receipt disposition | ALLOCATED, WRONG_ACCOUNT, WRONG_BANK, OUTGOING_IGNORED, UNMATCHED, AMOUNT_MISMATCH, EXTRA_PAYMENT, LATE_PAYMENT, ID_MAPPING_REVIEW |
| Refund | INTENT_STORED, SUBMITTING, PENDING, UNKNOWN, SUCCEEDED, FAILED, REJECTED |

Attempt RECEIVED ghi sự thật đã có khoản thu hợp lệ, không bị đổi ngược thành “chưa từng thu” sau refund. Trạng thái refund tách riêng. Chỉ test adapter có thể sinh DECLINED_TEST; chuyển khoản SePay thật không được đổi thành decline chỉ vì chưa thấy tiền. UNKNOWN dùng cho kết quả refund/API chưa rõ, không phải kết luận âm về khoản thu.

Receipt đúng nhưng tới sau payment window/attempt đóng được ghi LATE_PAYMENT và phát tín hiệu recovery, không allocate để hồi sinh booking. Nếu allocation đã commit trước deadline nhưng result tới Booking muộn, Booking vẫn kiểm tra trạng thái tài nguyên và bù trừ phù hợp; không bỏ monetary event.

Delivery trùng có kết quả xử lý DUPLICATE, không ghi đè disposition/verdict receipt gốc. Attempt REVIEW_REQUIRED chỉ dùng khi chưa allocate; attempt RECEIVED giữ nguyên khi receipt thừa mở review case riêng.

REVIEW_REQUIRED do khoản sai amount không tự đóng payment window. Khi instructionsClosed=false và chưa hết holdExpiresAt, một receipt đúng mới vẫn có thể allocate; receipt sai giữ review riêng. CLOSED/DECLINED_TEST hoặc hết deadline không allocate receipt mới. Một receipt cùng identity đã ghi không được phân loại lại thành khoản thu mới khi callback lặp.

`payment_attempt_intents` lưu tombstone CLOSED theo attemptId. ClosePaymentAttempt tới trước PreparePayment phải chặn cấp QR/mã mới khi command prepare đến muộn. Đóng hướng dẫn không xóa mã đã cấp hoặc bỏ receipt muộn. Attempt RECEIVED không đổi thành CLOSED; cờ instructionsClosed phản ánh hướng dẫn đã đóng.

### 7.4. Saga và các chuyển bước bắt buộc

Saga chính dùng state WAIT_HOLD, WAIT_CUSTOMER_PAYMENT, WAIT_PAYMENT, WAIT_CONFIRM, COMPENSATING, WAIT_REFUND, COMPLETED, COMPENSATED, FAILED, NEEDS_ATTENTION. Booking state UI là đối tượng riêng, không gán CANCELLED/CANCELLING làm Saga state.


| Saga state | Tín hiệu | Saga / Booking tiếp theo |
| --- | --- | --- |
| WAIT_HOLD | RoomHeld hợp lệ khi hold còn hạn | WAIT_CUSTOMER_PAYMENT / AWAITING_PAYMENT |
| WAIT_HOLD | RoomHoldRejected | FAILED / FAILED, lưu reason |
| WAIT_HOLD | Deadline 15 giây, chưa rõ kết quả | COMPENSATING / CANCELLING; đóng intent, reconcile |
| WAIT_HOLD hoặc WAIT_CUSTOMER_PAYMENT | Customer cancel hoặc hold hết hạn | COMPENSATING / CANCELLING; đóng tài nguyên và payment instructions |
| WAIT_CUSTOMER_PAYMENT | Pay được chấp nhận | WAIT_PAYMENT / PAYMENT_PROCESSING; PreparePayment với attemptId cố định |
| WAIT_PAYMENT | PaymentReady | WAIT_PAYMENT / PAYMENT_PROCESSING; Customer đọc QR |
| WAIT_PAYMENT | PaymentPreparationRejected hoặc PaymentDeclined | COMPENSATING / CANCELLING; release, không giả có khoản thu |
| WAIT_PAYMENT | PaymentSucceeded | WAIT_CONFIRM / CONFIRMING; gửi ConfirmReservation |
| WAIT_PAYMENT | Hold hết hạn | COMPENSATING / CANCELLING; đóng intent, tiếp tục quan sát tiền muộn |
| WAIT_CONFIRM | ReservationConfirmed | COMPLETED / CONFIRMED |
| WAIT_CONFIRM | Timeout hoặc kết quả chưa rõ | Giữ WAIT_CONFIRM / CONFIRMING; query/retry operation, không tự refund |
| WAIT_CONFIRM | ReservationConfirmationRejected có thẩm quyền | COMPENSATING / CANCELLING; đóng/fence tài nguyên trước refund |
| COMPENSATING | ReservationClosed, instructions đóng, không có tiền phải hoàn đã biết | COMPENSATED / CANCELLED |
| COMPENSATING | Có tiền phải hoàn và closed proof | WAIT_REFUND / REFUND_PENDING |
| WAIT_REFUND | RefundSucceeded; tài nguyên/instructions đã đóng | COMPENSATED / CANCELLED; refund SUCCEEDED |
| WAIT_REFUND | RefundRequiresAttention | NEEDS_ATTENTION / MANUAL_REVIEW; giữ lookup job nếu chưa rõ |
| Workflow đặt phòng đã đóng | ReceiptRequiresRefund tiền muộn hoặc PaymentSucceeded lần đầu tới chậm | Giữ lịch sử Saga chính, mở recovery riêng theo receipt; không cấp lại phòng |
| COMPLETED / CONFIRMED | ReceiptReviewOpened cho khoản thu thừa | Giữ nguyên booking/reservation, Admin xử lý receipt bổ sung riêng |

Đối với WAIT_CONFIRM, phải có bằng chứng intent/reservation đã đóng dưới khóa và không còn confirm nào có thể thành công trước khi refund; chỉ đọc được HELD là chưa đủ. Không song song refund mù quáng với một confirm còn có thể thành công. Release và confirm dùng cùng cơ chế serialize ở Inventory; kết quả quyết định nhánh tiếp theo.

### 7.5. Invariants bắt buộc

1. Không tồn tại hai reservation active cùng phòng có stay overlap.
2. Booking CONFIRMED phải có kết quả Inventory CONFIRMED và một receipt hợp lệ được cấp cho attempt.
3. Một receipt không được phân bổ thanh toán hai lần; một attempt không có hai payment-success effects.
4. Tổng refund giữ hạn mức của một receipt không vượt khoản thu: INTENT_STORED, SUBMITTING, PENDING, UNKNOWN và SUCCEEDED đều được tính; chỉ FAILED/REJECTED có kết luận cuối mới nhả hạn mức. P0 vẫn không tạo ý định mới sau FAILED/REJECTED.
5. Consumer/request lặp không tạo thêm tác dụng nghiệp vụ, kể cả qua restart.
6. Message cũ không hồi sinh intent đã đóng; timeout không phải kết quả tài chính.
7. Participant chưa trả kết quả bù trừ thì Saga chưa được đánh dấu COMPENSATED.
8. Các service không dùng transaction/query/foreign key xuyên DB.

### 7.6. Kịch bản Saga bắt buộc: thanh toán lỗi sau giữ phòng

```mermaid
sequenceDiagram
    participant B as Booking + Saga
    participant Q as RabbitMQ
    participant I as Inventory
    participant P as Payment test adapter
    B->>Q: HoldRoom(reservationId)
    Q->>I: HoldRoom
    I->>I: Commit HELD + result outbox
    I-->>Q: RoomHeld
    Q-->>B: RoomHeld
    B->>Q: PreparePayment(attemptId)
    Q->>P: PreparePayment, test case decline
    P->>P: Commit decline xác định + outbox
    P-->>Q: PaymentDeclined
    Q-->>B: PaymentDeclined
    B->>B: Commit COMPENSATING + Release outbox
    B->>Q: ReleaseReservation
    Q->>I: ReleaseReservation
    I->>I: Commit RELEASED + CLOSED intent
    I-->>Q: ReservationClosed
    Q-->>B: ReservationClosed
    B->>Q: ClosePaymentAttempt(attemptId)
    Q->>P: ClosePaymentAttempt
    P->>P: Lưu tombstone / instructionsClosed
    P-->>Q: PaymentAttemptClosed
    Q-->>B: PaymentAttemptClosed
    B->>B: CANCELLED + COMPENSATED
```

Đây là nhánh lỗi giả lập có nhãn rõ để chứng minh Saga. Nhánh thanh toán thành công/refund dùng SePay sandbox. Không giả gọi một khoản chi mô phỏng là kết quả refund API.

## 8. Yêu cầu giao diện và tích hợp

### 8.1. Màn hình tối thiểu

| Mã | Màn hình | Nội dung quan trọng |
| --- | --- | --- |
| UI-01 | Search | Thông tin cơ sở, checkIn/checkOut, guestCount, room cards, pagination |
| UI-02 | Room detail / quote | Hồ sơ cơ sở, sức chứa, giá từng đêm, tổng, hạn quote, nút đặt |
| UI-03 | Login / register | Validation, lỗi chung, điều hướng quay lại luồng đặt |
| UI-04 | Booking detail / payment | State, deadline từ server, QR/code/amount, allowedActions, lý do lỗi |
| UI-05 | My bookings | Lọc trạng thái, chi tiết, tiến độ refund, tạo booking mới |
| UI-06 | Admin catalog | Form hồ sơ cơ sở và phòng, acceptingBookings, room active/archive, kiểm tra quyền Admin |
| UI-07 | Admin calendar / pricing | Ngày giữ/confirmed toàn cơ sở, chỉnh giá ngày, không lộ bank payload |
| UI-08 | Admin operations | Saga aging, timeline, receipt review, refund và recovery có reason |

Giao diện tiếng Việt, tên trạng thái hiển thị có giải thích. Không bắt người dùng hiểu RabbitMQ, outbox hay compensation key để thao tác. Các chi tiết đó chỉ nằm ở Admin/debug view khi có mục đích điều tra.

### 8.2. HTTP contract

Public API có version `/api/v1`; internal API `/internal/v1` chỉ ở mạng service. Webhook giữ `/webhooks/sepay` với schema provider riêng, không bọc response trong envelope public API. OpenAPI sẽ được tạo ở giai đoạn code, bám [HTTP_API.md](../contracts/HTTP_API.md).

Create/pay/cancel và recovery mutation yêu cầu Idempotency-Key; cùng key khác payload → 409. Trạng thái request được lưu để cạnh tranh cùng key không đi vào nghiệp vụ hai lần. Với cùng key đã hoàn tất, trả lại HTTP response ban đầu và link GET để đọc state mới; không lẫn response replay với snapshot hiện tại.

### 8.3. Message contract

RabbitMQ theo at-least-once. Domain change + outbox cùng transaction; inbox/business effect/result outbox cùng transaction consumer; ACK sau commit. Message có ID, version, producer, correlation/causation, operation key và deadline của command nếu có. Không hứa exactly-once transport hoặc global ordering.

Tất cả command làm đổi tài nguyên của Saga đi qua broker. REST nội bộ chỉ đọc quote/trạng thái và xin service token; không thêm đường REST mutation song song cho cùng Hold/Confirm/Release.

### 8.4. SePay

- Dùng SePay bank-transfer Webhooks và API v2 sandbox, không trộn Checkout/IPN, Bank Hub hoặc API v1.
- Tài khoản VietinBank doanh nghiệp sandbox đã kiểm chứng nhận/hoàn; credential lấy từ cấu hình secret riêng, không chép từ spike vào repo/docs.
- QR hướng dẫn khách chuyển khoản, không phải lệnh charge tự động. Callback chỉ vào Payment qua Gateway.
- Webhook API Key là baseline đã thử; HMAC là P1 nếu cần và phải có kiểm thử raw body/signature riêng.
- Refund được xác nhận qua API chi tiết; không yêu cầu outgoing webhook tự động sinh từ refund vì chưa kiểm chứng được quan hệ đó.
- Test profile và SePay Test Mode đều không chuyển tiền thật. Live nằm ngoài P0.

Nguồn chuẩn: [webhook SePay](https://developer.sepay.vn/vi/sepay-webhooks/tich-hop-webhook), [refund SePay](https://developer.sepay.vn/vi/sepay-api/v2/hoan-tien). Bằng chứng của tài khoản thử: RESULTS.md (`tools/sepay-spike/RESULTS.md`, tài liệu local, không đi kèm Git).

## 9. Yêu cầu phi chức năng

### 9.1. Đúng đắn và phục hồi

| ID | Kịch bản / điều kiện | Tiêu chí cần đạt |
| --- | --- | --- |
| NFR-01 | 100 Customer khác nhau tranh cùng phòng/stay, 2 Inventory instances, trong cửa sổ dưới TTL, 20 vòng độc lập | Mỗi vòng đúng 1 hold, không overlap active; các booking thua có kết quả nghiệp vụ rõ |
| NFR-02 | Consumer chết sau commit trước ACK, DB/broker volume còn | Delivery lại không lặp domain effect; phục hồi bước trong mục tiêu 30 giây sau restart ở tải nhỏ |
| NFR-03 | Decline xác định sau hold, các phụ thuộc khỏe | Reservation RELEASED và Saga COMPENSATED trong mục tiêu 10 giây sau commit decline |
| NFR-04 | Broker ngừng sau commit nghiệp vụ | Outbox còn bền; broker phục hồi thì gửi tiếp; không mất intent |
| NFR-05 | Confirm/expire cùng lúc | DB cho đúng một kết quả hợp lệ; không confirm hold hết hạn hoặc refund nhầm reservation đã confirmed |
| NFR-06 | Không trả tiền, expiry worker khỏe | Chuyển EXPIRED/cấp lại được trong mục tiêu ≤5 giây sau TTL; confirm vẫn chặn đúng biên dù worker chậm |
| NFR-07 | Refund API timeout sau khi có thể đã nhận lệnh | Giữ UNKNOWN/key cũ, lookup/retry an toàn; không ghi SUCCEEDED khi chưa có bằng chứng |

### 9.2. Hiệu năng — mục tiêu nghiệm thu

| ID | Môi trường đo | Mục tiêu |
| --- | --- | --- |
| NFR-08 | 500 rooms, 5.000 reservations, page≤20, availability 20 RPS trong 5 phút sau warm-up | p95≤500 ms; lỗi kỹ thuật <1%; kiểm tra tính đúng của kết quả |
| NFR-09 | Luồng nội bộ từ commit receipt hợp lệ đến booking CONFIRMED, 10 người đồng thời, DB/broker khỏe | p95≤5 giây, không tính thời gian người dùng chuyển khoản hoặc độ trễ SePay trước khi tới hệ thống |
| NFR-10 | HTTP mutation chấp nhận xử lý, không chờ Saga | Mục tiêu p95≤1 giây ở 10 người đồng thời; tách thời gian GET quote dependency và lỗi nghiệp vụ |

Ghi CPU/RAM/OS, giới hạn Docker, phiên bản, số instance, dataset, percentile, error rate và raw results. Không tuyên bố 500 RPS/200 ms của đề flash-sale là yêu cầu đã đạt hoặc bắt buộc cho booking.

### 9.3. Bảo mật và dữ liệu cá nhân

| ID | Yêu cầu |
| --- | --- |
| NFR-11 | JWT ký bất đối xứng, verify signature/allowed algorithm/issuer/audience/exp ở backend; không nhận actor từ header client tự gán |
| NFR-12 | Mật khẩu hash bằng thư viện Argon2id; tối thiểu 10, tối đa 128 ký tự trong policy demo; không tự viết crypto |
| NFR-13 | Access token tối đa 15 phút; refresh session tối đa 7 ngày, rotation; refresh token cookie HttpOnly/SameSite và Secure khi HTTPS; kiểm tra Origin/CSRF cho refresh/logout |
| NFR-14 | Token/secret/API key/password không xuất hiện trong Git, URL, log hoặc event; config thiếu secret thì fail closed |
| NFR-15 | User access token chỉ giữ trong memory frontend; reload thực hiện refresh; không lưu credential ngân hàng/token provider ở trình duyệt |
| NFR-16 | DB role/credential broker riêng cho mỗi service; internal network không tự được coi là quyền truy cập; producer được giới hạn bằng broker policy |
| NFR-17 | Demo public dùng HTTPS; local HTTP có giới hạn được ghi rõ. DB/broker ports không public; test faults không qua Gateway |
| NFR-18 | Log/audit che account number và PII; raw payload lưu hạn chế quyền; memo/ảnh/description hiển thị phải escape, không thực thi nội dung |

Rate limit mặc định: login/register 10 request/phút/IP, public reads 1.800/phút/IP, booking/pay/cancel 30/phút/principal. Local Gateway một instance có thể dùng memory limiter với giới hạn công bố; không tuyên bố limiter phân tán. Webhook có budget riêng, không áp limiter Customer làm rơi callback; khi quá tải chưa lưu được phải trả lỗi retryable thay vì 2xx giả.

### 9.4. Vận hành và khả năng thay đổi

| ID | Yêu cầu |
| --- | --- |
| NFR-19 | JSON log có correlationId, sagaId/bookingId khi biết, service, event/operation, outcome, duration; health live/ready không lộ secret |
| NFR-20 | Quan sát tối thiểu: Saga nonterminal age, outbox age, retry/DLQ count, hold conflict, receipt review và refund pending/unknown age |
| NFR-21 | Domain không import NestJS/TypeORM/amqplib/SePay SDK; thay adapter payment không sửa rules Inventory/Booking |
| NFR-22 | Contract v1 thêm optional field phải qua compatibility test; đổi nghĩa/kiểu bắt buộc phải version mới và có kế hoạch cùng tồn tại |
| NFR-23 | Cold start từ checkout + cấu hình secret local + Compose/migrations/seed có hướng dẫn tái lập; không cần database có sẵn trên máy người viết |
| NFR-24 | Poll UI mặc định 2 giây, backoff 5–15 giây khi lỗi/tab ẩn; API GET không tạo payment/hold mới |

MVP một máy, một PostgreSQL server, một RabbitMQ instance không có SLA HA. Restart có volume là kiểm thử phục hồi tiến trình, không chứng minh chịu mất ổ đĩa, mất quorum hoặc chịu lỗi đa vùng.

## 10. Dữ liệu, lưu trữ và audit

### 10.1. Ownership tối thiểu

| DB | Nhóm dữ liệu |
| --- | --- |
| identity_db | users, refresh_families, refresh_tokens, service_clients, identity_audit |
| inventory_db | property_profile (singleton), rooms, daily_prices, quotes, reservation_intents, reservations, idempotency_requests, inbox, outbox |
| booking_db | bookings, booking_sagas, saga_steps, booking_recovery, booking_cancellations, account_booking_gates, booking_audit, http_idempotency, inbox, outbox |
| payment_db | payment_attempt_intents, payment_attempts, receipts, provider_event_aliases, receipt_allocations, refunds, provider_operations, review_cases, idempotency_requests, inbox, outbox |

Booking/Payment giữ ID và snapshot tối thiểu của service khác, không FK/query xuyên DB. Gateway không có DB nghiệp vụ; packages dùng chung không chứa ORM entity/domain aggregate.

### 10.2. Giữ dữ liệu trong phạm vi đồ án

- Không tự xóa receipt, refund, Saga history, inbox, idempotency hay tombstone trong thời gian làm đồ án/đánh giá.
- Refresh token hết hạn có thể dọn sau khi lưu audit cần thiết; không dùng retention này để xóa bằng chứng giao dịch.
- Seed/demo reset chỉ dùng DB test riêng hoặc thao tác có chủ đích, không reset SePay hoặc dữ liệu đã thử mặc định.
- Raw payload trong DB/reports có quyền hạn chế, không đưa báo cáo chứa PII lên Git. Báo cáo nộp dùng dữ liệu giả hoặc đã che.
- Backup/restore local trước demo và giữ bằng chứng kiểm thử; chính sách retention/tuân thủ production nằm ngoài MVP, không tuyên bố đáp ứng pháp lý thương mại.

### 10.3. Audit bắt buộc

Ghi actor/service, action, resource, before/after state cần thiết, timestamp, correlationId, reason và outcome cho login/refresh misuse, Admin cập nhật cơ sở/phòng/giá hoặc recovery/refund, các chuyển bước Saga và kết quả tài chính. Không coi log stdout không bảo vệ là sổ cái tài chính duy nhất.

## 11. Ràng buộc triển khai và bàn giao

1. Monorepo pnpm gồm 5 NestJS backend + React theo thiết kế. Manifest/lockfile, phiên bản tương thích và lệnh chạy phải được cung cấp cùng implementation.
2. PostgreSQL 4 logical DB/roles, RabbitMQ, API Gateway riêng; không dùng Nginx làm Gateway, không thêm Redis distributed lock.
3. Frontend gọi Gateway; REST nội bộ cho read, broker cho Saga mutation; DNS service discovery local.
4. Mỗi service có migration/seed riêng; không dùng ORM auto-sync để thay migration trong demo/báo cáo.
5. Có profile test cô lập cho fault injection và 2 Inventory instances; không mở fault endpoint ở profile demo.
6. Có C4 L1/L2, component view, runtime sequences, deployment, ít nhất 3 QA scenarios, ít nhất 2 ADR theo tài liệu học và bảng số đo thực.
7. Bộ nộp chứa hướng dẫn dựng sạch, tài khoản seed demo, contract, test report, demo script và giới hạn chưa đạt.
8. Chỉ đánh dấu chức năng hoàn thành sau implementation + kiểm thử theo [ACCEPTANCE.md](ACCEPTANCE.md); thư mục/diagram không thay bằng chứng.

## 12. Giới hạn và rủi ro

### 12.1. Giới hạn thiết kế

- Một cơ sở, Customer/Admin, theo đêm, một phòng/booking; có ghi nhận nhận/trả phòng thực tế theo mục 5.5 và chỉ cho thuê theo đêm.
- Clean/Hexagonal theo khung entrypoints/core/data cho backend nghiệp vụ. Thiết kế hiện hành chưa bổ sung CQRS, Circuit Breaker, Bulkhead hoặc kiến trúc nội bộ khác nhau theo service.
- Một PostgreSQL server và một RabbitMQ instance trong demo; không cam kết HA hạ tầng/SLA thương mại.
- Payment dùng SePay sandbox; quyền hoàn Live phải xác minh riêng. Kết quả provider không thay nghiệm thu ứng dụng.
- Đây là đặc tả mục tiêu; mã ứng dụng, migration, OpenAPI thực thi và kiểm thử hệ thống chưa có trong repository.

### 12.2. Rủi ro và biện pháp

| Rủi ro | Biện pháp thiết kế / kiểm chứng |
| --- | --- |
| Cấp trùng theo khoảng ngày | DB constraint, local transaction và test nhiều Inventory instances |
| Callback chậm/mất | Receipt bền, đối soát, xử lý tiền muộn và callback xác thực |
| Refund timeout | Intent/key bền trước POST, lookup/retry cùng key, không báo hoàn xong khi chưa rõ |
| Sai mapping webhook/API ID | Namespace/alias đa trường, không unique reference, review khi mơ hồ |
| Confirm cạnh tranh expiry/release | Quyết định tại Inventory dưới khóa, closed proof trước refund booking thất bại |
| Khoản thu thừa làm sai booking confirmed | Review theo receipt độc lập, không release hoặc hoàn nhầm allocation |
| Hợp đồng lệch giữa thành phần | Contract tests/versioning, mã yêu cầu ổn định, use cases/acceptance đồng bộ |
