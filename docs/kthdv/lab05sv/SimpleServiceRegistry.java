import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

public class SimpleServiceRegistry {
    private static final int PORT = 8000;

    // [Trụ cột Công nghệ] Sử dụng ConcurrentHashMap để lưu trữ danh bạ động an toàn
    // đa luồng
    private static final Map<String, List<String>> registryDatabase = new ConcurrentHashMap<>();

    public static void main(String[] args) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress(PORT), 0);

        // Đăng ký Endpoint cho việc Đăng ký dịch vụ (Register)
        server.createContext("/register", new RegisterHandler());
        // Đăng ký Endpoint cho việc Khám phá dịch vụ (Discover)
        server.createContext("/discover", new DiscoverHandler());

        server.setExecutor(null); // Sử dụng bộ thực thi mặc định
        System.out.println("[REGISTRY SERVER] Dang chay tai cong " + PORT + "...");
        server.start();
    }

    // 1. Xử lý yêu cầu Đăng ký API: POST
    // /register?service=PaymentService&address=localhost:9001
    static class RegisterHandler implements HttpHandler {
        @Override
        public void handle(HttpExchange exchange) throws IOException {
            if ("POST".equalsIgnoreCase(exchange.getRequestMethod())) {
                Map<String, String> params = queryToMap(exchange.getRequestURI().getQuery());
                String serviceName = params.get("service");
                String address = params.get("address");

                if (serviceName != null && address != null) {
                    registryDatabase.computeIfAbsent(serviceName, k -> new ArrayList<>());
                    if (!registryDatabase.get(serviceName).contains(address)) {
                        registryDatabase.get(serviceName).add(address);
                    }
                    System.out.println("[REGISTRY] Dang ky thanh cong: " + serviceName + " chay tai -> " + address);

                    String response = "REGISTER_SUCCESS";
                    exchange.sendResponseHeaders(200, response.length());
                    try (OutputStream os = exchange.getResponseBody()) {
                        os.write(response.getBytes());
                    }
                    return;
                }
            }
            exchange.sendResponseHeaders(400, 0); // Yêu cầu không hợp lệ
        }
    }

    // 2. Xử lý yêu cầu Khám phá API: GET /discover?service=PaymentService
    static class DiscoverHandler implements HttpHandler {
        @Override
        public void handle(HttpExchange exchange) throws IOException {
            if ("GET".equalsIgnoreCase(exchange.getRequestMethod())) {
                Map<String, String> params = queryToMap(exchange.getRequestURI().getQuery());
                String serviceName = params.get("service");

                List<String> addresses = registryDatabase.getOrDefault(serviceName, new ArrayList<>());
                // Trả về danh sách địa chỉ phân tách bằng dấu phẩy, ví dụ:
                // "localhost:9001,localhost:9002"
                String response = addresses.stream().collect(Collectors.joining(","));

                System.out.println("[REGISTRY] Kham pha dich vu '" + serviceName + "' -> Tim thay: [" + response + "]");

                exchange.sendResponseHeaders(200, response.length());
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(response.getBytes());
                }
                return;
            }
            exchange.sendResponseHeaders(400, 0);
        }
    }

    // Tiện ích chuyển đổi Query URL thành Map key-value
    private static Map<String, String> queryToMap(String query) {
        if (query == null || query.isEmpty()) {
            return java.util.Collections.emptyMap();
        }

        return java.util.Arrays.stream(query.split("&"))
                .map(p -> p.split("=", 2))
                .filter(parts -> parts.length > 0 && !parts[0].isEmpty())
                .collect(Collectors.toMap(
                        parts -> parts[0],
                        parts -> parts.length > 1 ? parts[1] : "",
                        (oldValue, newValue) -> newValue));
    }
}
