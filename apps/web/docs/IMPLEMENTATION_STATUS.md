# Tiến độ FE — 20/11/2026

## Đã triển khai

- Backend dev sandbox chạy bằng Compose với cấu hình độc lập `apps/<service>/.env.dev`, Gateway cổng 18080; Next.js FE cổng 3001, proxy cùng origin /api/v1.
- Next.js độc lập với package-lock/env/snapshot OpenAPI riêng; TypeScript strict, Redux Toolkit và RTK Query.
- Store riêng theo Provider; token memory, refresh cookie HttpOnly/mutex; xóa cache khi hết phiên/đổi tài khoản/đăng xuất.
- Bộ UI dùng chung và token xanh dương: Button, Input/Textarea, Badge, Card, Select, DateRangePicker, Dialog, Pagination, TextField, loading/empty/error. Trang /design-system xem component thật.
- Bố cục A được triển khai theo lựa chọn “4 item nằm ngang”: 4 cột desktop, 2 tablet, 1 mobile. Seed BE hiện có 2 phòng, chưa có ảnh; không thêm phòng/ảnh giả vào dữ liệu thật.
- Customer: tìm phòng theo URL ngày/số khách; chi tiết; đăng ký/đăng nhập/đăng xuất và session gate; báo giá từng đêm, hạn báo giá; tạo booking với Idempotency-Key; lịch sử/lọc/phân trang; chi tiết và polling trạng thái; hủy có xác nhận.
- Payment UI: bắt đầu thanh toán theo allowedActions; QR/thông tin từ Payment API; đóng hướng dẫn khi hết hạn; nút kiểm tra có cooldown 30 giây; hiển thị đối soát/hoàn tiền do API cung cấp. Chỉ backend xác nhận trạng thái.

## Đã kiểm chứng

- Lint, TypeScript, production build và proxy property thật qua Gateway.
- Kiểm tra trình duyệt local: Select, lịch, Dialog; desktop 4 cột, mobile 375px không tràn ngang.
- Luồng Customer thực tế: đăng ký tài khoản thử local → đăng nhập → báo giá → booking được giữ → hủy thành công → reload khôi phục phiên → lịch sử → đăng xuất. Booking thử đã hủy để giải phóng phòng. Không có lỗi page runtime trong lượt này. Kiểm tra responsive cuối đã sửa đường chia footer và cho header mobile xếp hai hàng có chủ đích. HTTP 401 của refresh khi trình duyệt chưa có cookie là trạng thái guest bình thường, không phải lỗi kết nối.
- Ngày 20/11: FE đã hiện QR sandbox thật từ Payment và kiểm tra mobile 375px không tràn ngang. Mô phỏng đúng số tiền/mã qua SePay, callback HTTPS trả 201, Payment RECEIVED/có allocation, Booking CONFIRMED, web tự hiển thị Đã xác nhận và ẩn QR. Không có page runtime error. CLI listen 0.1.9 trả 401 nên dùng HTTPS proxy chỉ mở webhook; request không khóa vẫn bị từ chối 401 và API khác qua tunnel trả 404. Các ca hoàn tiền của backend đã được kiểm chứng ngày 19/11 trong báo cáo API; không lặp lại toàn bộ ca hoàn trong mốc FE này.
- Không thêm bộ kiểm thử tự động hoặc dependency test vào FE theo yêu cầu.

## Phần còn lại của kế hoạch

- Admin hồ sơ, phòng/giá/lịch, Saga/review/refund.
- Docker FE và cập nhật Compose khi các màn chính đã sẵn sàng.

Mốc nền tảng: commit 94970d5. Wireframe tham khảo A/B/C ở http://localhost:3901 nằm ngoài source, chứa nội dung minh họa; ảnh Pexels trong wireframe không phải ảnh cơ sở.

## Chạy lại sandbox đúng môi trường

Từ root dùng `node infra/docker/start-sandbox.mjs --https`, giữ terminal mở; FE dùng `npm run dev` trong apps/web. Cấu hình/token sandbox cũ được tái sử dụng, không tạo lại tài khoản/token. Bộ test nội bộ dừng nhưng volume/dữ liệu giữ nguyên. Xem [hướng dẫn thanh toán sandbox](SANDBOX_PAYMENT.md).
