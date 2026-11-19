# Docker

Một `compose.yaml` tại root ghép hệ thống. Dockerfile và build context nằm riêng trong `apps/<service>`. Build một service: `docker compose --env-file config/test/.env build inventory`. Chạy local: `pnpm infra:env test`, rồi `docker compose --env-file config/test/.env up -d --build --wait`. Xem [Development](../../docs/DEVELOPMENT.md).
