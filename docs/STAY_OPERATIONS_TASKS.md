# Hủy đơn đã xác nhận và quản lý lưu trú

## Phạm vi

Mỗi đơn tiếp tục gắn với một phòng. Hủy áp dụng cho toàn bộ số đêm của đơn được chọn. Khách nhận phòng từ 12:00 và trả phòng trước 10:00 theo giờ Việt Nam. Giờ dự kiến được lưu trên từng đơn. Màn hình tạo phòng dùng giờ mặc định của cơ sở.

Khách gửi yêu cầu hủy khi đơn đã xác nhận và chưa nhận phòng. Tính tỷ lệ theo giờ DB tại thời điểm gửi. Từ 48 giờ trở lên hoàn 100%, từ 24 giờ đến dưới 48 giờ hoàn 80%, dưới 24 giờ hết hạn gửi yêu cầu. Admin duyệt theo số tiền đã chốt hoặc từ chối kèm lý do. Phòng tiếp tục được giữ trong thời gian chờ duyệt.

Admin có thể hủy trực tiếp đơn đã xác nhận và chưa nhận phòng, chọn hoàn 100% hoặc 0% và ghi lý do. Lễ tân ghi nhận thời điểm khách thực tế nhận hoặc trả phòng. Trả sớm vẫn giữ lịch ban đầu trong phạm vi hiện tại.

## Các mốc triển khai

- [x] **L01 — Migration Booking.** Thêm giờ dự kiến và giờ thực tế, điền giờ dự kiến cho đơn cũ theo ngày lưu trú và múi giờ Việt Nam. Thêm bảng yêu cầu hủy và ràng buộc chống hai yêu cầu đang chờ trên một đơn. Kiểm tra chạy mới, nâng cấp từ dữ liệu cũ và chạy lại trên PostgreSQL local.
- [x] **L02 — Booking và Gateway.** Tính quyền thao tác và số tiền hoàn trên backend. Thêm API khách gửi yêu cầu, admin duyệt hoặc từ chối, hủy trực tiếp, nhận và trả phòng. Khóa dòng booking khi thay đổi để xử lý yêu cầu đồng thời. Dùng audit và idempotency hiện có.
- [x] **L03 — Inventory và Payment.** Bổ sung lệnh giải phóng phòng dành cho hủy đơn đã xác nhận. Sau khi có kết quả giải phóng, Booking mới yêu cầu Payment hoàn theo khoản thu gốc. Hoàn 0% kết thúc ở Booking. Hoàn 80% và 100% dùng worker và khóa chống trùng hiện có. Kết quả hoàn tiền được cập nhật riêng với trạng thái hủy.
- [x] **L04 — Web khách và admin.** Khách xem hạn, số tiền, lý do và trạng thái hủy/hoàn. Admin có bộ lọc lưu trú và chờ duyệt, xác nhận thao tác trên chi tiết đơn. Cập nhật OpenAPI và tạo lại kiểu dữ liệu web.
- [x] **L05 — Nghiệm thu.** Kiểm tra mốc 48 giờ/24 giờ, duyệt muộn, từ chối, hủy hoàn 0%/80%/100%, giải phóng toàn bộ khoảng ngày, một đơn khác của cùng khách, nhận/trả phòng, duyệt hủy đồng thời với check-in và chống hoàn trùng. Kiểm tra hồi quy luồng giữ phòng, thanh toán và hoàn tiền cũ.

## Môi trường kiểm thử

- PostgreSQL, RabbitMQ và backend chạy trong môi trường local riêng. Dùng adapter thanh toán test để kiểm các bước nội bộ.
- SePay Test Mode của VietinBank đuôi 0003 đã xác minh API hoàn thành công 80.000 đ và 100.000 đ trên hai khoản thu giả lập 100.000 đ. Gửi lại cùng khóa trả lại đúng lệnh cũ.
- Mỗi mốc chỉ đánh dấu hoàn tất sau khi có kết quả kiểm tra. Migration trên DB thật và triển khai lên server chờ duyệt sau nghiệm thu.

## Kết quả nghiệm thu local

- Migration Booking chạy thành công trên schema trống và schema đã có đơn. Đơn cũ được điền giờ dự kiến theo múi giờ Việt Nam. Kiểm tra chạy lại migration, chặn hai yêu cầu hủy đang hoạt động và chặn trả phòng trước nhận phòng.
- Bài E2E chạy qua Gateway, PostgreSQL, RabbitMQ và adapter test. Đã kiểm tra từ chối hủy, giữ tỷ lệ khi duyệt muộn, giải phóng phòng, hoàn 0%/80%/100%, lỗi hoàn tiền, phân quyền, gửi lặp, admin nhận/trả phòng và tranh chấp check-in với hủy trực tiếp. Các ca hồi quy giữ phòng, hủy trước thanh toán, từ chối thanh toán và hoàn khoản thu thừa cũng đạt.
- Web qua kiểm tra kiểu dữ liệu, lint và build. Trên trình duyệt, khách gửi yêu cầu hủy, admin duyệt hoàn 80% và khách xem kết quả. Admin ghi được cả giờ nhận và giờ trả, và nút hủy tự ẩn sau nhận phòng.

## Triển khai sau khi được duyệt

Chốt thời gian triển khai, sao lưu DB Booking và tạm ngừng tạo đơn trong lúc đổi phiên bản. Migration `007_stay_operations.sql` yêu cầu Booking mới ghi đủ hai cột giờ dự kiến khi tạo đơn. Nâng Inventory và Payment trước khi bật API mới của Booking/Gateway để các consumer hiểu message hủy và hoàn. Sau khi chạy migration và kiểm tra backend, phát hành web cùng contract mới. Kiểm tra readiness và dữ liệu trước khi mở lại luồng tạo đơn.
