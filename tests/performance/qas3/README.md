# QAS-3 — Đọc lịch trong lúc khách đặt phòng và thanh toán

QAS-3 dùng backend Docker local `booking-test` tại `127.0.0.1:18080` cùng với web, integration và QAS-1. PostgreSQL lưu thời điểm commit, Inventory chạy hai replica, Payment dùng adapter test.

## Chạy trên PowerShell

Từ thư mục gốc chạy `npm run local:up` khi cần bật backend. Trong các lần test tiếp theo, runner kết nối vào stack đang chạy và lưu kết quả riêng theo lần chạy.

```powershell
.\tests\performance\qas3\run.ps1 -Smoke
.\tests\performance\qas3\run.ps1
```

Để chạy lần lượt cả QAS-1 và QAS-3, dùng `.\tests\performance\run.ps1`. Thêm `-Smoke` để thử nhanh. Tránh chạy test tải hoặc test restart đồng thời khi lấy số đo nghiệm thu.

Kết quả lưu quota thực tế của Gateway trong `summary.json → gatewayRate`. Backend dùng chung mặc định dùng quota test (30.000 lượt đọc/phút/replica). Các lần chạy cũ trên 18081 dùng quota chuẩn (1.800/phút/replica). Tải đo 20 lượt/giây và điều kiện đạt giữ nguyên.

## Testcase đầy đủ

| Chỉ tiêu | Kịch bản và điều kiện đạt |
| --- | --- |
| Dữ liệu nền | 500 phòng benchmark, 10 reservation cho mỗi phòng. Báo cáo ghi cả số dòng fixture và tổng dữ liệu thực tế, gồm phòng mặc định và lịch sử các lần chạy trên volume test. |
| Lịch công khai | Warm-up 8 giây rồi chạy `GET /api/v1/availability-calendar` ở 20 RPS liên tục 5 phút. Mỗi request lấy một trang tối đa 20 phòng, trong khoảng 21 đêm. Đạt khi gửi đủ 6.000 lượt, p95 phản hồi 200 ≤ 500 ms, lỗi kỹ thuật < 1% và kết quả khớp lịch seed. |
| Tạo booking | 10 khách khác nhau lấy báo giá trước, dùng 10 phòng trống. Trong lúc tải đọc đang chạy, k6 gửi 10 luồng đặt. Cả 10 POST phải nhận HTTP 202, p95 ≤ 1.000 ms. |
| Khởi tạo thanh toán | Mỗi khách chờ giữ phòng rồi gọi POST pay. Cả 10 POST phải nhận HTTP 202, p95 ≤ 1.000 ms. |
| Hội tụ Saga | Test adapter đưa giao dịch vào Payment qua webhook của stack local. Cả 10 booking phải `CONFIRMED` trong cửa sổ có tải đọc. Thời gian từ commit biên lai hợp lệ đến commit xác nhận booking có p95 ≤ 5.000 ms. |

Script k6 dùng `constant-arrival-rate` cho lịch và `per-vu-iterations` cho booking. Hai loại request được thống kê riêng. p50, p95 và p99 dùng phương pháp xếp hạng gần nhất. Với 10 mẫu, p95 là mẫu lâu nhất. Số liệu HTTP 202 chỉ gồm các response đạt 202. Các luồng thiếu response hoặc không xác nhận sẽ làm trượt chỉ tiêu số lượng, kể cả khi p95 của các mẫu thành công đạt.

PostgreSQL của project này bật `track_commit_timestamp`. Mốc đầu lấy từ commit của `receipt_allocations`, cùng transaction với việc ghi biên lai. Mốc cuối lấy từ commit đã đổi Booking sang `CONFIRMED`, đối chiếu cùng transaction với bước xác nhận của Saga. Thiếu timestamp hay sai liên kết biên lai làm thiếu mẫu và trượt chỉ tiêu Saga. Thời điểm k6 đọc được trạng thái chỉ dùng để kiểm tra luồng đã hoàn tất trong lúc tải đọc đang chạy. [PostgreSQL về commit timestamp](https://www.postgresql.org/docs/17/functions-info.html#FUNCTIONS-COMMIT-TIMESTAMP) · [Tiêu chí nghiệm thu dự án](../../../docs/requirements/SRS.md#92-hiệu-năng--mục-tiêu-nghiệm-thu)

## Kết quả

Lưu theo lần chạy trong `test-results/qas3/<run-id>/`, thư mục đã được Git bỏ qua.

| File | Nội dung |
| --- | --- |
| `resources.json` | Quy mô dữ liệu, khoảng lịch, danh sách khách, phòng và báo giá thử |
| `calendar.jsonl` | Từng lượt đọc, HTTP status, độ trễ và đối chiếu dữ liệu |
| `bookings.jsonl` | Từng luồng tạo đơn và thanh toán, trạng thái cuối, ID biên lai và hai timestamp commit khi tìm thấy |
| `k6-summary.txt` | Thống kê kỹ thuật của k6 |
| `summary.json` | p50/p95/p99, lỗi, số luồng chạy cùng tải đọc và kết luận từng chỉ tiêu |

Tài khoản staging và giao dịch giả lập được sinh riêng cho mỗi lần chạy. Mật khẩu, access token và khóa webhook không đi vào file kết quả.
