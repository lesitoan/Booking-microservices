# Contracts thuộc service

Schema HTTP và message v1 tại đây thuộc riêng service này. Runtime/build không import schema hoặc source ngoài thư mục service. Bên gửi và bên nhận giữ bản wire của mình; thay đổi phải giữ tương thích hoặc phát hành version mới.

OpenAPI xuất tại `docs/openapi.json`; chạy `npm run build` rồi `npm run openapi`. Gateway dùng snapshot JSON trong `docs/upstreams`, không import validator của backend khác. Kiểm thử hệ thống đối chiếu các artifact độc lập.
