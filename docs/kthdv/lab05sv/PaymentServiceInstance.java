import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.URL;

public class PaymentServiceInstance {
    private static final String REGISTRY_URL = "http://localhost:8000/register";

    public static void main(String[] args) throws IOException {
        // if (args.length < 1) {
        // System.err.println("Lỗi: Vui lòng truyền cổng Port làm đối số (ví dụ: 9001
        // hoặc 9002)");
        // System.exit(1);
        // }
        int port = 9002;

        // 1. Khởi chạy HTTP Server cho thực thể Payment
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
        server.createContext("/pay", new PaymentHandler(port));
        server.setExecutor(null);
        server.start();
        System.out.println("[PAYMENT SERVICE] Thuc the chay tai cong " + port + " da san sang.");

        // 2. [Runtime Action] Tự động đăng ký địa chỉ vật lý lên Registry khi khởi động
        // thành công
        registerSelf("PaymentService", "localhost:" + port);
    }

    // Gửi HTTP POST lên Registry Server
    private static void registerSelf(String serviceName, String address) {
        try {
            String urlStr = REGISTRY_URL + "?service=" + serviceName + "&address=" + address;
            URL url = new URL(urlStr);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");

            int responseCode = conn.getResponseCode();
            if (responseCode == 200) {
                System.out.println("[REGISTRY CONNECT] Da dang ky thanh cong len Registry Server.");
            } else {
                System.err.println("[REGISTRY CONNECT] Dang ky that bai. Ma loi: " + responseCode);
            }
        } catch (Exception e) {
            System.err.println("[REGISTRY CONNECT] Khong the ket noi toi Registry Server: " + e.getMessage());
        }
    }

    static class PaymentHandler implements HttpHandler {
        private final int instancePort;

        public PaymentHandler(int port) {
            this.instancePort = port;
        }

        @Override
        public void handle(HttpExchange exchange) throws IOException {
            System.out.println("[PAYMENT] Tiep nhan yeu cau thanh toan tai instance cong: " + instancePort);
            String response = "PAYMENT_SUCCESS_FROM_" + instancePort;
            exchange.sendResponseHeaders(200, response.length());
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(response.getBytes());
            }
        }
    }
}
