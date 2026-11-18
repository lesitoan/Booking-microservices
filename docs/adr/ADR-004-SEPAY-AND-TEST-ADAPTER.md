# ADR-004 — SePay sandbox và tạo lỗi xác định

## Trạng thái

Quyết định của thiết kế 0.3, dựa trên spike ngày 18/11/2026. Chưa có integration đầy đủ Booking/Saga.

## Bối cảnh

Thử nghiệm tích hợp sử dụng SePay Test Mode. Vietcombank thử trước không refund được; tài khoản VietinBank doanh nghiệp sandbox thử tiếp đã refund succeeded và same-key trả cùng refund_id. Kịch bản nghiệm thu decline trước khi thu tiền cần được kích hoạt xác định, không thể coi thiếu webhook là bank decline.

## Quyết định

SePayTransferAdapter trong Payment, dùng bank-transfer Webhooks/API v2 sandbox cho nhận tiền/refund. Khách chuyển khoản qua QR; PreparePayment không là charge. Một account sandbox của cơ sở duy nhất, không chia tiền cho đối tác. Test adapter trong profile riêng sinh decline/fault xác định cho nghiệm thu; không provider simulator thường trực/DB thứ năm.

Payment sở hữu attempt, receipt allocation, namespace/alias provider IDs, review, refund intent/key và reconcile. Refund status lấy từ API; outgoing webhook không tự chứng minh refund đã xong. Live ngoài P0.

## Đánh đổi và giới hạn

Provider tăng tính thực tế nhưng có quota/độ trễ/điều kiện tài khoản. Cần adapter test để demo lỗi chắc chắn và test hàng loạt. Token/API Key không nằm trong shared package/frontend. Chưa kiểm chứng callback tự sinh từ refund, partial/concurrent/over-limit refunds hoặc Live; không tuyên bố đã hỗ trợ chỉ từ sandbox happy path.

## Kiểm chứng

Báo cáo spike (`tools/sepay-spike/RESULTS.md`, tài liệu local, không đi kèm Git); AT-12/13/26–39/50/60 cho ứng dụng sau triển khai. Cấu trúc mã sandbox hiện tại ở spike là BK + 4 chữ số; mã dự kiến BK + 8 chữ số của ứng dụng phải được cấu hình/test riêng, không được coi cấu hình spike là cấu hình nhận diện của ứng dụng.
