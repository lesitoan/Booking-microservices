import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

public class OrderServiceConsumer {
    private static final String REGISTRY_DISCOVER_URL = "http://localhost:8000/discover?service=PaymentService";

    // Sử dụng AtomicInteger bảo đảm tính an toàn đa luồng cho chỉ số xoay vòng
    // Round Robin
    private static final AtomicInteger roundRobinIndex = new AtomicInteger(0);

    public static void main(String[] args) throws InterruptedException {
        System.out.println("=== KHOI DONG ORDER SERVICE (CONSUMER) ===");

        // Mô phỏng luồng gọi API Đặt hàng liên tục 6 lần để quan sát phân tải xoay vòng
        for (int i = 1; i <= 6; i++) {
            System.out.println("\n--- Giao dich Dat hang #" + i + " ---");
            placeOrder();
            Thread.sleep(1500); // Nghỉ 1.5 giây giữa các lượt gọi
        }
    }

    private static void placeOrder() {
        // Bước 1: [Service Discovery] Hỏi Registry Server để lấy danh sách địa chỉ
        // Payment Service
        List<String> activeInstances = discoverActiveInstances();

        if (activeInstances.isEmpty()) {
            System.err.println(
                    "[DISCOVERY ERROR] That bai! Khong tim thay bat ky instance nao cua Payment Service dang chay.");
            return;
        }

        // Bước 2: [Load Balancing] Thực hiện thuật toán Round Robin chọn cổng đích
        String chosenAddress = selectInstanceRoundRobin(activeInstances);
        System.out.println("[LOAD BALANCER] Quyet dinh lua chon thuc the dinh tuyen: " + chosenAddress);

        // Bước 3: Gọi trực tiếp sang thực thể Payment Service được chọn
        callPaymentService(chosenAddress);
    }

    // Truy vấn động danh sách thực thể từ Registry
    private static List<String> discoverActiveInstances() {
        List<String> instances = new ArrayList<>();
        try {
            URL url = new URL(REGISTRY_DISCOVER_URL);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");

            try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
                String response = reader.readLine();
                if (response != null && !response.trim().isEmpty()) {
                    for (String addr : response.split(",")) {
                        instances.add(addr.trim());
                    }
                }
            }
        } catch (Exception e) {
            System.err.println("[DISCOVERY FAIL] Loi ket noi toi tới Registry Server: " + e.getMessage());
        }
        return instances;
    }

    // Thuật toán Round Robin an toàn luồng
    private static String selectInstanceRoundRobin(List<String> instances) {
        int index = roundRobinIndex.getAndIncrement();
        // Xử lý tràn số và lấy dư để xoay vòng danh sách
        int targetIndex = Math.abs(index) % instances.size();
        return instances.get(targetIndex);
    }

    // Thực thi cuộc gọi API trực tiếp
    private static void callPaymentService(String address) {
        try {
            String paymentUrl = "http://" + address + "/pay";
            URL url = new URL(paymentUrl);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");

            try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
                String response = reader.readLine();
                System.out.println("[ORDER CLIENT] Ket qua giao dich: " + response);
            }
        } catch (Exception e) {
            System.err
                    .println("[ORDER CLIENT] LLoi ket noi toi Payment Service tai " + address + ": " + e.getMessage());
        }
    }
}
