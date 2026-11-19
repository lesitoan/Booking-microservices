# Tiến độ FE — 20/11/2026

## Đã hoàn thành mốc nền tảng

- Chạy Docker Compose backend local; Gateway /health/ready báo UP, property/rooms đọc được dữ liệu seed.
- Khởi tạo Next.js độc lập với package-lock, env và snapshot OpenAPI riêng.
- Store theo Provider, session memory, refresh cookie/mutex, reset cache theo phiên.
- Endpoint RTK Query cho auth, property/rooms/quote, booking và payment. Endpoint chưa đồng nghĩa màn nghiệp vụ đã hoàn thành.
- Bộ UI xanh dương dùng chung: Button, Input/Textarea, Badge, Card, Select, DateRangePicker, Dialog, form field và lỗi API.
- Hook countdown và idempotent action cho các luồng sẽ triển khai tiếp.
- Trang /design-system dùng component thật và đọc hồ sơ cơ sở qua Gateway.

## Đang chờ quyết định bố cục

Ba wireframe A/B/C ở server preview tạm http://localhost:3901, nằm ngoài source web. Có màn tìm phòng, booking và Admin cho mỗi hướng. Dữ liệu ngày, tổng tiền, trạng thái và ảnh trong wireframe là minh họa; không tạo booking hoặc thanh toán. Ảnh Pexels minh họa không phải ảnh cơ sở.

Skill UI/UX yêu cầu chọn wireframe trước khi dựng các màn chính. Đề xuất A: lưới phòng, booking có tóm tắt bên cạnh, Admin sidebar.

## Còn lại

- Auth forms/route guard; Customer tìm phòng, chi tiết, quote, tạo booking.
- Booking detail, polling, payment, lịch sử và trạng thái bất đồng bộ.
- Admin hồ sơ, phòng/giá/lịch, Saga/review/refund theo API.
- Docker FE và tài liệu vận hành khi các màn chính đã sẵn sàng.

Chưa thêm kiểm thử tự động FE theo yêu cầu. Kiểm tra hiện tại gồm lint, TypeScript, production build, proxy Gateway và xem responsive/component bằng trình duyệt.
