# Web frontend

**Kế hoạch: Next.js App Router + TypeScript, Redux Toolkit + React Redux, RTK Query và Tailwind/shadcn. Chưa bootstrap hoặc viết code FE.**

Ứng dụng Customer/Admin cho một cơ sở khách sạn/homestay. Thiết kế tông sáng, ảnh phòng lớn, xanh dương là màu chủ đạo; Admin gọn và ưu tiên thao tác. Áp dụng skill UI/UX local đã cài. Button, Input, DatePicker và các primitive dùng một bộ cấu hình chung cho toàn FE. Màn hình chia component theo vùng chức năng; logic được đưa vào custom hook, Context, Redux hoặc RTK Query theo đúng phạm vi.

Xem [kế hoạch frontend](docs/FRONTEND_PLAN.md) để duyệt stack, cấu trúc thư mục, luồng nghiệp vụ và các mốc triển khai. Giai đoạn hiện tại chưa triển khai kiểm thử FE; các lệnh và thư mục trong kế hoạch là dự kiến.

Frontend chỉ gọi Gateway. Schema API là snapshot riêng của web; không import source backend. Access token trong memory, refresh cookie HttpOnly; backend quyết định trạng thái đặt phòng/thanh toán và quyền truy cập.

Chỉ bắt đầu cài dependency và viết code sau khi người dùng duyệt kế hoạch.
