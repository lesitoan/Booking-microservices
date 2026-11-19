# PostgreSQL

`init.sh` tạo bốn database, mỗi database thuộc một tài khoản service. API và migration cùng dùng `*_DATABASE_URL`; tài khoản có quyền DDL và đọc/ghi trong database của mình. Không dùng superuser cho API. Migration runner thuộc từng service; không bật ORM synchronize.

Với dữ liệu đã có từ cấu hình hai tài khoản, generator giữ URL của schema owner làm URL chung, không sửa dữ liệu hoặc xóa role cũ. Cài mới dùng một role `<service>_app`, hoặc tên trong `*_DB_USER` của cấu hình hạ tầng.
