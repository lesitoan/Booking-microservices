# ADR-002 — Bảo vệ lịch phòng tại PostgreSQL

## Trạng thái

Đã triển khai migration/constraint tại Inventory và kiểm thử cạnh tranh. Xem [báo cáo API](../API_ACCEPTANCE_REPORT.md) và [báo cáo tách service](../SERVICE_ISOLATION_REPORT.md) theo từng mốc.

## Bối cảnh

Booking phòng khác tồn kho một số nguyên: cùng tài nguyên có thể bán cho hai khoảng giáp ngày nhưng không cho hai khoảng chung đêm. Hai request và nhiều Inventory instances có thể cùng đọc “còn trống”.

## Quyết định

Khách chọn phòng vật lý; stay `[checkIn,checkOut)`. Inventory sở hữu quote/intent/reservation. Dùng local transaction, lock order thống nhất, kiểm tra deadline sau khi lấy khóa và exclusion constraint theo room + range cho active states. Hold là bản ghi có hạn, không giữ DB lock trong thời gian thanh toán.

Expire bằng transition dưới khóa; không dựa vào index tự đổi khi đồng hồ trôi. Release-before-Hold lưu tombstone. Confirm và expiry/release được serialize ở cùng nguồn thẩm quyền.

## Đánh đổi

Khóa room ngắn là cơ chế đơn giản nhưng có thể serialize cả các stay không giao nhau của cùng phòng. PostgreSQL-specific constraint cần migration SQL và integration tests thật. Đổi DB sau này phải thiết kế lại cơ chế bảo vệ, không chỉ thay ORM driver.

## Phương án đã cân nhắc

Mutex RAM không bảo vệ nhiều instance. Redis distributed lock thêm dependency và vẫn cần bảo vệ state khi TTL lock hết hạn. Chỉ check availability trước insert có race. Pool room-type tăng bài toán phân phòng nên ngoài P0.

## Kiểm chứng

AT-14–17/22–27/40, 2 Inventory instances, nhiều vòng độc lập, kiểm tra DB không overlap. [PostgreSQL range constraints](https://www.postgresql.org/docs/current/rangetypes.html#RANGETYPES-CONSTRAINT).
