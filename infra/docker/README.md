# Docker

Một `compose.yaml` tại root ghép hệ thống. Dockerfile và build context nằm riêng trong `apps/<service>`. Build một service: `docker compose --env-file config/test/.env build inventory`. Chạy local: `pnpm infra:env test`, rồi `docker compose --env-file config/test/.env up -d --build --wait`. Xem [Development](../../docs/DEVELOPMENT.md).

`pnpm infra:env dev` tạo/nâng cấp env đầy đủ tại từng service và topology tại `config/dev/.env`. Runtime không nhận JWT/CORS/service secret từ file chung; Compose chỉ ánh xạ mạng và gắn CA. API và job migration đọc cùng file env của service, dùng cùng một tài khoản database.
