# Tiến độ frontend

## Customer

| Màn hình | Chức năng đang chạy |
| --- | --- |
| Trang chủ `/` | Lọc theo ngày, sức chứa hoặc cả hai. Danh sách tải thêm 4 phòng/lần. Lịch tuần/tháng công khai chỉ hiện ngày hôm nay trở đi. |
| Chi tiết `/rooms/[id]` | Xem nhiều ảnh khi phòng có ảnh, xem lịch riêng của phòng, chọn ngày liên tiếp rồi xin báo giá. Lịch không giữ phòng. |
| Đặt phòng của tôi `/bookings` | Lọc theo trạng thái, tải 5 đơn/lần bằng nút Xem thêm. |
| Chi tiết `/bookings/[id]` | Hiện mã phòng theo snapshot, giờ nhận/trả dự kiến và thực tế, mã nhận phòng của khách và tiến trình thanh toán. Khách đủ điều kiện có thể yêu cầu hủy, xem lịch sử đối soát và hoàn tiền. |
| Hồ sơ `/profile` | Xem tên, email và đổi mật khẩu. Sau khi đổi, web xóa phiên hiện tại và đưa khách đến màn đăng nhập. |

Access token nằm trong store bộ nhớ. Trình duyệt khôi phục phiên bằng refresh cookie HttpOnly. API vẫn kiểm tra quyền sở hữu và thời hạn phiên. QR, kết quả thanh toán và các trạng thái phục hồi lấy từ backend. UI hiển thị loading khi chờ thông tin QR và thông báo thành công khi Booking xác nhận.

## Admin

| Màn hình | Chức năng đang chạy |
| --- | --- |
| Tổng quan `/admin` | Phòng đang mở, giao dịch cần kiểm tra, hoàn tiền chờ xử lý và lịch ngắn. |
| Phòng, giá và cơ sở `/admin/rooms`, `/admin/property` | Tạo, sửa, lưu trữ, bật lại phòng, chỉnh giá theo ngày và cập nhật cơ sở. |
| Lịch `/admin/calendar` | Lịch tuần, trạng thái giữ/đã đặt/lưu trú từ API. Ô có booking hỗ trợ mở đơn tương ứng. |
| Đặt phòng `/admin/bookings` | Tất cả đơn, khách đến hôm nay, đang lưu trú, khách trả hôm nay và chờ duyệt hủy. Lễ tân dùng mã khách cung cấp để check-in. |
| Thanh toán `/admin/payments` | Đối soát, xử lý giao dịch cần kiểm tra và theo dõi hoàn tiền. Chi tiết hoàn tiền hiển thị mã tra cứu SePay nếu có. |
| Khách hàng `/admin/users` | Xem, tìm kiếm, lọc, thêm, sửa, khóa và mở khóa tài khoản Customer. Nếu có đơn đang hoạt động, lỗi khóa đi kèm liên kết tới đơn. |
| Thống kê `/admin/statistics` | Xem tổng, biểu đồ và bảng doanh thu theo ngày, tuần, tháng hoặc khoảng tùy chọn. Tính theo ngày tạo đơn, giờ Việt Nam, với tiền hoàn đã duyệt trừ vào kỳ gốc sau khi hủy hoàn tất. Màn đang mở tự tải lại mỗi 15 giây. |

## Chạy và kiểm chứng

- Web chạy độc lập bằng Next.js App Router, TypeScript và Redux Toolkit/RTK Query. `npm run dev` trong `apps/web` mở cổng 3001. Để test với EC2, đặt `API_GATEWAY_URL=https://api-booking.mediconnect.io.vn` và để `NEXT_PUBLIC_API_ORIGIN` trống.
- Với stack local test, Gateway mặc định cổng 18080 và Payment dùng adapter nội bộ. Để xem QR và mô phỏng giao dịch SePay, xem [hướng dẫn sandbox](SANDBOX_PAYMENT.md).
- Ngày 28/11/2026, TypeScript, lint các màn mới và production build đều qua. Trình duyệt local tải được hồ sơ đúng tài khoản, bảng khách hàng, form tạo tài khoản và doanh thu qua API EC2. Đã kiểm tra bộ lọc khoảng tùy chọn và gộp doanh thu theo tuần trên UI.
- Kiểm tra API của đổi mật khẩu, khóa/mở khóa, cạnh tranh khóa với tạo đơn và tổng hợp doanh thu ghi ở [task triển khai](../../../docs/ACCOUNT_AND_REVENUE_TASKS.md). Mốc này dùng dữ liệu sandbox đã có và một đơn chưa thanh toán để kiểm tra luồng khóa. Ca SePay đầu cuối ngày 20/11 và các ca hoàn tiền cũ nằm trong [báo cáo nghiệm thu](../../../docs/API_ACCEPTANCE_REPORT.md).
