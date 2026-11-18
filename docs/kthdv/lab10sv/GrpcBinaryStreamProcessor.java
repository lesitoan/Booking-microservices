package com.university.engine;

import com.university.model.Product;

import java.io.ByteArrayOutputStream;
import java.util.List;

public class GrpcBinaryStreamProcessor {

    /**
     * TODO 2: MÃ HÓA PROTOBUF VARINT BINARY ENCODING
     */
    public byte[] encodeProtobufTagAndVarint(int fieldNumber, int wireType, long value) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        // Trước mỗi giá trị dữ liệu trong Protobuf luôn có 1 Byte Tag Header định danh:
        int tag = (fieldNumber << 3) | wireType;
        /*
         * fieldNumber << 3: Dịch số thứ tự thuộc tính (Field ID trong file
         * `.proto`) sang trái 3 bits để dành 3 bits cuối cho Wire Type.
         * wireType (Kiểu mã hóa nhị phân):
         * 0 (Varint): Dùng cho `int32`, `int64`, `bool`.
         * 1 (64-bit): Dùng cho `double`, `fixed64`.
         * 2 (Length-delimited): Dùng cho `String`, `embedded message (Object)`,
         * `bytes`.
         * 5 (32-bit): Dùng cho `float`, `fixed32`.
         */
        while ((tag & ~0x7F) != 0) {
            out.write((tag & 0x7F) | 0x80);
            tag >>>= 7;
        }
        out.write(tag & 0x7F);

        // >>> SINH VIÊN HOÀN THIỆN MÃ HÓA GIÁ TRỊ (VALUE) TẠI ĐÂY THEO HƯỚNG DẪN SAU
        // <<<
        /*
         * #### Phân tích các phép toán Bitwise trong thuật toán Protobuf Varint Binary
         * Encoding (Variable-length Quantity):
         * 
         * 1. while ((value & \~0x7FL) != 0):
         * `0x7F` trong nhị phân là `0000...01111111` (7 bit 1 ở cuối).
         * `~0x7FL` (Phép NOT đảo bit) là `1111...10000000` (Tất cả bit = 1, trừ 7 bit
         * cuối = 0).
         * Phép `& ~0x7FL` dùng để kiểm tra xem `value` có lớn hơn 127 hay không
         * (tức là còn dữ liệu vượt quá phạm vi 7 bit đầu tiên).
         * Nếu lớn hơn 127, vòng lặp `while` tiếp tục chạy vì số này cần ít nhất 2
         * bytes.
         * 2. (value & 0x7F) | 0x80:
         * `value & 0x7F`: Lấy đúng 7 bits thấp nhất hiện tại của `value`.
         * `| 0x80`: `0x80` trong nhị phân là `10000000` (Bit MSB = 1). Phép `|` (OR)
         * bật bit MSB lên `1` để báo hiệu cho gRPC Parser:
         * "Vẫn còn byte dữ liệu tiếp theo!".
         * `out.write(...)`: Ghi byte này vào luồng output.
         * 3. value >>>= 7:
         * Phép dịch phải không dấu (Unsigned Right Shift) 7 bits. Dịch toàn bộ bit sang
         * phải 7 nấc để loại bỏ 7 bits vừa ghi xong, chuẩn bị xử lý nhóm 7 bits tiếp
         * theo trong vòng lặp mới.
         * 4. out.write((int)(value & 0x7F)):
         * Khi `value <= 127`, vòng lặp `while` dừng lại.
         * Ta trích xuất 7 bits còn lại bằng `value & 0x7F` và ghi ra byte cuối
         * cùng. Bit MSB của byte này mặc định là `0`, báo hiệu
         * *"Đây là byte kết thúc của số nguyên này"*.
         */

        return out.toByteArray();
    }

    /**
     * GIẢ LẬP SERVER STREAMING OVER HTTP/2 MULTIPLEXING
     */
    public void streamProducts(List<Product> products, StreamObserver<byte[]> observer) {
        for (Product p : products) {
            byte[] binaryChunk = encodeProtobufTagAndVarint(1, 0, p.getId().hashCode());
            observer.onNext(binaryChunk);
        }
        observer.onCompleted();
    }

    public interface StreamObserver<T> {
        void onNext(T value);

        void onCompleted();
    }
}
