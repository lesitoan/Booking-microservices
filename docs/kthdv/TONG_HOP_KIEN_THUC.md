# Tổng hợp kiến thức Kiến trúc hướng dịch vụ

Tài liệu này tổng hợp toàn bộ Word, PDF và mã Java trong `docs/kthdv`, kể cả các thư mục con. Trục kiến thức là **thiết kế dịch vụ có ranh giới nghiệp vụ rõ, hợp đồng ổn định, giao tiếp phù hợp, vận hành được khi lỗi và bảo vệ dữ liệu xuyên suốt**.

Các ví dụ Socket, Service Registry, Saga và benchmark chủ yếu phục vụ thực hành. Tài liệu phân biệt yêu cầu bài tập với những gì mã nguồn đã hiện thực; số đo hiệu năng cần được thu từ phép thử thực tế, không suy ra từ nhãn công nghệ hoặc thông báo console.

## Mục lục

- [1. Bản đồ kiến thức và tài liệu nguồn](#1-ban-do)
- [2. Từ gọi hàm cục bộ đến dịch vụ phân tán](#2-distributed)
- [3. Tám nguyên lý thiết kế SOA](#3-soa)
- [4. Hợp đồng dịch vụ và versioning](#4-contract)
- [5. SOAP, WSDL và mô hình Provider–Registry–Consumer](#5-soap)
- [6. REST, GraphQL và gRPC](#6-api)
- [7. Service Discovery, load balancing và vòng đời](#7-discovery)
- [8. Retry, idempotency và resilient messaging](#8-reliability)
- [9. Giao dịch phân tán và Saga](#9-saga)
- [10. DDD và ranh giới microservices](#10-ddd)
- [11. Service Security](#11-security)
- [12. Tích hợp doanh nghiệp và ESB](#12-esb)
- [13. Đọc benchmark đúng cách](#13-benchmark)
- [14. Những giới hạn của mã thực hành](#14-code)
- [15. Lộ trình và câu hỏi tự ôn](#15-on-tap)

<a id="1-ban-do"></a>
## 1. Bản đồ kiến thức và tài liệu nguồn

```mermaid
flowchart TD
    A[DDD xác định ranh giới nghiệp vụ] --> B[SOA và hợp đồng dịch vụ]
    B --> C[SOAP REST GraphQL gRPC]
    B --> D[Discovery và vòng đời]
    C --> E[Độ trễ và lỗi giao tiếp]
    D --> E
    E --> F[Timeout Retry Idempotency]
    F --> G[Messaging Outbox Saga]
    B --> H[Security và quản trị contract]
    G --> I[Tích hợp doanh nghiệp và ESB]
    H --> I
    C --> J[Đo payload latency query count]
```

| Tài liệu | Nội dung chính | Điều cần rút ra |
| --- | --- | --- |
| [lab1SV.pdf](lab1SV.pdf) | In-memory call so với TCP Socket | Gọi mạng có độ trễ và lỗi riêng, dù API có hình thức giống gọi hàm |
| [lab2SV.pdf](lab2SV.pdf) | Tám nguyên lý SOA qua luồng đặt hàng | Contract, autonomy, statelessness, discovery và composability phối hợp với nhau |
| [lab3SV.pdf](lab3SV.pdf) | Contract-first và v1/v2 của dữ liệu khách hàng | Thay mô hình nội bộ phải giữ hợp đồng với consumer cũ |
| [API_SOAP.docx](API_SOAP.docx) | Câu hỏi về SOAP, WSDL, stub/skeleton, UDDI | Hiểu hợp đồng, cấu trúc thông điệp và chi phí trừu tượng hóa |
| [lab_REST_GRAPHQL.docx](lab_REST_GRAPHQL.docx) | Thư viện Author–Book–Loan, REST, định hướng GraphQL | So sánh trên cùng nghiệp vụ và dữ liệu; nhận diện over-fetching, N+1 |
| [lab05sv/lab5SV.docx](lab05sv/lab5SV.docx) | Client-side discovery và quản lý vòng đời | Register, heartbeat, discover, deregister/evict |
| [SimpleServiceRegistry.java](lab05sv/SimpleServiceRegistry.java) | Registry HTTP, danh sách địa chỉ | Đường đi của register/discover; chưa có đầy đủ vòng đời |
| [PaymentServiceInstance.java](lab05sv/PaymentServiceInstance.java) | Provider tự đăng ký | Cách instance công bố địa chỉ |
| [OrderServiceConsumer.java](lab05sv/OrderServiceConsumer.java) | Tra cứu và Round Robin | Client tự chọn đích và gọi trực tiếp |
| [lab07sv/lab7sv.docx](lab07sv/lab7sv.docx) | Lỗi giao tiếp, idempotency, Saga | Retry an toàn và nhất quán cuối cùng |
| [PaymentIdempotentService.java](lab07sv/PaymentIdempotentService.java), [ReliablePaymentClient.java](lab07sv/ReliablePaymentClient.java) | Mô phỏng mất phản hồi sau xử lý | Giữ nguyên khóa nghiệp vụ qua các lần thử |
| [OrderSagaEvent.java](lab07sv/OrderSagaEvent.java), [SimpleEventBroker.java](lab07sv/SimpleEventBroker.java) | Event và broker giả lập | Cách phát/nhận tín hiệu giữa các bước |
| [InventorySagaService.java](lab07sv/InventorySagaService.java), [PaymentSagaService.java](lab07sv/PaymentSagaService.java), [SagaTransactionDemo.java](lab07sv/SagaTransactionDemo.java) | Trừ kho, lỗi thanh toán và hoàn kho | Bù trừ là hành động nghiệp vụ mới |
| [Lab-ddd.docx](Lab-ddd.docx) | Bài học DDD qua ví dụ Library | Context, Aggregate, ports/adapters, Domain/Integration Events |
| [TimHieuServiceSecuriry.docx](TimHieuServiceSecuriry.docx) | Câu hỏi bảo mật dịch vụ | Xác thực, phân quyền, TLS, token, service identity và audit |
| [Báo cáo Giao tiếp dịch vụ và ESB](B%C3%A1o%20c%C3%A1o%20t%C3%ACm%20hi%E1%BB%83u%20v%E1%BB%81%20Giao%20ti%E1%BA%BFp%20d%E1%BB%8Bch%20v%E1%BB%A5%20%26%20ESB.pdf) | Sync/async, message envelope, Saga, legacy integration | Kết hợp mô hình giao tiếp và giữ ownership của service |
| [lab10sv/lab10.docx](lab10sv/lab10.docx) | GraphQL/gRPC và benchmark 1.000 sản phẩm | Đo payload, thời gian xử lý và số truy vấn riêng biệt |
| [Product.java](lab10sv/Product.java), [Review.java](lab10sv/Review.java), [MockDatabase.java](lab10sv/MockDatabase.java) | Dataset và bộ đếm query | 1.000 Product, mỗi Product có 5 Review; phân biệt truy vấn thường với batch |
| [RestSerializer.java](lab10sv/RestSerializer.java), [GrpcSerializer.java](lab10sv/GrpcSerializer.java) | JSON và mã nhị phân kiểu Protobuf | Dung lượng phụ thuộc cách biểu diễn dữ liệu |
| [GraphQLDataFetcherEngine.java](lab10sv/GraphQLDataFetcherEngine.java), [GrpcBinaryStreamProcessor.java](lab10sv/GrpcBinaryStreamProcessor.java), [OmniCorpBenchmarkApp.java](lab10sv/OmniCorpBenchmarkApp.java) | Selection set, batch fetch, varint và chương trình đo | Hiểu cả mục đích lẫn giới hạn của phép mô phỏng |

**Liên hệ học phần:** Bản [tổng hợp KTPM](../ktpm/TONG_HOP_KIEN_THUC.md) giải thích thêm cách chọn kiến trúc theo thuộc tính chất lượng, tổ chức core bằng SOLID/Clean/Hexagonal và ghi quyết định qua C4, arc42, ADR.

<a id="2-distributed"></a>
## 2. Từ gọi hàm cục bộ đến dịch vụ phân tán

### 2.1. Khác biệt vật lý

| Tiêu chí | Gọi hàm trong tiến trình | Gọi dịch vụ qua mạng |
| --- | --- | --- |
| Truyền dữ liệu | Tham số/đối tượng trong bộ nhớ | Serialize → truyền byte → deserialize |
| Chi phí | Thực thi và truy cập bộ nhớ | Thêm kết nối, giao thức, mạng và xử lý đầu cuối |
| Lỗi | Lỗi logic, tài nguyên, tiến trình | Thêm từ chối kết nối, timeout, đứt kết nối và lỗi từng phần |
| Kết quả không rõ | Thường dễ theo dõi trong cùng luồng | Phía nhận có thể đã xử lý dù caller chưa nhận phản hồi |
| Phòng vệ | Validation, exception handling | Thêm timeout, retry có kiểm soát, idempotency và quan sát phân tán |

Trong lab1, Inventory Socket Server chạy cổng `9090`; Order Client gửi mã sản phẩm và số lượng rồi đọc kết quả. Tắt server giúp quan sát `ConnectException`. Đây là bài học về phụ thuộc mạng, không phải kết luận rằng monolith không thể lỗi.

### 2.2. Timeout tạo ra trạng thái chưa xác định

```text
Client gửi yêu cầu thanh toán
  → Server trừ tiền thành công
  → Phản hồi bị mất
  → Client thấy timeout
```

Client không thể kết luận “chưa trừ tiền”. Retry thiếu bảo vệ có thể lặp tác dụng. Vì vậy, API phân tán cần contract về thời hạn, lỗi, khóa chống trùng và cách tra cứu kết quả.

Số liệu nanosecond/millisecond trong lab1 là ví dụ hoặc phép đo tại máy thử. Không coi tỷ lệ “chậm hơn hàng chục nghìn lần” là hằng số cho mọi hệ thống.

<a id="3-soa"></a>
## 3. Tám nguyên lý thiết kế SOA

| Nguyên lý | Ý nghĩa | Ví dụ trong lab2 | Điều dễ hiểu sai |
| --- | --- | --- | --- |
| Standardized Service Contract | Thống nhất khả năng, dữ liệu và quy tắc giao tiếp | Interface và request/response | Có Java interface chưa đủ mô tả contract qua mạng |
| Loose Coupling | Giảm phụ thuộc vào implementation và chi tiết triển khai | Phụ thuộc interface, tra địa chỉ động | Bỏ hard-code IP chưa loại bỏ coupling về dữ liệu hay thời gian |
| Service Abstraction | Che giấu chi tiết không thuộc hợp đồng | Ẩn cách tích hợp gateway thanh toán | Vẫn phải công bố lỗi và hành vi caller cần biết |
| Service Reusability | Khả năng dùng lại năng lực phù hợp | Notification hoặc Payment phục vụ nhiều luồng | Không tạo một service tổng quát ôm mọi nghiệp vụ |
| Service Autonomy | Tự quản lý logic và dữ liệu của mình | Inventory có kho dữ liệu riêng | Service khác không được tùy ý sửa DB của nó |
| Service Statelessness | Giảm phụ thuộc session nằm trong RAM instance | Request mang thông tin cần thiết | Không có nghĩa service không lưu DB hay lịch sử giao dịch |
| Service Discoverability | Có thể tìm hiểu và định vị dịch vụ | Registry trong lab | Registry runtime chỉ là một phần; còn cần mô tả contract và owner |
| Service Composability | Kết hợp dịch vụ thành quy trình | OrderOrchestrator phối hợp kho, tiền và thông báo | Gọi liên tiếp chưa tự xử lý được lỗi giữa chừng |

Trong ví dụ lab2, Registry và các service được mô phỏng trong cùng chương trình; URL được tra cứu nhưng quy trình vẫn gọi đối tượng Java. Bài giúp hiểu nguyên lý, chưa chứng minh các service đã triển khai độc lập qua HTTP.

<a id="4-contract"></a>
## 4. Hợp đồng dịch vụ và versioning

### 4.1. Bốn phần của contract

| Thành phần | Quy định điều gì? | Ví dụ lab3 |
| --- | --- | --- |
| Functional Contract | Có nghiệp vụ nào và cách gọi ra sao | `getCustomerProfileV1()`, `getCustomerProfileV2()` |
| Data Contract | Trường, kiểu và ràng buộc dữ liệu | `customerId`, `fullName`, `email`; v2 có `firstName`, `lastName` |
| Message Contract | Cấu trúc thông điệp trên đường truyền | JSON response và error envelope |
| Policy Contract | Điều kiện và chính sách sử dụng | Kiểm tra ID, xác thực/phân quyền, rate limit |

Contract tốt cũng cần nêu rõ đơn vị, timezone, nullability, lỗi, giới hạn, idempotency và hành vi khi request lặp. Mô hình DB nội bộ không nên trở thành hợp đồng công khai một cách tự động.

### 4.2. Tương thích ngược

Ví dụ đổi `fullName` thành hai trường tên là thay đổi có thể làm hỏng consumer cũ. Cách xử lý trong lab là giữ v1, bổ sung v2 và mapping từ cùng dữ liệu nội bộ ra từng DTO.

Các bước tiến hóa hợp đồng:

1. Xác định consumer nào đang dùng phiên bản cũ.
2. Giữ hành vi cũ khi thêm phiên bản mới hoặc trường tùy chọn phù hợp.
3. Kiểm tra schema và contract với consumer.
4. Thông báo deprecation, theo dõi mức sử dụng và hỗ trợ di chuyển.
5. Ngừng phiên bản cũ sau khi đạt điều kiện đã thống nhất.

Thêm trường cũng cần kiểm tra parser phía nhận; không mặc định mọi consumer đều bỏ qua trường lạ. Thay đổi ý nghĩa trường dù giữ nguyên kiểu vẫn có thể phá contract.

### 4.3. Chuẩn hóa lỗi

Một error envelope nên có mã lỗi ổn định, thông báo phù hợp, thời điểm và mã truy vết khi cần. Không đưa stack trace, mật khẩu hay chi tiết nội bộ ra client.

**Lưu ý mã lab3:** Bộ đếm được mô tả là giới hạn request/phút nhưng đoạn ảnh chỉ tăng bộ đếm, chưa có cửa sổ thời gian/reset. Đây chưa phải rate limiter hoàn chỉnh. JSON tạo bằng nối chuỗi cũng chỉ là minh họa, cần xử lý escape đúng khi triển khai.

<a id="5-soap"></a>
## 5. SOAP, WSDL và mô hình Provider–Registry–Consumer

### 5.1. Cấu trúc thông điệp SOAP

```xml
<Envelope>
  <Header>
    <!-- Metadata và chính sách nếu có -->
  </Header>
  <Body>
    <!-- Nội dung nghiệp vụ hoặc Fault -->
  </Body>
</Envelope>
```

Đây là sơ đồ cấu trúc rút gọn, không phải XML request hoàn chỉnh để gửi trực tiếp. `Envelope` là vỏ thông điệp; `Header` là phần tùy chọn dùng cho metadata và các cơ chế như bảo mật, định tuyến; `Body` mang nội dung nghiệp vụ hoặc SOAP Fault.

Phần Header tách khỏi Body để thành phần trung gian có thể xử lý các header nhắm tới nó mà không phải hiểu toàn bộ nghiệp vụ đích. Việc xử lý thực tế phụ thuộc vai trò và cấu hình của các nút trung gian.

**Fault** biểu diễn lỗi ở tầng SOAP. Không đồng nhất HTTP status với thành công nghiệp vụ: cách ánh xạ Fault sang HTTP phụ thuộc phiên bản/binding và loại lỗi; tình huống HTTP 500 thường xuất hiện trong SOAP over HTTP. Một phản hồi nghiệp vụ “không đủ số dư” cũng có thể được thiết kế thành kết quả nghiệp vụ thay vì Fault.

### 5.2. WSDL tách hợp đồng trừu tượng với cách triển khai

Theo các thành phần WSDL 1.1 mà tài liệu đặt câu hỏi:

| Thành phần | Vai trò |
| --- | --- |
| Types / schema | Kiểu dữ liệu |
| Message | Dữ liệu trao đổi cho từng thông điệp |
| PortType | Các operation và quan hệ input/output ở mức trừu tượng |
| Binding | Cách gắn operation với giao thức và định dạng cụ thể |
| Service / Port | Endpoint cung cấp binding |

Khi đổi kênh truyền, mục tiêu là giữ phần nghiệp vụ trừu tượng nếu hợp đồng không đổi, đồng thời thay binding/endpoint thích hợp. Không coi WSDL đơn thuần là danh sách URL.

### 5.3. Stub và Skeleton

```text
Client gọi method
  → Stub serialize request
  → SOAP message qua transport
  → phía server giải mã / dispatch
  → implementation thực thi
  → serialize response hoặc Fault
  → Client deserialize và nhận kết quả
```

Stub làm API thuận tiện nhưng không làm biến mất độ trễ hay lỗi mạng. XML, kiểm tra schema và cơ chế bảo mật tạo contract chặt chẽ, đồng thời tiêu tốn CPU, bộ nhớ và dung lượng truyền.

### 5.4. Tam giác SOA

**Provider publish → Consumer find qua Registry → Consumer bind/call Provider.** Registry hỗ trợ mô tả hoặc định vị dịch vụ, không thay thế thỏa thuận nghiệp vụ, quyền truy cập và trách nhiệm giữa hai bên.

Tài liệu dùng UDDI để đặt vấn đề registry kinh điển và so sánh với discovery như Eureka/Consul. Khi ôn, cần phân biệt **tìm và hiểu dịch vụ** với **tìm instance đang chạy của một dịch vụ đã có hợp đồng**.

<a id="6-api"></a>
## 6. REST, GraphQL và gRPC

### 6.1. Chọn theo nhu cầu tương tác

| Tiêu chí | REST qua HTTP trong bài | GraphQL | gRPC trong định hướng bài |
| --- | --- | --- | --- |
| Cách nhìn | Tài nguyên và biểu diễn | Schema có kiểu, client chọn trường | Các RPC có hợp đồng kiểu rõ |
| Dữ liệu | JSON trong lab | Thường request/query và response JSON | Thường Protobuf nhị phân |
| Phù hợp | API tài nguyên, tương tác web, tích hợp dễ kiểm tra | Màn hình cần tổ hợp dữ liệu và selection linh hoạt | Giao tiếp service với contract rõ, nhu cầu streaming |
| Lợi thế | HTTP semantics và khả năng cache rõ | Giảm dữ liệu thừa theo nhu cầu client | Biểu diễn gọn, code generation và các kiểu streaming |
| Chi phí | Có thể cần nhiều request hoặc endpoint tổng hợp | Resolver phức tạp, N+1, kiểm soát chi phí truy vấn | Quản lý schema, công cụ và khả năng tương thích client |

REST là phong cách kiến trúc, GraphQL là ngôn ngữ truy vấn cùng mô hình thực thi, gRPC là framework RPC. Chúng không nằm hoàn toàn cùng một tầng khái niệm. Không có lựa chọn nhanh nhất cho mọi workload.

### 6.2. REST trong bài thư viện

Mô hình dùng chung là `Author` có nhiều `Book`, mỗi `Book` có nhiều `Loan`. Phía API cần liệt kê/lọc, xem chi tiết, thêm sách, tạo phiếu mượn và đánh dấu trả sách.

| Thao tác | Thiết kế minh họa | Kết quả cần phân biệt |
| --- | --- | --- |
| Liệt kê/lọc sách | `GET /books?authorId=A1&year=2010` | `200`; tham số sai trả lỗi client |
| Xem sách | `GET /books/{id}` | `200` hoặc `404` |
| Tạo sách | `POST /books` | `201` và `Location: /books/{id}` |
| Tạo phiếu mượn | `POST /loans` | Kiểm tra sách và dữ liệu nghiệp vụ |
| Đánh dấu trả | Ví dụ `PATCH /loans/{id}` | Contract quy định trường và chuyển trạng thái hợp lệ |

Hai dòng sau là gợi ý hệ thống hóa thiết kế; cần thống nhất với implementation khi làm bài.

Các mã cần hiểu: `400` cho request không hợp lệ, `401` khi thiếu/xác thực không hợp lệ, `403` khi không được phép, `404` khi tài nguyên không tồn tại, `405` khi method không được hỗ trợ, `409` cho xung đột, `422` cho một số lỗi nội dung có cấu trúc đúng nhưng không thể xử lý theo contract, `500` cho lỗi phía server.

Dùng danh từ cho URI là quy ước thiết kế hữu ích, không phải chỉ riêng việc viết `/getBooks` đã đủ để kết luận toàn API vi phạm một ràng buộc REST. Điều cốt lõi là semantics của tài nguyên, phương thức và biểu diễn được dùng nhất quán.

Lab yêu cầu ít nhất một GET có `Cache-Control`. Khả năng cache phụ thuộc dữ liệu, quyền truy cập và header; không diễn giải thành quy luật tuyệt đối “mọi GET đều cache được, mọi POST đều không thể cache”.

### 6.3. GraphQL, over-fetching và N+1

**Over-fetching:** Client chỉ cần `title`, tên tác giả và số phiếu chưa trả nhưng nhận cả một biểu diễn sách lớn.

**Nhiều request ở client:** Client lấy danh sách sách rồi gọi từng endpoint để lấy dữ liệu liên quan. Có thể giảm bằng endpoint tổng hợp, embedding hoặc query GraphQL phù hợp.

**N+1 phía server:** Một truy vấn lấy N sản phẩm, sau đó mỗi sản phẩm lại gây một truy vấn lấy reviews. Dù client chỉ gửi một request GraphQL, server vẫn có thể thực hiện `1 + N` truy vấn.

```text
Không batch: lấy 1.000 sản phẩm + 1.000 lần lấy reviews = 1.001 query
Có batch:    lấy 1.000 sản phẩm + 1 lần lấy reviews theo danh sách ID = 2 query
```

Đó là cách đếm của `MockDatabase` trong lab10. **Selection set** chọn dữ liệu cần trả; **batching/DataLoader** giảm số lượt truy vấn. Hai cơ chế giải quyết hai vấn đề khác nhau. N+1 cũng có thể xảy ra trong REST nếu backend tải dữ liệu theo cùng cách.

GraphQL trả cấu trúc `data` và có thể có `errors`; một phản hồi nhận được ở HTTP không đồng nghĩa mọi field đều thành công. Resolver cần tôn trọng quyền truy cập và giới hạn độ phức tạp, độ sâu, phân trang của query.

### 6.4. gRPC, Protobuf và varint

Protobuf dùng field number và wire type để mô tả dữ liệu trên đường truyền; có thể biểu diễn string, number và message lồng nhau mà không lặp toàn bộ tên thuộc tính kiểu JSON.

```text
tag = (fieldNumber << 3) | wireType
```

Trong bài, các wire type được minh họa gồm `0` cho varint, `1` cho giá trị 64 bit, `2` cho dữ liệu có độ dài như string/message, `5` cho giá trị 32 bit. Varint ghi mỗi byte tối đa 7 bit dữ liệu; bit cao báo còn byte tiếp theo.

Ví dụ số nguyên dương `150` có varint `0x96 0x01`. Tag cũng được mã hóa dạng varint, nên không phải mọi tag đều chỉ dài một byte.

Mã nhị phân/serialization không đồng nghĩa nén dữ liệu như gzip. Hiệu quả payload còn phụ thuộc schema và giá trị. Hàm `streamProducts()` gọi observer trong Java là mô phỏng giao diện streaming, chưa phải một kết nối gRPC/HTTP/2 thực.

<a id="7-discovery"></a>
## 7. Service Discovery, load balancing và vòng đời

### 7.1. Đường đi trong lab5

```mermaid
sequenceDiagram
    participant P as Payment Instance
    participant R as Registry
    participant O as Order Consumer
    P->>R: Register địa chỉ
    O->>R: Discover PaymentService
    R-->>O: Danh sách instance
    O->>O: Chọn theo Round Robin
    O->>P: Gọi trực tiếp /pay
    P-->>O: Kết quả
```

Registry mẫu ở cổng `8000`; bài yêu cầu hai Payment Instance ở `9001` và `9002`. Registry trả danh sách địa chỉ phân cách bằng dấu phẩy; Consumer tự chọn và gọi đích.

| Mô hình | Ai chọn instance? | Trade-off |
| --- | --- | --- |
| Client-side Discovery | Client/library của caller | Client phải quản lý discovery, cache, chọn đích và xử lý lỗi |
| Server-side Discovery | Router/load balancer/proxy | Client gọi điểm vào ổn định; thành phần trung gian phải được vận hành phù hợp |

Khác biệt cốt lõi là vị trí thực hiện định vị và định tuyến, không bắt buộc phải có một loại phần cứng riêng.

### 7.2. Vòng đời được yêu cầu bổ sung

1. **Register:** Instance công bố tên, địa chỉ và trạng thái.
2. **Heartbeat:** Instance gửi tín hiệu định kỳ; bài dùng chu kỳ hai giây.
3. **Discover:** Consumer nhận các instance sẵn sàng phục vụ.
4. **Deregister:** Instance chủ động rút khi dừng có kiểm soát.
5. **Evict:** Registry loại instance quá hạn khi crash/mất liên lạc.

Với timeout sáu giây và quét mỗi ba giây, một instance thường bị loại sau khoảng sáu đến chín giây kể từ heartbeat cuối, còn phụ thuộc lịch chạy và điều kiện thực tế. Không khẳng định loại bỏ đúng thời điểm giây thứ sáu.

**Graceful Shutdown** tạo cơ hội deregister và hoàn tất công việc đang xử lý. **Sudden Crash** không bảo đảm hook được chạy nên cần timeout/health check. Dù deregister thành công, consumer có cache cũ hoặc request đang bay vẫn có thể gặp lỗi.

### 7.3. Các bảo vệ phía Consumer

- Timeout kết nối và đọc phản hồi.
- Cache danh sách instance để chịu gián đoạn Registry, kèm chính sách hết hạn và làm mới.
- Retry có giới hạn sang đích khác khi an toàn.
- Circuit Breaker cho phụ thuộc hoặc instance lỗi.
- Tránh retry làm lặp tác dụng thanh toán.

Heartbeat kiểu **push** do instance chủ động gửi; health check kiểu **pull** do thành phần giám sát chủ động gọi. Heartbeat thể hiện liveness cơ bản, chưa chắc chứng minh mọi dependency của service đều sẵn sàng phục vụ.

<a id="8-reliability"></a>
## 8. Retry, idempotency và resilient messaging

### 8.1. Retry phải bảo toàn ý định nghiệp vụ

```text
Tạo paymentAttemptId / idempotencyKey cho một ý định thanh toán
  → lần gọi 1 dùng khóa K
  → timeout
  → lần gọi 2 vẫn dùng khóa K
  → phía nhận trả kết quả đã lưu hoặc tiếp tục theo trạng thái đã biết
```

Nếu mỗi retry sinh khóa mới, phía nhận xem đó là các thao tác khác nhau và có thể trừ tiền nhiều lần.

**Idempotency** nghĩa là lặp cùng thao tác theo contract không làm lặp tác dụng nghiệp vụ. Các lần trả lời có thể khác về mã thông báo hoặc metadata. Phía nhận cần kiểm tra khóa có bị dùng lại với payload khác hay không.

Trong triển khai thực, chống trùng cần xem xét:

- Khóa thuộc phạm vi nào: service, tenant, người dùng, loại thao tác?
- Khóa và kết quả tồn tại bao lâu, có sống qua restart không?
- Hai request cùng khóa đến đồng thời được phối hợp thế nào?
- Việc ghi kết quả chống trùng và cập nhật dữ liệu có nguyên tử không?
- Nếu gọi tiếp một hệ thống ngoài, contract chống trùng ở hệ thống đó là gì?

### 8.2. Phân biệt lỗi kỹ thuật và lỗi nghiệp vụ

| Tình huống | Hướng xử lý |
| --- | --- |
| Mất kết nối hoặc phụ thuộc tạm thời không sẵn sàng | Retry có giới hạn, backoff/jitter, deadline; tra kết quả nếu chưa rõ tác dụng |
| Không đủ số dư | Trả kết quả nghiệp vụ; không retry mù cùng điều kiện |
| Sai schema hoặc input không hợp lệ | Sửa input hoặc cách ly message, thay vì thử vô hạn |
| Chưa biết thanh toán đã thực hiện hay chưa | Giữ trạng thái đang xử lý/chưa xác định và đối soát |

### 8.3. Delivery semantics và Outbox

At-least-once delivery cho phép nhận trùng khi ACK hoặc kết nối thất lạc. Hiệu ứng nghiệp vụ “một lần” cần cơ chế phía ứng dụng, không chỉ dựa vào broker.

**Dual-write problem:** Ghi DB thành công rồi phát event thất bại làm hai hệ thống lệch nhau. Transactional Outbox ghi dữ liệu và event vào cùng transaction cục bộ, sau đó publisher chuyển event sang broker. Publisher có thể phát lại nên consumer vẫn cần idempotency.

Luồng xử lý tin cậy trong báo cáo ESB:

```text
Nhận command → kiểm tra schema và quyền → kiểm tra idempotency
  → transaction nghiệp vụ + lưu kết quả/outbox
  → ACK sau commit
  → publisher phát event
```

Retry theo giới hạn → DLQ → cảnh báo → sửa và replay có kiểm soát. DLQ cần owner xử lý và thông tin chẩn đoán được che dữ liệu nhạy cảm.

### 8.4. Message envelope

| Trường | Mục đích |
| --- | --- |
| `messageId` | Định danh message theo quy ước phát/giao lại của hệ thống |
| `idempotencyKey` | Nhận diện ý định nghiệp vụ để tránh lặp tác dụng |
| `correlationId` | Liên kết các bước trong cùng hành trình |
| `causationId` | Chỉ ra message gây nên message hiện tại |
| `type`, `version` | Xác định loại và schema |
| `occurredAt` | Thời điểm sự kiện xảy ra |
| `traceparent` | Truyền ngữ cảnh tracing |

Không dùng `messageId` và `idempotencyKey` thay thế nhau một cách máy móc: cùng một ý định nghiệp vụ có thể được gửi lại dưới một message mới.

<a id="9-saga"></a>
## 9. Giao dịch phân tán và Saga

### 9.1. ACID cục bộ và nhất quán liên dịch vụ

Mỗi service có thể dùng transaction ACID trong DB của mình. Một lệnh `ROLLBACK` ở Payment DB không tự đảo được transaction đã commit ở Inventory DB.

Saga chia quy trình thành các transaction cục bộ. Khi bước sau không thể tiếp tục, hệ thống thực hiện **compensating transactions** để khôi phục kết quả nghiệp vụ phù hợp.

**Lưu ý cách diễn đạt trong lab:** Database-per-Service không làm ACID hay 2PC “bị vô hiệu hóa”. Transaction cục bộ vẫn có ACID; giao dịch phân tán/2PC đòi hỏi các thành phần tham gia và tạo đánh đổi về coupling, chặn và vận hành. Saga là một lựa chọn cho phối hợp qua service, không phải phép thay thế có cùng ngữ nghĩa rollback.

### 9.2. Kịch bản kho và thanh toán trong lab7

```mermaid
sequenceDiagram
    participant O as Order
    participant B as Broker giả lập
    participant I as Inventory
    participant P as Payment
    O->>B: ORDER_CREATED
    B->>I: Xử lý đặt hàng
    I->>I: Kho 10 xuống 8
    B->>P: Xử lý thanh toán
    P->>P: Cần 160.000 nhưng ví có 50.000
    P->>B: PAYMENT_FAILED
    B->>I: Thực hiện bù trừ
    I->>I: Kho 8 trở lại 10
```

Kết quả mong đợi sau khi hoàn thiện `TODO`: tồn kho trở lại `10`, trạng thái `COMPENSATED`. Đây là mục tiêu thí nghiệm, chưa phải kết quả của mã khung hiện tại.

**Compensation khác rollback:** Hoàn kho hoặc hoàn tiền là thao tác mới, có thể thất bại, được retry và cần idempotency. Email đã gửi hoặc hàng đã giao không thể luôn “đảo ngược” như thay đổi chưa commit trong DB.

### 9.3. Choreography và Orchestration

| Tiêu chí | Choreography | Orchestration |
| --- | --- | --- |
| Điều khiển | Service phản ứng event rồi phát tiếp | Coordinator lưu trạng thái và gửi command |
| Ưu điểm | Ít điều phối tập trung, phù hợp phản ứng đơn giản | Luồng nhiều bước rõ, dễ theo dõi và xử lý nhánh lỗi |
| Chi phí | Luồng phân tán, coupling ngầm, khó lần theo khi nhiều bước | Coordinator cần bền vững, phục hồi được và không ôm domain logic |
| Ví dụ trong nguồn | Lab Saga qua broker giả lập | Báo cáo đề xuất workflow Order–Inventory–Payment–Shipping |

Saga thực tế cần saga ID, trạng thái lưu bền vững, timeout từng bước, xử lý message trùng/sai thứ tự, bù trừ lặp an toàn và cơ chế xử lý thủ công khi không thể tự phục hồi.

Không bù trừ mù quáng ngay khi timeout thanh toán. Nếu đã trừ tiền nhưng phản hồi mất, cần xác định kết quả trước hoặc có quy trình đối soát và trạng thái rõ ràng.

<a id="10-ddd"></a>
## 10. DDD và ranh giới microservices

### 10.1. Chia theo nghiệp vụ

`Lab-ddd.docx` dùng bài toán Library để đặt vấn đề: hệ thống nên được chia theo năng lực nghiệp vụ và trách nhiệm dữ liệu, thay vì mỗi danh từ hoặc bảng DB là một microservice.

| Context theo mô tả bài học | Mối quan tâm |
| --- | --- |
| Catalogue | Danh mục, ISBN, tác giả, thông tin sách |
| Lending | Giữ sách, mượn, trả, quá hạn, quyền và điều kiện mượn |

`Book` ở Catalogue và `Book` ở Lending có thể mô tả cùng đối tượng ngoài đời nhưng cần mô hình khác nhau. Không nên mặc định tách `Book`, `Patron`, `Hold` thành ba service vì các quyết định nghiệp vụ có quan hệ nhất quán chặt chẽ.

### 10.2. Entity, Value Object và Aggregate

- **Entity:** Được nhận diện bằng ID, có vòng đời.
- **Value Object:** Được nhận diện bằng giá trị, thường bất biến, như một định danh được đóng gói hoặc khoảng thời gian.
- **Aggregate:** Ranh giới bảo vệ invariant và điều khiển thay đổi nhất quán.
- **Aggregate Root:** Điểm vào hợp lệ cho thao tác trên Aggregate.

Trong mô tả bài học, `AvailableBook`, `BookOnHold`, `CheckedOutBook` dùng kiểu để biểu diễn trạng thái. Lợi ích là giới hạn thao tác hợp lệ thay vì để mọi nơi tự gán chuỗi `status`.

Các business rules được tài liệu diễn giải gồm: Regular Patron giữ tối đa năm sách, Researcher không có giới hạn số lượng giữ như Regular, Restricted Book dành cho Researcher, không giữ đồng thời cùng bản sao, kiểm soát quá hạn và thời gian mượn. Đây là nội dung bài học; khi làm bài phân tích repository gốc cần đối chiếu ngữ cảnh và source của phiên bản được sử dụng.

### 10.3. Hexagonal và event

```text
Adapter nhận request
  → Application Service tải dữ liệu và điều phối
  → Domain Model kiểm tra quy tắc, thực hiện hành vi
  → Repository Port lưu trạng thái
  → Infrastructure Adapter thực hiện truy cập DB
```

Domain Event ghi nhận sự việc có nghĩa trong context; Integration Event công bố thay đổi cho bên ngoài. Khi mở rộng thành Catalogue, Lending, Profile, Notification, mỗi service sở hữu dữ liệu và trao đổi qua hợp đồng.

Tài liệu nhắc `JustForwardDomainEventPublisher` và `StoreAndForwardDomainEventPublisher` để đặt câu hỏi về phát ngay so với lưu rồi phát. Không suy ra chỉ từ tên lớp rằng repository gốc đã có Kafka/RabbitMQ, đúng cơ chế Outbox hay triển khai microservices. Các sơ đồ trong Word cũng ghi rõ một số luồng là đề xuất mở rộng.

<a id="11-security"></a>
## 11. Service Security

### 11.1. Xác thực khác phân quyền

| Khái niệm | Câu hỏi | Ví dụ |
| --- | --- | --- |
| Authentication | Bên gọi là ai? | Token hoặc chứng thư hợp lệ |
| Authorization | Bên gọi được làm gì với tài nguyên nào? | Alice được đọc tài khoản thuộc Alice |
| Confidentiality | Ai được đọc dữ liệu? | Mã hóa trên đường truyền và kiểm soát quyền đọc |
| Integrity | Dữ liệu có bị thay đổi trái phép không? | Kiểm tra toàn vẹn của kênh/thông điệp |
| Non-repudiation | Có bằng chứng gắn hành động với chủ thể không? | Cơ chế chữ ký và bằng chứng phù hợp với quy trình |
| Auditability | Có thể truy lại ai làm gì và kết quả không? | Audit log đầy đủ, được bảo vệ |

`GET /accounts/{accountId}` chỉ kiểm tra JWT rồi trả dữ liệu là chưa đủ. Service phải kiểm tra chủ thể có quyền với `accountId` được yêu cầu, tránh người dùng thay ID để xem tài khoản người khác.

Gateway không phải biên giới bảo mật duy nhất. Khi một service bị chiếm quyền, kẻ tấn công có thể di chuyển sang service khác nếu mạng nội bộ được tin tưởng tuyệt đối. Cần danh tính dịch vụ, quyền tối thiểu và kiểm tra tại nơi quản lý tài nguyên.

### 11.2. Transport-level và message-level security

**TLS/HTTPS** bảo vệ dữ liệu trên một kết nối giữa các điểm đầu cuối của kênh TLS. Khi Gateway chấm dứt TLS để xử lý HTTP, plaintext tồn tại tại đó. Có thể dùng TLS passthrough cho một số thiết kế; không phải mọi trung gian đều bắt buộc giải mã toàn bộ payload.

**Message-level security** ký hoặc mã hóa nội dung để bảo vệ thông điệp theo phạm vi đầu cuối mong muốn, kể cả khi đi qua nhiều chặng. WS-Security là chủ đề SOAP được tài liệu đặt ra. Đổi lại là chi phí xử lý, quản lý khóa và độ phức tạp.

TLS không tự tạo bằng chứng người dùng đã chủ ý phê duyệt giao dịch. Chữ ký cũng cần đi cùng quản lý khóa và bằng chứng thích hợp; không diễn giải thành bảo đảm tuyệt đối cho mọi tranh chấp.

### 11.3. IdP, SSO và JWT

- **Identity Provider (IdP)** tập trung quản lý danh tính và việc cấp thông tin xác thực, tránh mỗi service tự lưu mật khẩu.
- **SSO** giúp dùng một phiên đăng nhập cho nhiều ứng dụng phù hợp.
- JWT có chữ ký cho phép service kiểm tra tính xác thực/toàn vẹn token mà không cần tra mật khẩu ở mỗi request.
- Cần xác minh chữ ký với khóa/thuật toán được tin cậy, issuer, audience, thời hạn và quyền phù hợp.

**JWT có chữ ký không có nghĩa payload được mã hóa.** Không đặt mật khẩu hoặc bí mật vào token chỉ vì đã ký. Service cũng không nên coi số dư trong token cũ là số dư hiện tại.

Thu hồi token trước hạn cần cơ chế bổ sung như thời hạn access token ngắn, denylist/introspection hoặc phiên bản phiên đăng nhập; lựa chọn này tạo đánh đổi giữa statelessness và kiểm soát tức thời. IdP cần được bảo vệ và vận hành có dự phòng vì tập trung danh tính cũng tập trung rủi ro.

### 11.4. Service-to-service và audit

**Service Account / Workload Identity** nhận diện một ứng dụng hoặc tiến trình khi không có người dùng trực tiếp. mTLS cho phép hai đầu xác thực chứng thư lẫn nhau; vẫn cần phân quyền cho danh tính vừa được xác thực.

Audit log cần trả lời: **ai, làm gì, với tài nguyên nào, lúc nào, từ đâu, kết quả gì**, và liên kết được với request/giao dịch. Không ghi mật khẩu, khóa bí mật, token đầy đủ hoặc dữ liệu nhạy cảm không cần thiết. Audit log cần cơ chế bảo vệ truy cập và tính toàn vẹn thích hợp.

**Replay protection khác idempotency:** Chống replay ngăn tái sử dụng trái phép thông điệp/token theo chính sách; idempotency ngăn lặp tác dụng khi cùng ý định được gửi lại hợp lệ. Một hệ thống có thể cần cả hai.

<a id="12-esb"></a>
## 12. Tích hợp doanh nghiệp và ESB

Báo cáo trong thư mục đề xuất kết hợp: API Gateway cho điểm vào client/đối tác, REST/gRPC cho tương tác cần kết quả ngay, broker cho công việc dài và fan-out, adapter/ACL cho ERP/CRM và hệ thống legacy.

| Thành phần | Vai trò | Rủi ro nếu lạm dụng |
| --- | --- | --- |
| API Gateway | Định tuyến và chính sách ở điểm vào API | Trở thành nơi chứa quá nhiều nghiệp vụ |
| BFF | Tổng hợp/phục vụ nhu cầu frontend cụ thể | Lặp logic nghiệp vụ giữa nhiều BFF |
| Event Broker | Chuyển và lưu message theo cơ chế cấu hình | Backlog, schema không tương thích, cấp quyền topic quá rộng |
| ESB / Integration Layer | Tích hợp kỹ thuật, chuyển đổi giao thức, kết nối legacy | Trung tâm phát hành và mô hình chung quá cứng nhắc |
| ACL / Adapter | Dịch mô hình và giao thức ở ranh giới | Mapping khó kiểm soát nếu thiếu owner và contract |
| API Catalog / Schema Registry | Quản lý contract, owner và phiên bản | Tài liệu không khớp triển khai nếu thiếu quy trình cập nhật |

**ESB phù hợp trong phạm vi tích hợp cần nó**, nhất là tận dụng adapter legacy. Không nên gom toàn bộ business orchestration mới và mô hình nghiệp vụ của mọi domain vào một bus trung tâm.

Lộ trình di chuyển được báo cáo đề xuất:

1. Khảo sát interface, owner, dữ liệu, tần suất và mức độ quan trọng.
2. Bao bọc kết nối cũ bằng adapter/API facade.
3. Chuẩn hóa API/event có version, quan sát, DLQ và replay.
4. Di chuyển từng phần theo Strangler Pattern, chạy song song và đối soát.
5. Loại kết nối cũ khi đạt tiêu chí ổn định và có đường quay lui phù hợp.

Để vận hành cần theo dõi latency, lỗi, queue depth/consumer lag, tỷ lệ retry, DLQ và trạng thái Saga; dùng correlation ID/tracing để nối được luồng qua nhiều service.

<a id="13-benchmark"></a>
## 13. Đọc benchmark đúng cách

### 13.1. Ba đại lượng độc lập

| Đại lượng | Nó cho biết gì? | Cách đo trong bài |
| --- | --- | --- |
| Payload bytes | Dung lượng biểu diễn dữ liệu | Độ dài mảng byte, với JSON dùng UTF-8 |
| Processing latency | Chi phí công việc nằm trong vùng đo | Hiệu `System.nanoTime()`, đổi sang ms |
| DB query count | Số lần gọi thao tác tìm kiếm được đếm | Counter trong `MockDatabase`/`Store` |

Payload nhỏ chưa chắc xử lý nhanh; một request phía client chưa chắc ít query; ít query trong Map RAM chưa phản ánh toàn bộ hiệu năng DB thật.

### 13.2. Kết quả suy ra từ luồng mã, không phải số đo đã chạy

| Kịch bản lab10 | Query count theo mã | Ý nghĩa |
| --- | --- | --- |
| REST đầy đủ | 1 | Reviews đã được gắn sẵn vào Product khi tạo dataset |
| GraphQL sparse | 1 | Chọn ba trường `id`, `name`, `price` |
| GraphQL full theo N+1 | 1.001 | Một lần lấy Product, 1.000 lần lấy Review theo Product |
| GraphQL full có batch | 2 | Một lần lấy Product, một lần lấy Review theo danh sách ID |
| Nhị phân Protobuf trong lab | 1 | Serialize dữ liệu Product đã có sẵn |

Những con số này mô tả **bộ đếm được cài đặt**. Không thể từ đó kết luận “REST luôn một query còn GraphQL luôn N+1”.

### 13.3. Giới hạn cụ thể của `OmniCorpBenchmarkApp`

- Không dựng REST/GraphQL/gRPC server qua mạng trong phép đo này, nên chưa đo TLS, HTTP/2, round-trip, socket, framing hay concurrency thực.
- Sparse response dùng `Map/List.toString()`, không phải JSON GraphQL chuẩn; so sánh bytes chưa hoàn toàn cùng điều kiện serialization.
- Hai nhánh GraphQL full dùng lại `restBytes`, không thực hiện đầy đủ serialization riêng trong vùng đo.
- `GrpcSerializer` là encoder Java thủ công cho cấu trúc mẫu, chưa phải phép thử end-to-end của runtime gRPC.
- `GrpcBinaryStreamProcessor` được tạo trong chương trình nhưng nhánh benchmark serialize bằng `GrpcSerializer`; hoàn thiện `TODO` varint chưa đồng nghĩa con đường đó được benchmark.
- Nhãn “Avg Latency” trong bảng chưa tương ứng vòng đo lặp lấy trung bình: chương trình đo một lần mỗi nhánh và chia số nguyên sang ms, có thể mất phần thập phân.
- `MockDatabase` là Map trong RAM; query count là số lượt gọi hàm được tăng counter.

Để so sánh chặt chẽ hơn, giữ cùng dataset và trường dữ liệu, dùng encoder đúng định dạng, đặt cùng phạm vi đo, warm-up và đo nhiều lượt, tách thời gian lấy dữ liệu với serialization và truyền mạng. Ghi rõ điều kiện máy, có/không compression, số lượng đồng thời và tỷ lệ lỗi. Không điền số bytes/ms giả vào bảng báo cáo.

<a id="14-code"></a>
## 14. Những giới hạn của mã thực hành

| Nhóm mã | Điều đang có | Phần chưa nên coi là đã hoàn thiện |
| --- | --- | --- |
| Registry lab5 | `/register`, `/discover`, danh sách địa chỉ | Chưa có heartbeat, deregister, eviction hay cache fallback đầy đủ |
| Payment Instance lab5 | Tạo HTTP server và đăng ký | Port hiện gán cố định `9002`; đoạn đọc tham số bị comment, không tự chạy hai instance khác cổng chỉ bằng truyền args |
| Consumer lab5 | Hỏi Registry, Round Robin, gọi `/pay` | Chưa đặt timeout, retry/failover, cache danh sách; endpoint `/pay` là mô phỏng phản hồi |
| Chia sẻ dữ liệu Registry | `ConcurrentHashMap` chứa danh sách | Các `ArrayList` và chuỗi thao tác kiểm tra/thêm không tự trở thành atomic nhờ Map concurrent |
| Round Robin | `AtomicInteger` tăng chỉ số | `Math.abs(Integer.MIN_VALUE)` vẫn âm; cần cách lấy modulo phù hợp nếu hoàn thiện |
| Idempotency lab7 | Có nơi lưu khóa và hướng dẫn chống trùng | Các đoạn bảo vệ còn `TODO`; Map RAM không bảo đảm qua restart hoặc nhiều instance |
| Mô phỏng rớt phản hồi | `networkCounter` làm lỗi ở lượt lẻ | Đây là kịch bản luân phiên xác định, không phải xác suất ngẫu nhiên 50% ở mỗi request |
| Saga lab7 | Có phát event và trừ kho | Bù trừ và thanh toán còn `TODO`; trạng thái cuối mong đợi chưa được bảo đảm |
| Broker giả lập | Gọi các callback bằng thread, cùng tham chiếu event | Không có durability, ACK, replay; kết quả phụ thuộc thứ tự callback và chia sẻ trạng thái trong RAM |
| Kiểm tra kết thúc Saga | `Thread.sleep(2000)` rồi đọc kết quả | Thời gian ngủ không phải cơ chế chờ hoàn thành/quản lý transaction đáng tin cậy |
| API REST/GraphQL Word | Nêu mục tiêu hai API; phần triển khai có chi tiết REST | Không mặc định toàn bộ GraphQL server và dữ liệu thực thi đã được cung cấp |

**Cách đọc hữu ích:** Với mỗi bài, tách ba việc: nguyên lý muốn minh họa, hành vi mà source thực sự có, và những gì cần bổ sung khi triển khai. Không cần sửa các file gốc để dùng bản tổng hợp này làm tài liệu học.

<a id="15-on-tap"></a>
## 15. Lộ trình và câu hỏi tự ôn

### 15.1. Thứ tự học

1. **Lab1:** Nắm chi phí gọi mạng và tình huống kết quả chưa rõ sau timeout.
2. **Lab2–3:** Học tám nguyên lý SOA, bốn phần contract và versioning.
3. **SOAP và API:** Hiểu WSDL/stub; thiết kế REST trên mô hình thư viện; phân biệt GraphQL selection với batching.
4. **Lab5:** Lần theo Provider → Registry → Consumer; phân biệt register, heartbeat và eviction.
5. **Lab7:** Giải thích retry cùng key; mô tả transaction cục bộ và compensation.
6. **DDD:** Xác định Catalogue/Lending và invariant, tránh tách service theo từng entity.
7. **Security và ESB:** Đi theo một request xuyên các ranh giới, chỉ ra quyền, dữ liệu và contract ở mỗi chặng.
8. **Lab10:** Đọc phạm vi benchmark trước khi diễn giải kết quả.

### 15.2. Câu hỏi tự kiểm tra kèm ý trả lời

| Câu hỏi | Ý chính phải nói được |
| --- | --- |
| Vì sao stub không làm lời gọi mạng giống gọi RAM? | Chỉ che giao diện; vẫn có serialization, latency và lỗi từng phần |
| Stateless service có được dùng database không? | Có; stateless không đồng nghĩa không lưu trạng thái nghiệp vụ |
| Contract gồm gì ngoài danh sách method? | Dữ liệu, thông điệp, lỗi, chính sách và semantics |
| Làm sao tách `fullName` mà giữ client cũ? | Giữ contract cũ, mapping và lộ trình version/deprecation |
| SOAP Header khác Body ở đâu? | Metadata/chính sách và xử lý trung gian khác payload nghiệp vụ |
| GraphQL một request có tránh N+1 không? | Không; cần thiết kế resolver và batching phía server |
| Selection set khác DataLoader thế nào? | Chọn trường trả về khác gom truy vấn dữ liệu |
| Registry biết instance crash ngay không? | Không; cần timeout/health check và có khoảng trễ phát hiện |
| Vì sao heartbeat timeout dài hơn chu kỳ heartbeat? | Chừa dung sai độ trễ và lịch chạy, tránh loại nhầm instance |
| Retry cần khóa nào? | Khóa ổn định cho cùng ý định nghiệp vụ, không sinh lại mỗi lần |
| Outbox và idempotency có thay thế nhau không? | Không; một bên liên kết lưu DB/phát event, một bên xử lý tác dụng lặp |
| Saga có rollback toàn hệ thống không? | Không; mỗi bước có transaction cục bộ, thất bại xử lý bằng bù trừ |
| JWT hợp lệ có đủ cho quyền đọc tài khoản không? | Không; cần quyền trên tài nguyên cụ thể |
| TLS và chữ ký message có vai trò giống nhau không? | Bảo vệ kênh và bảo vệ thông điệp có phạm vi khác nhau |
| Vì sao không tách Book, Patron, Hold thành service chỉ theo tên? | Phải xem năng lực nghiệp vụ và ranh giới nhất quán |
| Khi nào nên giữ ESB? | Khi có giá trị tích hợp kỹ thuật/legacy rõ và ranh giới được kiểm soát |
| Bảng lab10 có chứng minh gRPC nhanh hơn qua mạng không? | Không; cần phép thử qua runtime/giao thức thực với điều kiện so sánh phù hợp |

### 15.3. Bài tự luyện nối toàn bộ kiến thức

Thiết kế luồng đặt hàng có Order, Inventory, Payment và Notification. Với mỗi bước hãy ghi:

- Context nào sở hữu dữ liệu và quyết định nghiệp vụ?
- Contract và phiên bản của command/event là gì?
- Cần đồng bộ hay bất đồng bộ, và vì sao?
- Dịch vụ được định vị và xác thực thế nào?
- Timeout hoặc nhận trùng thì xử lý ra sao?
- Nếu bước sau lỗi, trạng thái và bù trừ là gì?
- Log/trace nào giúp biết giao dịch đang ở bước nào?
- Phép đo và thí nghiệm nào chứng minh thiết kế hoạt động?

Hoàn thành được chuỗi này giúp nối các bài lab thành một cách tư duy thiết kế dịch vụ nhất quán.
