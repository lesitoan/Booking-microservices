# PostgreSQL infrastructure

**Vị trí dự kiến, chưa có SQL/bootstrap.**

Thiết kế: `identity_db`, `inventory_db`, `booking_db`, `payment_db`; app role riêng, không quyền DB khác. Migration nghiệp vụ nằm trong app sở hữu, không một script trung tâm tự sửa bốn schema tùy ý.

Inventory cần range/exclusion constraint và transaction được kiểm thử thật. Không ORM auto-sync thay migration, không query/join/foreign key xuyên service. Một server local là chung failure domain, không HA.
