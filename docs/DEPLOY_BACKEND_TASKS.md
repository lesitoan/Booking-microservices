# Triển khai Booking BE lên EC2

## Điều kiện trước khi triển khai

- [ ] Ghi nhận commit làm bản phát hành. Kiểm tra Git, Docker Desktop và kiến trúc CPU EC2.
- [ ] Xác nhận kết nối SSH, dung lượng EC2, trạng thái PostgreSQL và RabbitMQ đang chạy, cổng ingress và DNS của `api-booking.mediconnect.io.vn`.
- [ ] Chuẩn bị tệp môi trường riêng theo service và CA dành cho kết nối TLS đến hạ tầng. Giữ các tệp này ngoài Git và ngoài Docker image.
- [ ] Kiểm tra cấu hình sao lưu PostgreSQL và lưu lại thông tin bản phát hành đang chạy, nếu có. Các migration phải tương thích với dữ liệu hiện hành.

## Phát hành image từ local

- [ ] Dùng commit SHA rút gọn làm tag cố định. Phát hành lần lượt Identity, Inventory, Booking, Payment và API Gateway lên Docker Hub namespace `lesitoan`.
- [ ] Với từng service, build từ context `apps/<service>`, push `lesitoan/booking-<service>:<sha>`, ghi nhận digest rồi xóa đúng tag vừa push ở local. Chỉ bắt đầu image tiếp theo khi bước xóa hoàn tất.

## Chạy trên EC2

- [ ] Dùng cấu hình Compose của bản phát hành và tham chiếu năm image từ Docker Hub. Pull image trên EC2 và dùng `--no-build` khi chạy.
- [ ] Chạy bốn migration bằng đúng cấu hình DB của từng service. Kiểm tra exit code trước khi công bố API.
- [ ] Xác nhận Identity, Inventory, Booking, Payment, Gateway và edge sẵn sàng. Dùng PostgreSQL và RabbitMQ hiện có, giữ nguyên dữ liệu và volumes.
- [ ] Định tuyến HTTPS cho hostname Booking qua reverse proxy tới edge bind loopback. Kiểm tra chứng chỉ origin phù hợp với chế độ TLS của Cloudflare.

## Kiểm tra từ frontend local

- [ ] Kiểm tra `/health/ready` và API đọc ứng dụng qua HTTPS công khai.
- [ ] Khởi động frontend local với `API_GATEWAY_URL=https://api-booking.mediconnect.io.vn`. Mở danh sách phòng, xác minh phòng được tải từ EC2. Nếu có tài khoản kiểm thử phù hợp, kiểm tra đăng nhập hoặc trang đọc có bảo vệ.
- [ ] Ghi lại tag, digest, kết quả kiểm tra và các bước còn thiếu. Nếu cần rollback, tái triển khai bản image và cấu hình trước đó sau khi xác minh tương thích migration. Không xóa volumes để rollback.
