# Tiến độ FE — 20/11/2026

## Đã triển khai

- Backend Compose local khỏe, Gateway cổng 18080; Next.js FE cổng 3001, proxy cùng origin /api/v1.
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
- Chưa chạy giao dịch/chuyển tiền hoặc giả lập webhook SePay để nghiệm thu end-to-end thanh toán. QR/payment UI đã nối API; đây chưa phải bằng chứng đã đối soát tiền thành công.
- Không thêm bộ kiểm thử tự động hoặc dependency test vào FE theo yêu cầu.

## Phần còn lại của kế hoạch

- Admin hồ sơ, phòng/giá/lịch, Saga/review/refund.
- Nghiệm thu thanh toán sandbox với cấu hình Payment/provider của người dùng.
- Docker FE và cập nhật Compose khi các màn chính đã sẵn sàng.

Mốc nền tảng: commit 94970d5. Wireframe tham khảo A/B/C ở http://localhost:3901 nằm ngoài source, chứa nội dung minh họa; ảnh Pexels trong wireframe không phải ảnh cơ sở.
