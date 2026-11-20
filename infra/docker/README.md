# Docker

Một `compose.yaml` tại root ghép hệ thống. Dockerfile và build context nằm riêng trong `apps/<service>`. Build một service: `docker compose --env-file config/test/.env build inventory`. Chạy local: `node infra/docker/prepare-env.mjs test`, rồi `docker compose --env-file config/test/.env up -d --build --wait`. Cần thêm origin web vào Identity/Gateway theo [SETUP](../../docs/SETUP.md). Web chưa nằm trong Compose. Xem [Development](../../docs/DEVELOPMENT.md).

`node infra/docker/prepare-env.mjs dev` tạo/nâng cấp env đầy đủ tại từng service và topology tại `config/dev/.env`. Runtime không nhận JWT/CORS/service secret từ file chung; Compose chỉ ánh xạ mạng và gắn CA. API và job migration đọc cùng file env của service, dùng cùng một tài khoản database.

Profile test dùng hạ tầng local và test adapter, không tạo QR. Profile dev chỉ sinh mẫu/key, để trống DB/broker khi cài mới, cần cấu hình hạ tầng riêng; sandbox không phải cấu hình tự có từ Git. config/test và config/dev là project/DB khác nhau, thường trùng cổng 18080 khi demo nên không chạy đồng thời cùng cổng.
