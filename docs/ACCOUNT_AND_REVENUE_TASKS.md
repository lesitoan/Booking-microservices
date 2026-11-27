# Hồ sơ khách, quản lý tài khoản và doanh thu

## Quyết định triển khai

- Identity sở hữu tài khoản, mật khẩu, phiên đăng nhập và nhật ký thao tác tài khoản. Booking sở hữu trạng thái đơn và quyền tạo đơn tại thời điểm khóa khách.
- Gateway khai báo tuyến public. Các service kiểm tra phiên với Identity qua mạng nội bộ. Identity gọi Booking bằng JWT nội bộ có quyền giới hạn khi khóa hoặc mở khóa. Không truy vấn chéo DB.
- Thống kê ghi nhận tiền của đơn đã xác nhận theo ngày tạo đơn tại Việt Nam. Khi hủy thành công, số phải hoàn điều chỉnh ngày đặt gốc. Hoàn tiền thành công cập nhật số đã hoàn, tránh trừ hai lần.

## Task

- [ ] Thêm migration Identity cho phiên bản phiên, trạng thái tài khoản và audit quản trị. Thêm đổi mật khẩu và kiểm tra phiên hiện hành cho các API được bảo vệ.
- [ ] Thêm quản lý tài khoản khách và migration Booking cho chặn tạo đơn. Kiểm tra đơn đang hoạt động và chặn tạo trong cùng transaction. Cho phép thử lại thao tác bị gián đoạn.
- [ ] Thêm API thống kê theo ngày, tuần, tháng và khoảng ngày tùy chọn từ dữ liệu Booking hiện có.
- [ ] Kiểm tra OpenAPI, kiểm thử quyền, thu hồi phiên, khóa đồng thời và doanh thu hoàn tiền. Commit backend theo tính năng.
- [ ] Build từng image bị thay đổi, push Docker Hub và xóa image local sau khi push. Sao lưu DB chịu ảnh hưởng, chạy migration rồi cập nhật service trên EC2.
- [ ] Làm hồ sơ khách, đổi mật khẩu, quản lý người dùng và biểu đồ doanh thu trên web.
- [ ] Kiểm tra web local với API EC2. Đối chiếu lại tài liệu kiến trúc, API và vận hành. Commit theo tính năng, sau đó push main.
