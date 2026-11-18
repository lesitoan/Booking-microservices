# Tổng hợp kiến thức Kiến trúc phần mềm

Tài liệu này hệ thống hóa toàn bộ tài liệu Word, PDF và mã Java trong `docs/ktpm`, kể cả các thư mục con. Trục học chính là **đi từ vấn đề kinh doanh và thuộc tính chất lượng đến quyết định kiến trúc, mô hình nghiệp vụ, cấu trúc mã nguồn và bằng chứng đánh giá**.

Các ví dụ UniPay, Mini-Ecom, UniShop và UniCinema thuộc những bài tập khác nhau. Các chỉ tiêu tải và thời gian trong bài là yêu cầu hoặc tình huống giả định, không phải kết quả đã đo của hệ thống hiện có. Những mục “Lưu ý” bên dưới giúp phân biệt ý tưởng kiến trúc với mức độ hoàn thiện của mã minh họa.

## Mục lục

- [1. Bản đồ kiến thức và tài liệu nguồn](#1-ban-do)
- [2. Architecture Drivers và kịch bản chất lượng](#2-drivers)
- [3. Thiết kế theo ADD](#3-add)
- [4. SOLID và quản lý phụ thuộc](#4-solid)
- [5. Strategic DDD](#5-strategic-ddd)
- [6. Tactical DDD và Rich Domain Model](#6-tactical-ddd)
- [7. Clean và Hexagonal Architecture](#7-clean-hexagonal)
- [8. Giao tiếp và khả năng chịu lỗi](#8-resilience)
- [9. C4, arc42, ADR và quản trị kiến trúc](#9-documentation)
- [10. Design patterns](#10-patterns)
- [11. Áp dụng vào đồ án](#11-project)
- [12. Những điểm cần hiểu chính xác khi đọc mã mẫu](#12-luu-y)
- [13. Lộ trình và câu hỏi tự ôn](#13-on-tap)

<a id="1-ban-do"></a>
## 1. Bản đồ kiến thức và tài liệu nguồn

```mermaid
flowchart TD
    A[Business goals và Architecture Drivers] --> B[Kịch bản chất lượng đo được]
    B --> C[ADD chọn patterns và tactics]
    C --> D[DDD xác định ranh giới và mô hình]
    D --> E[SOLID và Clean Hexagonal tổ chức mã]
    E --> F[Design patterns cho các điểm biến đổi]
    C --> G[C4 arc42 ADR mô tả và giải thích]
    F --> H[Thử nghiệm tải và lỗi]
    G --> H
    H --> B
```

| Tài liệu | Kiến thức trọng tâm | Kết quả cần nắm |
| --- | --- | --- |
| [lab2SV.pdf](lab2SV.pdf) | Architecture Drivers; so sánh MVP và Enterprise | Cùng một chức năng có thể dẫn đến thiết kế khác nhau vì mục tiêu và ràng buộc khác nhau |
| [lab3SV.pdf](lab3SV.pdf) | UniPay, QA Scenario, ADD 3.0, cache và dự phòng | Biến yêu cầu “nhanh, ổn định” thành kịch bản, chiến thuật và phép kiểm chứng |
| [Solid.docx](Solid.docx) | Năm nguyên lý SOLID qua xử lý đơn hàng | Giảm phụ thuộc và thiết kế abstraction có contract hợp lý |
| [lab4SV.docx](lab4SV.docx) | Strategic DDD, Mini-Ecom, Context Map, ACL | Chia theo nghiệp vụ; tách mô hình Order và Shipping |
| [lab05sv/lab5SV.docx](lab05sv/lab5SV.docx) | Trade-offs, Outbox, idempotency, DLQ, Gateway, BFF | Chọn mô hình giao tiếp và bảo vệ hệ thống khi phụ thuộc lỗi |
| [AdvancedArchitecturePatternsLab.java](lab05sv/AdvancedArchitecturePatternsLab.java) | Circuit Breaker và Idempotent Consumer | Đọc luồng trạng thái và vị trí các `TODO` |
| [lab6SV.docx](lab6SV.docx) | C4 Level 1–2, UniCinema, architectural drift | Vẽ đúng mức trừu tượng và đối chiếu mô hình với triển khai |
| [lab7SV.docx](lab7SV.docx) | C4 Level 3, arc42, ADR, nợ kỹ thuật | Ghi lại lý do và hệ quả của quyết định kiến trúc |
| [lab08sv/lab8SV.docx](lab08sv/lab8SV.docx) | Refactor Anemic thành Rich Domain Model | Đưa invariant và hành vi về Aggregate |
| [AnemicOrderApplicationStarter.java](lab08sv/AnemicOrderApplicationStarter.java) | Money, Address, RichOrder, Domain Events, Application Service | Theo dõi đường đi từ dữ liệu thụ động sang mô hình bảo vệ nghiệp vụ |
| [lab10sv/lab10SV.docx](lab10sv/lab10SV.docx) | Clean/Hexagonal, ports, adapters, framework independence | Cô lập domain và kiểm thử use case độc lập hạ tầng |
| [CleanHexagonalStarter.java](lab10sv/CleanHexagonalStarter.java), [CleanHexagonalSolution.java](lab10sv/CleanHexagonalSolution.java) | Khung và lời giải xử lý thanh toán | So sánh interface, triển khai, wiring và luồng thực thi |
| [lab11sv/lab11SV.docx](lab11sv/lab11SV.docx) | GoF và bài tập kết hợp tám patterns | Chọn pattern theo vấn đề cần giải quyết |
| [DesignPatternsLabStarter.java](lab11sv/DesignPatternsLabStarter.java) | Builder, Factory, Adapter, Decorator, Strategy, Observer, Chain, Facade | Nhận diện pattern qua trách nhiệm và quan hệ giữa đối tượng |
| [detai_KTPM.pdf](detai_KTPM.pdf) | Đề tài, mốc nộp và đánh giá kiến trúc | Liên kết yêu cầu, thiết kế, mã nguồn và số đo |

**Liên hệ học phần:** KTPM trả lời “vì sao chọn cấu trúc này và tổ chức mã thế nào?”. Bản [tổng hợp KTHDV](../kthdv/TONG_HOP_KIEN_THUC.md) đi sâu vào cách các dịch vụ giao tiếp, được tìm thấy, được bảo vệ và phối hợp khi lỗi.

<a id="2-drivers"></a>
## 2. Architecture Drivers và kịch bản chất lượng

### 2.1. Năm nhóm yếu tố định hình kiến trúc

| Nhóm | Câu hỏi cần trả lời | Ví dụ trong bài |
| --- | --- | --- |
| Design Purpose / Goals | Thiết kế để đạt điều gì trong giai đoạn này? | MVP cần ra mắt nhanh; Enterprise hướng tới quy mô và vận hành lâu dài |
| Functional Requirements | Hệ thống phải làm gì? | Đặt hàng, chuyển tiền, xem lịch sử giao dịch |
| Quality Attributes | Chức năng phải hoạt động tốt đến mức nào? | Phản hồi nhanh dưới tải cao, phục hồi khi DB mất kết nối |
| Constraints | Điều gì đã bị cố định? | Dùng Java, phải tích hợp hệ quản trị CSDL được yêu cầu |
| Architectural Concerns | Những mối quan tâm kiến trúc nào cần xử lý xuyên suốt? | Validation, logging, cấu trúc và cách quản lý lỗi |

**Bài học của lab2:** `placeOrder()` giống nhau về tên và mục đích nhưng bản MVP lưu RAM đơn giản, còn bản Enterprise bổ sung kiểm tra đầu vào, log, cache và đường xử lý khi DB chính lỗi. Chọn nhiều thành phần hơn chỉ hợp lý khi chúng phục vụ driver cụ thể.

### 2.2. Sáu thành phần của Quality Attribute Scenario

Một yêu cầu như “hệ thống phải nhanh” chưa đủ để thiết kế và nghiệm thu. Cần mô tả đủ:

1. **Source:** Ai hoặc thành phần nào tạo kích thích?
2. **Stimulus:** Điều gì xảy ra?
3. **Artifact:** Thành phần nào của hệ thống bị tác động?
4. **Environment:** Xảy ra trong điều kiện nào?
5. **Response:** Hệ thống phải phản ứng ra sao?
6. **Response Measure:** Đo phản ứng bằng tiêu chí nào?

Hai kịch bản UniPay trong lab3 có thể hệ thống hóa như sau:

| Thành phần | Hiệu năng | Sẵn sàng |
| --- | --- | --- |
| Source | Sinh viên qua máy POS | DB chính / hạ tầng mạng |
| Stimulus | Gửi yêu cầu quét mã thanh toán | DB chính mất kết nối |
| Artifact | Luồng xử lý thanh toán | Tầng lưu trữ và chức năng thanh toán |
| Environment | Giờ ăn trưa, hơn 1.000 giao dịch đồng thời | Hệ thống đang phục vụ giờ cao điểm |
| Response | Kiểm tra, xử lý và trả kết quả giao dịch | Phát hiện lỗi, chuyển sang dự phòng, phục hồi chức năng |
| Response Measure | Thời gian phản hồi trung bình dưới 100 ms | Phục hồi dưới 10 giây, không mất dữ liệu giao dịch |

**Lưu ý đo lường:** “1.000 giao dịch đồng thời” khác “1.000 request/giây”. Trung bình dưới 100 ms cũng khác p95 dưới 100 ms. Chỉ tiêu phải nêu rõ loại phép đo và thời điểm bắt đầu/kết thúc. Việc nhận lệnh thành công khác với việc thanh toán đã hoàn tất.

### 2.3. Trade-off là nội dung của quyết định kiến trúc

- Validation, kiểm toán và ghi dữ liệu bền vững làm tăng công việc trên đường xử lý.
- Cache có thể giảm chi phí đọc nhưng tạo bài toán hết hạn và dữ liệu cũ.
- Dự phòng tăng khả năng phục hồi nhưng cần đồng bộ dữ liệu, phát hiện lỗi và xử lý chuyển vai trò.
- Tách dịch vụ tăng khả năng triển khai độc lập nhưng thêm lỗi mạng, quan sát phân tán và nhất quán dữ liệu.

Không có quy luật rằng hiệu năng và sẵn sàng luôn đối nghịch. Sự đánh đổi phụ thuộc cách hiện thực: đồng bộ bản sao có thể tăng thời gian ghi, còn phân tải nhiều bản sao có thể cải thiện cả khả năng phục vụ lẫn độ sẵn sàng.

<a id="3-add"></a>
## 3. Thiết kế theo ADD

ADD — Attribute-Driven Design — dùng các driver ưu tiên để phân rã và tinh chỉnh kiến trúc qua nhiều vòng lặp.

| Bước | Việc làm | Áp dụng vào UniPay |
| --- | --- | --- |
| 1. Xem xét đầu vào | Hiểu mục tiêu, yêu cầu, ràng buộc và thiết kế hiện có | Xác định rủi ro DB chính mất kết nối |
| 2. Chọn mục tiêu vòng lặp | Chọn driver cần giải quyết trước | Phục hồi thanh toán theo kịch bản sẵn sàng |
| 3. Chọn phần tử cần tinh chỉnh | Khoanh vùng thay đổi | Tầng lưu trữ giao dịch |
| 4. Chọn khái niệm thiết kế | Chọn patterns, tactics, cơ chế | Dự phòng dữ liệu và failover |
| 5. Khởi tạo phần tử và interface | Gán trách nhiệm, thiết kế hợp đồng | Main DB, Backup DB, cơ chế phát hiện lỗi và đồng bộ |
| 6. Phác thảo và ghi quyết định | Biểu diễn các view liên quan | Sơ đồ triển khai và mô tả đường chuyển kết nối |
| 7. Phân tích thiết kế | Kiểm tra driver đã được đáp ứng chưa, còn rủi ro gì | Đo phục hồi, đối soát dữ liệu; xác định việc cần làm ở vòng sau |

**Pattern** là cấu trúc giải pháp tương đối lớn, ví dụ Hexagonal hoặc Event-Driven Architecture. **Tactic** là cách tác động vào thuộc tính chất lượng, ví dụ caching, giới hạn tài nguyên, phát hiện lỗi. Một pattern thường kết hợp nhiều tactics.

Các danh sách `mainDatabase`, `backupDatabase` và cờ bật/tắt DB trong lab chỉ mô phỏng đường xử lý. Chúng giúp hiểu ADD nhưng chưa chứng minh replication, lưu trữ bền vững hay phục hồi sau khi tiến trình chết.

<a id="4-solid"></a>
## 4. SOLID và quản lý phụ thuộc

Ví dụ xuyên suốt trong `Solid.docx` là một `OrderService` vừa kiểm tra đơn, tính tiền, gọi Stripe, lưu MySQL và gửi Gmail. Mỗi thay đổi về nghiệp vụ hoặc nhà cung cấp đều khiến lớp này phải sửa.

| Nguyên lý | Ý nghĩa | Dấu hiệu vấn đề | Cách áp dụng |
| --- | --- | --- | --- |
| SRP — Single Responsibility | Một nhóm trách nhiệm nhất quán, một lý do thay đổi | Lớp vừa xử lý nghiệp vụ vừa lưu DB và gửi email | Tách kiểm tra, tính giá, thanh toán, lưu trữ, thông báo |
| OCP — Open/Closed | Mở rộng hành vi quanh abstraction ổn định | Thêm gateway nào cũng sửa chuỗi `if/else` trong nghiệp vụ | `PaymentGateway` với các implementation tương ứng |
| LSP — Liskov Substitution | Thay implementation vẫn giữ đúng contract | Gateway được hứa hỗ trợ refund nhưng chỉ ném “không hỗ trợ” | Tách capability hoàn tiền, sử dụng đúng interface |
| ISP — Interface Segregation | Client chỉ phụ thuộc khả năng cần dùng | Mọi gateway buộc implement pay, refund, trả góp, QR | Các interface nhỏ theo nhu cầu sử dụng |
| DIP — Dependency Inversion | Chính sách nghiệp vụ phụ thuộc abstraction | Use case tự `new` MySQL hoặc Stripe | Core định nghĩa port; adapter thực hiện port |

Phân biệt hai khái niệm thường gặp:

- **DIP** nói về hướng phụ thuộc và quyền sở hữu abstraction.
- **Dependency Injection (DI)** là cách truyền dependency từ bên ngoài, chẳng hạn qua constructor. Có thể DI bằng Java thuần; Spring chỉ tự động hóa việc tạo và nối các đối tượng.

Không cần tạo interface cho mọi lớp. Hãy đặt abstraction ở ranh giới cần thay thế, kiểm thử hoặc cô lập thay đổi. SRP cũng không có nghĩa mỗi class chỉ được chứa một method.

<a id="5-strategic-ddd"></a>
## 5. Strategic DDD

Strategic DDD giúp trả lời **chia hệ thống theo năng lực nghiệp vụ nào và các mô hình liên hệ với nhau ra sao**.

### 5.1. Domain, Subdomain và phân bổ đầu tư

| Khái niệm | Vai trò | Ví dụ Mini-Ecom |
| --- | --- | --- |
| Domain | Toàn bộ lĩnh vực nghiệp vụ đang giải quyết | Mua sắm và giao vận |
| Core Subdomain | Năng lực tạo khác biệt cạnh tranh | Khuyến mãi và đề xuất thông minh theo giả định đề bài |
| Supporting Subdomain | Năng lực hỗ trợ cần phù hợp riêng doanh nghiệp | Đóng gói và điều phối giao nhận trong cách nhìn của bài |
| Generic Subdomain | Năng lực phổ biến, có thể dùng giải pháp sẵn | Đăng nhập và quản lý danh tính |

Phân loại phụ thuộc chiến lược doanh nghiệp. Tối ưu giao nhận có thể là Core của doanh nghiệp logistics dù là Supporting trong một bối cảnh bán lẻ khác.

### 5.2. Bounded Context và Ubiquitous Language

**Bounded Context** là ranh giới mà trong đó một mô hình và ngôn ngữ nghiệp vụ có ý nghĩa nhất quán. **Ubiquitous Language** là ngôn ngữ thống nhất giữa chuyên gia nghiệp vụ, tài liệu, tên lớp và hành vi trong mã.

Ví dụ cùng một laptop:

| Order Context | Shipping Context |
| --- | --- |
| Cần mã sản phẩm, tên, giá bán, thuế, khuyến mãi | Cần mã vật phẩm, cân nặng, kích thước, độ dễ vỡ |
| `OrderProduct`, `CustomerOrder` | `ShippingItem`, `DeliveryPackage` |
| Hành vi tính tiền và thanh toán | Hành vi đóng gói và tính phí giao hàng |

Dùng một `Product` khổng lồ cho mọi nơi khiến thay đổi của giao vận lan sang kế toán. Hai mô hình riêng vẫn có thể liên kết bằng ID mà không dùng chung toàn bộ đối tượng.

Một Bounded Context không bắt buộc tương ứng với đúng một microservice. Có thể thực hiện ranh giới bằng module trong monolith trước khi quyết định tách triển khai.

### 5.3. Context Map và ACL

- **Upstream / Downstream:** Quan hệ ảnh hưởng đến hợp đồng và mô hình; trong lab Order cung cấp dữ liệu, Shipping tiêu thụ và thích nghi.
- **Shared Kernel:** Một phần mô hình được chủ động dùng chung, như `Address`; thay đổi cần phối hợp giữa các bên.
- **Anti-Corruption Layer (ACL):** Lớp dịch mô hình ngoại vi sang ngôn ngữ và dữ liệu của context nhận.

```mermaid
flowchart LR
    O[Order Context - Upstream] -->|CustomerOrder| A[Shipping ACL]
    A -->|DeliveryPackage và ShippingItem| S[Shipping Context - Downstream]
    C[Catalog cân nặng của Shipping] --> A
```

`ShippingACLImpl` trong lab4 cần lấy đơn, xử lý trường hợp không tồn tại, lấy địa chỉ, tra cân nặng nội bộ và tạo kiện hàng mới. Không mang theo thuế hay voucher chỉ vì đối tượng đầu vào có các trường đó. “Ô nhiễm” ở đây nói đến mô hình không phù hợp ngữ cảnh, không phải mọi dữ liệu tài chính đều là dữ liệu xấu.

ACL bảo vệ ý nghĩa nghiệp vụ; adapter chủ yếu chuyển giao diện hoặc giao thức. Một thành phần tích hợp có thể thực hiện cả hai vai trò.

<a id="6-tactical-ddd"></a>
## 6. Tactical DDD và Rich Domain Model

### 6.1. Các thành phần của mô hình

| Thành phần | Bản chất | Ví dụ |
| --- | --- | --- |
| Entity | Có định danh và vòng đời | `Order`, `Payment` |
| Value Object | Được nhận diện bằng giá trị; thường bất biến | `Money`, `Address` |
| Aggregate | Nhóm đối tượng có ranh giới nhất quán nghiệp vụ | Đơn hàng và các dòng hàng |
| Aggregate Root | Điểm vào để thay đổi Aggregate | `RichOrder` |
| Invariant | Điều kiện phải được giữ khi thao tác hoàn tất | Không thanh toán sai số tiền, không thêm hàng vào đơn đã thanh toán |
| Domain Event | Sự việc có ý nghĩa nghiệp vụ đã xảy ra | `OrderPaidEvent`, `OrderCancelledEvent` |
| Application Service | Điều phối một use case | Tải đơn → gọi `pay()` → lưu → xử lý event |

Aggregate không đồng nghĩa một bảng DB, cũng không đồng nghĩa toàn bộ service. Thiết kế Aggregate cần đủ nhỏ để quản lý tính nhất quán mà không kéo mọi dữ liệu vào một transaction lớn.

### 6.2. Từ Anemic đến Rich Model

**Anemic Model:** `Order` chỉ có dữ liệu và public setters; service bên ngoài quyết định tất cả. Bất kỳ nơi nào cũng có thể gán tiền âm hoặc `setStatus("PAID")` mà không qua nghiệp vụ.

**Rich Model:** Dùng các hành vi như `addItem()`, `pay()`, `cancel()` để kiểm tra điều kiện và thay đổi trạng thái có kiểm soát. Application Service giảm còn vai trò điều phối.

Trong lab8:

- `Money` dùng `BigDecimal` và tiền tệ; phép cộng phải kiểm tra cùng loại tiền.
- `Address` kiểm tra trường bắt buộc ngay khi tạo.
- `RichOrder.addItem()` chỉ hoạt động khi đơn đang `PENDING`.
- `RichOrder.pay()` kiểm tra trạng thái và số tiền, rồi tạo `OrderPaidEvent`.
- `CheckoutApplicationService` lấy Aggregate từ Repository, gọi hành vi và lưu lại.

**Lưu ý về Value Object:** Bất biến nghĩa là các phép toán tạo giá trị mới thay vì sửa đối tượng cũ. Với `BigDecimal`, quy tắc scale, làm tròn và `equals/hashCode` phải nhất quán. Scale hai chữ số trong bài là lựa chọn của ví dụ.

### 6.3. Domain Event và Integration Event

Domain Event phục vụ mô hình bên trong context. Khi cần truyền ra ngoài, thường ánh xạ sang Integration Event có schema công khai, version và dữ liệu được chọn lọc.

```text
Aggregate thực hiện hành vi
  → ghi nhận Domain Event
  → lưu trạng thái và thông tin phát sự kiện một cách tin cậy
  → phát Integration Event
  → context khác xử lý theo hợp đồng
```

Chỉ thêm event vào `List` hoặc in ra console chưa đảm bảo event được chuyển đến hệ thống khác. Cần gắn việc lưu trạng thái với chiến lược phát sự kiện, chẳng hạn Outbox.

<a id="7-clean-hexagonal"></a>
## 7. Clean và Hexagonal Architecture

Clean Architecture nhấn mạnh **Dependency Rule**: phụ thuộc mã nguồn hướng về chính sách và nghiệp vụ ở bên trong. Hexagonal Architecture diễn tả ranh giới giữa ứng dụng với môi trường thông qua **ports và adapters**. Hai cách nhìn hỗ trợ nhau nhưng không phải một hệ thống tầng hoàn toàn đồng nhất.

### 7.1. Ánh xạ các thành phần UniPay

| Vùng | Thành phần trong lab10 | Trách nhiệm |
| --- | --- | --- |
| Domain | `Payment`, `Money`, `PaymentStatus` | Giữ quy tắc và trạng thái nghiệp vụ |
| Inbound Port | `ProcessPaymentUseCase` | Công bố khả năng xử lý thanh toán |
| Application | `ProcessPaymentService` | Điều phối use case qua các port |
| Outbound Ports | `PaymentGatewayPort`, `PaymentRepositoryPort` | Nhu cầu core đối với thanh toán ngoài và lưu trữ |
| Driving Adapter | `PaymentRestController`; CLI là yêu cầu thiết kế trong đề | Nhận tác động từ bên ngoài, chuyển DTO thành command |
| Driven Adapters | `MockStripePaymentGatewayAdapter`, `InMemoryPaymentRepositoryAdapter` | Hiện thực các khả năng mà core yêu cầu |

```mermaid
flowchart LR
    R[REST hoặc CLI Adapter] --> I[Inbound Port]
    U[Application Service] -.->|implements| I
    U --> D[Domain Model]
    U --> O[Outbound Ports]
    A[DB và Payment Adapters] -.->|implements| O
```

Sơ đồ thể hiện **phụ thuộc mã nguồn**. Khi chạy, use case vẫn có thể gọi ra adapter qua port; điều đó không có nghĩa core phải import lớp adapter cụ thể.

### 7.2. Luồng xử lý trong lời giải

1. Controller chuyển `PaymentRequestDTO` thành `PaymentCommand`.
2. Use case tạo `Money` và `Payment`, kiểm tra dữ liệu qua mô hình.
3. Gọi `PaymentGatewayPort.charge()`.
4. Ghi nhận trạng thái thanh toán.
5. Lưu qua `PaymentRepositoryPort` và chuyển kết quả thành response DTO.

`main()` là nơi nối các đối tượng bằng constructor. Chương trình minh họa hoạt động không cần `@Service` hay `@Autowired` vì DI không đòi hỏi framework.

### 7.3. Vì sao tách DTO, Domain và Persistence Entity?

- DTO biểu diễn hợp đồng của giao diện bên ngoài.
- Domain biểu diễn nghiệp vụ và invariant.
- Persistence Entity biểu diễn cách lưu dữ liệu, quan hệ và yêu cầu ORM.

Tách chúng làm tăng mã mapping nhưng giúp thay API hoặc DB mà ít ảnh hưởng mô hình nghiệp vụ. Fake/In-memory adapter cho phép kiểm thử core nhanh; vẫn cần kiểm thử tích hợp cho adapter DB thực.

<a id="8-resilience"></a>
## 8. Giao tiếp và khả năng chịu lỗi

### 8.1. Chọn đồng bộ, bất đồng bộ và broker

| Quyết định | Phù hợp khi | Chi phí cần chấp nhận |
| --- | --- | --- |
| REST/gRPC đồng bộ | Cần kết quả ngay, chuỗi phụ thuộc ngắn | Đích phải sẵn sàng; timeout và lỗi có thể lan ngược |
| Event/Message bất đồng bộ | Có thể xử lý sau, cần hấp thụ tải hoặc nhiều bên nhận | Nhất quán cuối cùng, trùng message, backlog, schema evolution |
| RabbitMQ theo mô hình queue của bài | Tác vụ như gửi email, xuất hóa đơn; ACK sau xử lý | Cần thiết kế retry, durability, routing và hàng lỗi |
| Kafka theo mô hình log của bài | Lưu lịch sử sự kiện, phân tích clickstream, replay | Quản lý partition, offset, retention và consumer lag |
| BFF | Mobile và Web có nhu cầu tổng hợp dữ liệu khác nhau | Thêm thành phần triển khai và rủi ro lặp logic |

BFF tổ chức backend theo nhu cầu frontend; Gateway quản lý điểm vào và chính sách chung. Không phải mọi hệ thống nhiều client đều bắt buộc có BFF.

### 8.2. Bộ ba bảo vệ messaging

**Transactional Outbox:** Ghi thay đổi nghiệp vụ và event vào cùng một transaction DB cục bộ. Poller hoặc CDC chuyển event ra broker sau đó. Giải quyết trường hợp DB đã lưu nhưng broker chưa nhận; publisher vẫn có thể phát lặp.

**Idempotent Consumer:** Dùng khóa nghiệp vụ để tránh lặp tác dụng khi nhận message lại. Việc kiểm tra khóa, thay đổi dữ liệu và ghi kết quả cần được phối hợp nguyên tử và lưu bền vững trong triển khai thực.

**Dead Letter Queue:** Sau retry có giới hạn hoặc khi lỗi không thể xử lý, chuyển message vào khu vực cách ly để điều tra, sửa và replay có kiểm soát. DLQ không tự sửa dữ liệu lỗi.

```mermaid
flowchart LR
    T[Transaction: Order và Outbox] --> P[Publisher]
    P --> B[Broker]
    B --> C[Consumer kiểm tra idempotency]
    C -->|Thành công| A[Commit rồi ACK]
    C -->|Lỗi tạm thời| R[Retry có backoff]
    R --> C
    R -->|Vượt giới hạn| Q[DLQ và cảnh báo]
```

### 8.3. Các cơ chế bảo vệ khi gọi dịch vụ

| Cơ chế | Giải quyết vấn đề gì? | Điểm cần nhớ |
| --- | --- | --- |
| Timeout | Cuộc gọi chiếm tài nguyên quá lâu | Timeout không khẳng định phía nhận chưa thực hiện |
| Retry | Lỗi tạm thời | Giới hạn lần thử, backoff và jitter; thao tác có tác dụng phụ cần idempotency |
| Circuit Breaker | Liên tục gọi phụ thuộc đang lỗi | Ngắt nhanh và cho phép thử phục hồi |
| Bulkhead | Một phụ thuộc chiếm hết tài nguyên chung | Tách pool, semaphore hoặc giới hạn đồng thời |
| Rate Limiting | Lưu lượng vượt sức phục vụ hoặc hạn mức | Token Bucket cho phép burst theo dung lượng bucket và tốc độ nạp |
| Fallback | Cần phản ứng có kiểm soát khi lỗi | Có thể trả trạng thái tạm thời; không giả vờ thanh toán đã thành công |

Circuit Breaker có ba trạng thái:

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: Lỗi đạt ngưỡng
    OPEN --> HALF_OPEN: Hết thời gian chờ
    HALF_OPEN --> CLOSED: Thử thành công
    HALF_OPEN --> OPEN: Thử thất bại
```

Trong lab5, bài yêu cầu hiện thực logic Circuit Breaker và Idempotent Consumer. Outbox, DLQ, Token Bucket và Bulkhead thuộc phạm vi phân tích/thiết kế; file Java đi kèm chưa hiện thực toàn bộ các cơ chế này.

<a id="9-documentation"></a>
## 9. C4, arc42, ADR và quản trị kiến trúc

### 9.1. C4 trả lời các câu hỏi ở độ phóng đại khác nhau

| Cấp | Câu hỏi | Nội dung trong chuỗi bài UniCinema |
| --- | --- | --- |
| Level 1 — System Context | Ai dùng hệ thống và hệ thống tương tác với ai? | Customer, Cinema Operator, UniCinema, hệ thanh toán/POS/thông báo ngoài |
| Level 2 — Container | Những ứng dụng và kho dữ liệu chính nào tạo thành hệ thống? | Web, Mobile, Gateway, Booking, Payment, Notification, PostgreSQL, Redis, Kafka |
| Level 3 — Component | Bên trong một container được chia trách nhiệm ra sao? | Controller, Use Case, Domain Service, Repository/Redis/Kafka adapters |
| Level 4 — Code | Chi tiết cấu trúc mã nào cần giải thích? | Sơ đồ lớp cho phần quan trọng nếu có ích |

**Container trong C4 không đồng nghĩa Docker container.** Nó có thể là ứng dụng, tiến trình hoặc kho dữ liệu. Level 3 tập trung vào một container; tránh dồn mọi class toàn hệ thống vào cùng sơ đồ.

Theo quy cách bài lab: Level 1 tập trung nghiệp vụ, không ghi Java/MySQL; Level 2 ghi công nghệ và giao thức; mọi sơ đồ cần ranh giới, nhãn mũi tên và chú giải rõ ràng. Đây là quy cách cần tuân theo khi làm bài.

### 9.2. arc42 tổ chức hồ sơ kiến trúc

| Mục | Nội dung | Liên hệ với bài |
| --- | --- | --- |
| 1. Introduction and Goals | Mục tiêu, stakeholders, chất lượng ưu tiên | Driver và nhu cầu kinh doanh |
| 2. Constraints | Ràng buộc | Công nghệ, tổ chức, môi trường |
| 3. Context and Scope | Ranh giới và tương tác ngoài | C4 Level 1 |
| 4. Solution Strategy | Chiến lược đáp ứng driver | Patterns và tactics |
| 5. Building Block View | Cấu trúc tĩnh và phân rã | C4 Level 2–3 |
| 6. Runtime View | Luồng khi hệ thống chạy | Sequence cho đặt vé hoặc xử lý lỗi |
| 7. Deployment View | Thành phần được bố trí trên hạ tầng thế nào | Ứng dụng, DB, broker trên môi trường triển khai |
| 8. Crosscutting Concepts | Quy ước và cơ chế xuyên suốt | Logging, security, error handling |
| 9. Architecture Decisions | Quyết định quan trọng | ADR |
| 10. Quality Requirements | Yêu cầu chất lượng đo được | QA Scenarios |
| 11. Risks and Technical Debt | Rủi ro, nợ và kế hoạch xử lý | Nút nghẽn, thiếu dự phòng, kế hoạch refactor |
| 12. Glossary | Từ vựng chung | Ngôn ngữ nghiệp vụ và thuật ngữ kỹ thuật |

Không nhầm “Level” trong phân rã Building Block View với số cấp của C4; khi nộp bài nên ghi cả tên view và C4 Level cụ thể.

### 9.3. ADR lưu lại lý do của quyết định

Một ADR theo mẫu trong bài gồm:

```markdown
# ADR-xxx Tên quyết định cụ thể

## Status
Proposed / Accepted / Rejected / Superseded

## Context
Vấn đề, driver, ràng buộc và các phương án đang cân nhắc.

## Decision
Chọn phương án nào và trong phạm vi nào.

## Consequences
Lợi ích, chi phí, rủi ro và việc cần theo dõi.
```

ADR-005 trong lab7 đặt ra lựa chọn Redis/Redlock và TTL giữ ghế năm phút. Khi học, cần tách “quyết định đề bài yêu cầu trình bày” khỏi “bằng chứng quyết định đó bảo đảm không bán trùng”. Khóa hết TTL hoặc tiến trình bị chậm vẫn cần được xử lý; đường xác nhận vé phải có cơ chế kiểm tra tính duy nhất và cạnh tranh phù hợp.

### 9.4. Architectural drift và nợ kỹ thuật

Drift xuất hiện khi sơ đồ nói các service tự chủ nhưng code truy cập chéo DB hoặc phát sinh chuỗi gọi ngoài dự kiến. Các cách kiểm soát trong bài gồm:

- Diagrams as Code để cập nhật sơ đồ cùng thay đổi mã.
- Architecture tests / fitness functions để kiểm tra quy tắc phụ thuộc.
- Kiểm soát quyền DB và review thay đổi hợp đồng, luồng giao tiếp.
- Đối chiếu runtime tracing với luồng thiết kế.

Tài liệu cập nhật không tự chứng minh kiến trúc đúng; cần thêm kiểm tra thực thi. Mốc “7 ± 2” trong bài nên dùng như lời nhắc về tải nhận thức, không phải giới hạn cứng cho mọi sơ đồ.

Chấp nhận nợ ở MVP cần có phạm vi, tác động và dấu hiệu phải xử lý. Không mặc định quá tải là phải chuyển sang microservices: hãy đo để xác định liệu tối ưu truy vấn, khóa, cache hay phân tách module đã đủ hay chưa.

<a id="10-patterns"></a>
## 10. Design patterns

### 10.1. Các mẫu được giới thiệu

| Nhóm | Pattern | Ý định chính |
| --- | --- | --- |
| Creational | Singleton | Quản lý một instance trong phạm vi thiết kế; lưu ý global state và kiểm thử |
| Creational | Factory Method | Cho phép biến đổi việc tạo đối tượng qua điểm mở rộng |
| Creational | Abstract Factory | Tạo một họ đối tượng tương thích |
| Creational | Builder | Từng bước xây đối tượng có nhiều thành phần và kiểm tra trước khi hoàn tất |
| Structural | Adapter | Chuyển giao diện không tương thích |
| Structural | Decorator | Bọc đối tượng để kết hợp thêm hành vi |
| Structural | Facade | Cung cấp giao diện đơn giản cho hệ thống con |
| Structural | Proxy | Đại diện đối tượng để kiểm soát truy cập hoặc bổ sung cơ chế kỹ thuật |
| Behavioral | Strategy | Thay thuật toán theo lựa chọn của bên sử dụng |
| Behavioral | Observer | Thông báo một thay đổi đến các bên đăng ký |
| Behavioral | Chain of Responsibility | Chuyển yêu cầu qua chuỗi handler, có thể dừng sớm |
| Behavioral | State | Hành vi phụ thuộc trạng thái và chuyển trạng thái nội bộ |
| Behavioral | Command | Đóng gói yêu cầu thành đối tượng để lưu, xếp hàng hoặc xử lý |

### 10.2. Tám patterns trong bài xử lý đơn hàng

| Nhu cầu | Thành phần mã mẫu | Pattern / vai trò |
| --- | --- | --- |
| Tạo đơn có đủ thông tin | `Order.OrderBuilder` | Builder |
| Chọn đối tượng xử lý thanh toán | `PaymentProcessorFactory` | Factory; mã hiện tại là static Simple Factory |
| Bọc SDK MoMo | `MoMoPaymentAdapter` | Adapter |
| Cộng VAT rồi trừ coupon | `VatTaxDecorator`, `CouponDiscountDecorator` | Decorator |
| Chọn phí giao thường/hỏa tốc | `ShippingStrategy` | Strategy |
| Gửi Email và SMS khi trạng thái đổi | `OrderPublisher`, các Observer | Observer |
| Chặn thanh toán vượt hạn mức | `PaymentValidationHandler` | Chain of Responsibility |
| Cung cấp một điểm gọi đặt hàng | `OrderECommerceFacade` | Facade |

Decorator có thể làm thay đổi kết quả theo thứ tự bọc. Với giá 100 và coupon 10: tính VAT 10% rồi giảm 10 cho ra 100; giảm 10 rồi tính VAT cho ra 99. Thứ tự phải theo quy tắc nghiệp vụ.

**Các cặp dễ nhầm:** Adapter đổi giao diện; Decorator bổ sung hành vi quanh giao diện; Facade đơn giản hóa cách sử dụng; Proxy kiểm soát truy cập. Strategy thường do client chọn thuật toán; State gắn với vòng đời và chuyển trạng thái. Observer trong một tiến trình chưa phải hệ thống message broker bền vững.

Về tầng kiến trúc: thuật toán tính giá/vận chuyển có thể ở Domain; Facade điều phối use case có thể ở Application; MoMo Adapter ở Infrastructure. Vị trí phụ thuộc trách nhiệm thực tế, không do tên pattern quyết định.

<a id="11-project"></a>
## 11. Áp dụng vào đồ án

### 11.1. Các đề tài và động lực kiến trúc

| Đề tài trong tài liệu | Driver bắt buộc | Hướng kiến trúc được gợi ý |
| --- | --- | --- |
| Flash-sale Ticketing | Tối thiểu 500 request đặt vé/giây; phản hồi nhận lệnh không quá 200 ms; không overbooking | CQRS kết hợp EDA, tách đường ghi và đường đọc |
| Secure Payment Gateway | Xác thực/chữ ký/API key, bảo vệ dữ liệu nhạy cảm, chống replay; tiếp nhận khi ngân hàng gián đoạn | Hexagonal và các adapter thanh toán; hàng đợi và xử lý tiếp khi phục hồi |
| Real-time Tracking | Luồng GPS của 2.000 tài xế đồng thời; thay nhà cung cấp bản đồ qua cấu hình | Microservices mức nhỏ hoặc data pipeline; tách tiếp nhận với phát dữ liệu |

Các hướng trên là gợi ý của đề bài. CQRS/queue không tự bảo đảm không overbooking; ports/adapters không tự cung cấp bảo mật. Cần cơ chế và kiểm chứng cho từng cam kết.

### 11.2. Sản phẩm theo mốc của đề bài

**Giữa kỳ, tuần 9:** Hồ sơ thiết kế gồm tối thiểu ba QA Scenarios; chiến lược patterns/tactics; C4 Level 1 và Level 2; tối thiểu hai ADR.

**Cuối kỳ, tuần 16:** Mã nguồn bám sát thiết kế và cấu trúc `entrypoints`, `core`, `data` của boilerplate; `docker-compose.yml` khởi động ứng dụng cùng hạ tầng; bổ sung Component Diagram, Runtime View và Deployment View; có thực nghiệm đánh giá với số đo và bằng chứng.

Các mốc tuần là thông tin của đề bài, không phải lịch ngày tháng đã được xác nhận.

### 11.3. Chuỗi truy vết cần có

```text
Yêu cầu chất lượng
  → kịch bản đo được
  → quyết định và ADR
  → thành phần trong C4
  → module / port / adapter trong mã
  → kịch bản kiểm thử
  → số đo đối chiếu với cam kết
```

Ví dụ với giữ ghế: nêu rõ điều kiện cạnh tranh → chọn cơ chế giữ chỗ và xác nhận duy nhất → thể hiện Booking, Redis, DB → triển khai tương ứng → gửi nhiều yêu cầu cho cùng ghế → kiểm tra số vé được xác nhận và thời gian phản hồi.

<a id="12-luu-y"></a>
## 12. Những điểm cần hiểu chính xác khi đọc mã mẫu

1. **Nhận biết trạng thái bài tập:** Lab5 còn các `TODO` và có chỗ cần sửa để biên dịch; `CleanHexagonalStarter` chưa đầy đủ. Không lấy dòng in “hoàn thành” làm bằng chứng chương trình đã đúng.
2. **Lab8 có chênh lệch giữa đề và mã:** Word yêu cầu thêm giảm giá, phép trừ tiền và một số quy tắc; Java hiện có nhiều phần đã điền nhưng không bao phủ toàn bộ mô tả. Đề nhắc `DELIVERED`, còn enum Java có `SHIPPED`. Khi làm bài phải thống nhất contract trước.
3. **Danh sách không sửa được chưa làm cả mô hình bất biến:** `RichOrder.getItems()` trả `unmodifiableList`, nhưng phần tử vẫn có `addQuantity()`. Code ngoài có thể làm thay đổi item mà không tính lại tổng tiền nếu không kiểm soát ranh giới.
4. **Builder không tự bảo đảm thread-safety:** Trong lab11, `Order` giữ trực tiếp `builder.items` và getter trả lại danh sách đó. Cần defensive copy và kiểm soát truy cập nếu muốn bất biến thực sự.
5. **Simple Factory khác Factory Method GoF:** `createProcessor()` static với `if/else` là Simple Factory. Tài liệu dùng tên Factory Method ở mức bài học, nhưng cấu trúc hiện tại chưa thể hiện cơ chế creator/subclass của mẫu GoF.
6. **Payment chưa có đủ máy trạng thái:** Trong lời giải lab10, `markAsSuccess()` và `markAsFailed()` trực tiếp gán trạng thái; chưa ngăn mọi chuyển đổi không hợp lệ. Tách domain là bước đầu, invariant vẫn cần hiện thực cụ thể.
7. **Lỗi gọi gateway có thể chưa rõ kết quả:** Bắt mọi exception và gán `FAILED` như mô phỏng chưa phù hợp cho timeout của thanh toán thật. Cần trạng thái chưa xác định/đang đối soát, idempotency và truy vấn kết quả.
8. **In-memory repository chưa kiểm chứng DB thật:** Map lưu tham chiếu và mất dữ liệu khi tiến trình dừng. Không suy ra transaction, durability hay mapping ORM từ kết quả này.
9. **Outbox không đồng nghĩa exactly-once toàn hệ thống:** Cần phối hợp chống trùng và transaction phía consumer; tác dụng phụ ra hệ thống ngoài cũng cần contract riêng.
10. **Công nghệ chỉ có ích trong bối cảnh:** Redis, Kafka, microservices và nhiều patterns không thay thế việc làm rõ driver, đo đạc và đánh đổi.

<a id="13-on-tap"></a>
## 13. Lộ trình và câu hỏi tự ôn

### 13.1. Thứ tự học đề xuất

1. **Drivers và ADD:** Đọc lab2–3; viết lại một yêu cầu mơ hồ thành QA Scenario và chọn tactic.
2. **SOLID:** Đọc `Solid.docx`; giải thích tại sao constructor injection chưa tự bảo đảm mọi nguyên lý.
3. **Strategic DDD:** Đọc lab4; vẽ Order–Shipping, chỉ ra ngôn ngữ và dữ liệu của từng bên.
4. **Tactical DDD:** Đọc lab8 và Java; chỉ ra invariant được bảo vệ và chỗ còn hở.
5. **Clean/Hexagonal:** Đọc lab10; lần theo DTO → command → use case → domain → ports → adapters.
6. **Resilience:** Đọc lab5; mô tả ít nhất ba vị trí có thể lỗi trong luồng lưu DB và phát event.
7. **Tài liệu và patterns:** Đọc lab6–7–11; nối mỗi quyết định với sơ đồ, mã và cách kiểm chứng.
8. **Đồ án:** Dùng `detai_KTPM.pdf` làm checklist sản phẩm và bằng chứng.

### 13.2. Câu hỏi tự kiểm tra kèm ý trả lời

| Câu hỏi | Ý chính phải nói được |
| --- | --- |
| Vì sao cùng chức năng đặt hàng nhưng thiết kế khác nhau? | Driver, tải, ràng buộc, mục tiêu và mức chấp nhận rủi ro khác nhau |
| QA Scenario khác một câu “hệ thống nhanh” ở đâu? | Có nguồn, kích thích, phần tử, môi trường, phản ứng và thước đo |
| Vì sao phải lặp ADD? | Mỗi vòng ưu tiên driver và phần tử; đánh giá lại sau khi tinh chỉnh |
| DDD, Clean và SOLID liên hệ thế nào? | DDD mô hình hóa nghiệp vụ; Clean cô lập chính sách; SOLID hỗ trợ thiết kế phụ thuộc |
| Bounded Context khác Aggregate thế nào? | Context giới hạn mô hình/ngôn ngữ; Aggregate giới hạn nhất quán khi thao tác |
| Vì sao Order không nên gọi Stripe trực tiếp? | Core cần phụ thuộc port, adapter chịu biến đổi tích hợp |
| Vì sao Service không nên chứa toàn bộ quy tắc? | Aggregate phải giữ invariant, service điều phối use case |
| DB đã lưu nhưng event chưa gửi thì sao? | Outbox lưu cùng transaction; publisher phát tiếp; consumer chống trùng |
| Timeout, retry, breaker và bulkhead khác nhau thế nào? | Giới hạn chờ; thử lại; ngắt phụ thuộc lỗi; cô lập tài nguyên |
| C4, arc42 và ADR có thay thế nhau không? | C4 biểu diễn, arc42 tổ chức hồ sơ, ADR giải thích quyết định |
| Khi nào một pattern đáng dùng? | Có điểm biến đổi/rủi ro cụ thể và lợi ích lớn hơn chi phí gián tiếp |
| Làm sao chứng minh kiến trúc đáp ứng yêu cầu? | Truy vết từ kịch bản đến triển khai và thực nghiệm đối chiếu số đo |

**Bài tự luyện xuyên suốt:** Chọn luồng đặt hàng, viết một kịch bản chất lượng, xác định Bounded Context, thiết kế Aggregate và ports, chọn cơ chế chịu lỗi, vẽ C4 phù hợp, ghi một ADR và đề xuất phép kiểm chứng. Nếu giải thích được lý do của từng bước, bạn đã nối được các mảng kiến thức của học phần.
