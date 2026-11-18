import java.util.UUID;

public class ReliablePaymentClient {
    private static final int MAX_RETRIES = 3;

    public static void main(String[] args) {
        PaymentIdempotentService paymentService = new PaymentIdempotentService();
        System.out.println("=== THU NGHIEM DO TIN CAY: RETRY & IDEMPOTENCY ===");

        // Sinh 1 khóa duy nhất cho phiên giao dịch này
        String idempotencyKey = "TXN-" + UUID.randomUUID().toString().substring(0, 8);
        double amount = 200000.0; // 200.000 VND

        // =========================================================================
        // TODO 2: CÀI ĐẶT CƠ CHẾ GỌI LẠI AN TOÀN (RETRY LOOP)
        // =========================================================================
        // TODO 2.1: Viết vòng lặp thử lại tối đa MAX_RETRIES lần.
        // TODO 2.2: Trong mỗi lần lặp:
        //           - Gửi yêu cầu paymentService.processPayment(idempotencyKey, amount).
        //           - LƯU Ý QUAN TRỌNG: Phải giữ NGUYÊN idempotencyKey qua các lần Retry!
        //           - Nếu thành công: in kết quả và thoát vòng lặp (break).
        // TODO 2.3: Nếu bắt được Exception:
        //           - In log lỗi mạng.
        //           - Cho thread nghỉ 1000ms (Thread.sleep(1000)) rồi thử lại lần tiếp theo.
        //           - Nếu đã thử hết số lần mà vẫn lỗi thì in thông báo thất bại hoàn toàn.
    }
}
