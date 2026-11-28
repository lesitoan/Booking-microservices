# QAS-1 — 100 khách tranh cùng một phòng

Bộ kiểm thử nằm trong repository để đi cùng phiên bản Booking, Inventory, Compose và hợp đồng HTTP. File nguồn chỉ phục vụ kiểm thử. Mỗi lần chạy sinh tài khoản, phòng và kết quả riêng trong `test-results/qas1/<run-id>/`, thư mục đã được Git bỏ qua.

## Testcase

| Trường | Giá trị |
| --- | --- |
| Mã và mục tiêu | QAS-1, kiểm tra hệ thống không giữ trùng phòng |
| Điều kiện | Compose `booking-test` local. Hai Inventory replica dùng chung PostgreSQL và RabbitMQ. |
| Dữ liệu | 100 tài khoản Customer, một phòng, 20 khoảng ngày một đêm liền kề. Mỗi khách lấy báo giá riêng cho vòng đó. |
| Tạo tải | k6 chạy 100 VU, một POST Booking mỗi VU. Mỗi POST có một quote và Idempotency-Key riêng. Vòng sau bắt đầu khi vòng trước đã có kết quả và bằng chứng DB. |
| Kết quả API | Mỗi vòng có đúng 100 HTTP 202 và 100 booking ID khác nhau. Booking có đúng 1 `AWAITING_PAYMENT` và 99 `FAILED / ROOM_UNAVAILABLE`. |
| Kết quả Inventory | Truy vấn trực tiếp `inventory_db` thấy đúng một `HELD` cho khung ngày, khớp booking thắng, và 0 cặp `HELD/CONFIRMED` chồng ngày trên phòng thử. |
| Vận hành | Không có lỗi tiếp nhận, lỗi đọc trạng thái chưa hồi phục hoặc đơn treo. Kiểm tra danh sách container và bộ đếm restart trước/sau. Có thể dùng log PostgreSQL và Booking/Inventory để điều tra lỗi transaction. |

Bước chuẩn bị lấy báo giá theo nhóm 10 khách để tách tải nền khỏi đợt tranh phòng. Với lỗi HTTP 502, 503 hoặc 504, runner thử lại báo giá tối đa hai lần và lưu từng lỗi trong `summary.json`. Báo giá chưa giữ phòng. k6 vẫn gửi đủ 100 yêu cầu tạo đơn trong cùng đợt và mỗi yêu cầu chỉ gửi một lần.

HTTP 202 là bước tiếp nhận. Runner đọc trạng thái cuối qua Booking và kiểm lại reservation trong PostgreSQL để kết luận thắng/thua. `submissionSpreadMs` cho biết khoảng thời gian từ request đầu tới request cuối của vòng, phục vụ kiểm tra mức đồng thời. Chờ tối đa 15 giây tính từ lúc gửi request đầu vòng để quan sát kết quả. Đọc trạng thái theo nhóm tối đa 20 request. Lỗi kết nối, 502, 503 và 504 khi đọc được ghi trong `bookings.jsonl` và thử lại trong thời gian chờ. Khi hết thời gian, booking thiếu kết quả làm trượt vòng.

## File trong thư mục

- `testcase.json` lưu số khách, số vòng, khoảng ngày, thời gian chờ và kết quả mong đợi.
- `hold-race.js` là script k6 gửi các yêu cầu tạo booking đồng thời.
- `run.ps1` chạy testcase từ PowerShell và tự tìm k6.
- `run.cjs` tạo dữ liệu thông qua API hiện có, gọi k6 từng vòng, thu trạng thái Booking và truy vấn PostgreSQL.

## Chạy local

Cần Node.js 24+, k6 và bộ Compose test local. Trên Windows, `run.ps1` dùng k6 trên PATH hoặc tự tìm bản portable QAS-1 trong thư mục tạm. Nếu chưa có stack test, từ root repo chạy:

```powershell
npm run local:up
```

Chạy thử trước với 5 khách trong 2 vòng:

```powershell
.\tests\performance\qas1\run.ps1 -Smoke
```

Chạy QAS-1 đầy đủ với 100 khách trong 20 vòng:

```powershell
.\tests\performance\qas1\run.ps1
```

Runner kiểm tra dự án Compose, hai replica và địa chỉ Edge loopback trước khi tạo dữ liệu. Dùng volume test riêng vì mỗi lần chạy ghi tài khoản và booking xuống DB. Runner tạo một phòng khác cho lần chạy mới. Luồng dừng ở giữ phòng, chưa khởi tạo thanh toán.

## Tài nguyên và kết quả

| File sinh ở `test-results/qas1/<run-id>/` | Nội dung |
| --- | --- |
| `resources.json` | Admin dựng dữ liệu, danh sách ID/email khách, ID/mã phòng và khoảng ngày từng vòng |
| `bookings.jsonl` | Mỗi dòng là một lần thử, có vòng, khách, quote, booking, HTTP status, độ trễ, trạng thái cuối và reason code |
| `summary.json` | Phiên bản k6 và Git, kết quả 1 thắng/99 thua theo vòng, bằng chứng PostgreSQL, bộ đếm restart và kết luận đạt/trượt |

Mật khẩu và access token không có trong các file bằng chứng. Token chỉ được chuyển cho k6 qua file tạm của vòng đang chạy, rồi file được xóa. Nếu bài dừng giữa chừng, mở `summary.json` và các dòng đã ghi trong `bookings.jsonl` để xác định vòng và booking cần xem.

Cách vận hành stack xem [Development](../../../docs/DEVELOPMENT.md). Tham chiếu [AT-14](../../../docs/requirements/ACCEPTANCE.md) và [Per VU iterations của Grafana k6](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/per-vu-iterations/).
