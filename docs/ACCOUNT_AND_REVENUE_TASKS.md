# Hồ sơ khách, quản lý tài khoản và doanh thu

## Quyết định triển khai

- Identity sở hữu tài khoản, mật khẩu, phiên đăng nhập và nhật ký thao tác tài khoản. Booking sở hữu trạng thái đơn và quyền tạo đơn tại thời điểm khóa khách.
- Gateway khai báo tuyến public. Các service kiểm tra phiên với Identity qua mạng nội bộ. Identity gọi Booking bằng JWT nội bộ có quyền giới hạn khi khóa hoặc mở khóa. Các service sử dụng database đã được phân quyền theo kiến trúc hiện tại.
- Thống kê ghi nhận tiền của đơn đã xác nhận theo ngày tạo đơn tại Việt Nam. Khi hủy thành công, số phải hoàn điều chỉnh ngày đặt gốc. Hoàn tiền thành công cập nhật số đã hoàn; doanh thu ròng vẫn trừ theo số phải hoàn.

## Thực hiện

- [x] Migration Identity cho phiên bản phiên, trạng thái tài khoản và audit quản trị. API xem hồ sơ và đổi mật khẩu, kiểm tra phiên ở các service.
- [x] Quản lý tài khoản khách và migration Booking cho chặn tạo đơn. Kiểm tra đơn đang hoạt động và chặn tạo trong cùng transaction, hỗ trợ thử lại thao tác bị gián đoạn.
- [x] API thống kê theo ngày, tuần, tháng và khoảng tùy chọn từ dữ liệu Booking hiện có.
- [x] Build từng image, push Docker Hub và gỡ tag local. Sao lưu hai DB, chạy migration và lên bản phát hành EC2 [b34045c](DEPLOY_BACKEND_TASKS.md#bản-phát-hành-b34045c-ngày-28112026).
- [x] Web có hồ sơ, đổi mật khẩu, quản lý khách hàng và biểu đồ doanh thu.
- [x] Kiểm tra web local với API EC2. Cập nhật tài liệu chạy, kiến trúc, OpenAPI, use cases và tiêu chí nghiệm thu.

## Kết quả kiểm tra

- 21 kiểm tra hợp đồng, OpenAPI, tách service và cấu hình môi trường đều qua.
- Web qua TypeScript, lint các màn mới và production build.
- Qua proxy web local đến EC2, tài khoản khách thử có thể xem hồ sơ, đổi mật khẩu và đăng nhập lại. Access token cũ bị từ chối ở Identity và Booking, refresh cookie cũ bị từ chối khi refresh.
- Admin tạo, tìm, sửa, khóa và mở khóa khách thử. Khóa bị từ chối khi có đơn đang hoạt động. Trong ca cạnh tranh khóa với tạo đơn, khóa thắng và tái sử dụng token cũ để tạo đơn bị trả 401. Đơn chưa thanh toán của ca kiểm tra được hủy, hai tài khoản thử được khóa sau kiểm tra.
- Báo cáo EC2 trả cùng tổng theo ngày, tuần và tháng trên 18 đơn đã xác nhận, trong đó có hai đơn đã hủy sau xác nhận. Kiểm tra tổng các kỳ và công thức doanh thu ròng qua API. Dùng dữ liệu đã có để kiểm tra báo cáo.
- Trên trình duyệt, đã đăng nhập Admin để tải danh sách khách và mở form thêm khách, thử khoảng tùy chọn và gộp tuần trong thống kê. Đăng nhập bằng tài khoản khách thử để kiểm tra hồ sơ và form đổi mật khẩu, còn việc đổi mật khẩu được xác minh qua API với tài khoản thử khác.
