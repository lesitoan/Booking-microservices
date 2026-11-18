import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class PaymentIdempotentService {
    // Lưu vết các giao dịch đã xử lý: IdempotencyKey -> Số tiền đã trừ
    private final Map<String, Double> processedTransactions = new ConcurrentHashMap<>();
    private int networkCounter = 0;

    public synchronized String processPayment(String idempotencyKey, double amount) throws Exception {
        networkCounter++;
        System.out.println("[SERVER] Tiep nhan request #" + networkCounter + " (Key: " + idempotencyKey + ")");

        // =========================================================================
        // TODO 1: KIỂM SOÁT TÍNH LŨY ĐẲNG (IDEMPOTENCY GUARD)
        // =========================================================================
        // TODO 1.1: Kiểm tra xem idempotencyKey này đã tồn tại trong processedTransactions chưa?
        //           - Nếu ĐÃ TỒN TẠI: In log "[SERVER - IDEMPOTENT] Khóa trùng lặp! Bỏ qua trừ tiền.",
        //             và trả về kết quả cũ ngay lập tức: "SUCCESS_DUPLICATE_IGNORED".
        
        // TODO 1.2: Nếu là KHÓA MỚI: 
        //           - In log "[SERVER] Khóa mới hợp lệ. Tiến hành trừ tiền tài khoản: " + amount + " VND".
        //           - Lưu idempotencyKey và amount vào processedTransactions.

        // MÔ PHỎNG LỖI MẠNG CHẬP CHỜN (Đã trừ tiền thành công nhưng rớt gói tin chiều về)
        if (networkCounter % 2 != 0) {
            System.err.println("[SERVER - NETWORK DROP] Da tru tien DB thanh cong nhung ROT GOI TIN phan hoi!");
            throw new Exception("Loi mang: Network Timeout (Connection lost)!");
        }

        return "SUCCESS_ORIGINAL";
    }
}
