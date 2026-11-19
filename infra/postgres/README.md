# PostgreSQL

`init.sh` tạo bốn database với role runtime/migration riêng cho local. Migration runner thuộc `apps/<service>/src/cli/migrate.ts`; mỗi job Compose chỉ nhận URL migration của database đó. Cấu hình local dùng một PostgreSQL instance với bốn database, có thể chuyển từng database sang instance khác qua URL. Không dùng ORM synchronize để thay schema tự động.
