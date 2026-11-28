# C4 Level 3 — Component View (Theo mã nguồn Clean / Hexagonal hiện hành)

Tài liệu này bổ sung **Cấp độ 3 (Component View)** của mô hình C4 cho ba service nghiệp vụ phức tạp nhất (`Booking`, `Inventory`, `Payment`), phản ánh trực tiếp cấu trúc phân lớp `Inbound Adapters → Application (Use Cases & Ports) → Domain → Outbound Adapters` trong mã nguồn và được kiểm chứng tự động bởi [clean-boundaries.test.cjs](../../tests/architecture/clean-boundaries.test.cjs).

---

## 1. Booking Service — C4 Level 3 Components

`Booking` vừa phục vụ API đặt phòng/lưu trú/thống kê, vừa là **Saga Orchestrator** điều phối quy trình đặt phòng, hủy đơn và phục hồi hoàn tiền.

```mermaid
flowchart TB
    subgraph Inbound["Adapters — Inbound (HTTP & Broker Runtime)"]
        BC["BookingsController\n/api/v1/bookings"]
        ASC["AdminStayController\n/api/v1/admin/bookings"]
        SOC["SagaOperationsController\n/api/v1/admin/sagas"]
        AGC["AccountGateController\n/internal/v1/booking/account-gates"]
        ARC["AdminRevenueController\n/api/v1/admin/statistics/revenue"]
        BR["BookingRuntime + BookingWorkflowService\nInbox Consumer & Watchdog Timer"]
    end

    subgraph App["Core — Application Layer (src/application)"]
        subgraph UseCases["Use Cases"]
            CBU["CreateBookingUseCase"]
            PBU["PayBookingUseCase"]
            XBU["CancelBookingUseCase"]
            QBU["QueryBookingsUseCase"]
            SOU["StayOperationsUseCase"]
        end
        subgraph SagaOrch["Saga & Recovery"]
            BSC["BookingSagaCoordinator"]
            BCS["BookingCompensationService"]
            BRS["BookingRecoveryService"]
        end
        subgraph Ports["Outbound Ports (Interfaces & Tokens)"]
            IP["InventoryPort"]
            BRP["BookingRepositoryPort"]
            SRP["SagaRepositoryPort"]
            CRP["CancellationRepositoryPort"]
            RRP["RecoveryRepositoryPort"]
            COP["CommandOutboxPort"]
            UOW["UnitOfWorkPort"]
        end
    end

    subgraph Dom["Core — Domain Layer (src/domain)"]
        BA["BookingAggregate\nState transitions, Quote match, Check-in/out"]
        BSA["BookingSagaAggregate\nSaga state machine & Replay rules"]
        SP["Stay & Refund Policies\nscheduledStay, customerRefundPercent"]
    end

    subgraph Outbound["Adapters — Outbound (src/adapters/outbound)"]
        IHA["InventoryHttpAdapter\n(Wraps Participants ACL + Service JWT)"]
        TBR["TypeOrmBookingRepositoryAdapter"]
        TSR["TypeOrmSagaRepositoryAdapter"]
        SCR["SqlCancellationRepositoryAdapter"]
        SRR["SqlRecoveryRepositoryAdapter"]
        OCA["OutboxCommandAdapter\n(Transactional Outbox)"]
        PGU["PgUnitOfWorkAdapter\n(PostgreSQL Transaction + HTTP Idempotency)"]
    end

    BC --> CBU & PBU & XBU & QBU & SOU
    ASC --> SOU
    AGC --> SOU
    SOC --> BRS
    BR --> BSC & BRS

    CBU & PBU & XBU & QBU & SOU --> BA & SP
    BSC & BCS & BRS --> BA & BSA
    XBU & SOU & BSC & BRS --> BCS

    CBU --> IP & BRP & SRP & COP & UOW
    PBU --> BRP & SRP & COP & UOW
    QBU --> BRP & RRP & CRP & UOW
    SOU --> BRP & SRP & CRP & UOW
    BSC --> BRP & SRP & RRP & COP & UOW
    BCS --> BRP & SRP & CRP & RRP & COP
    BRS --> BRP & SRP & IP & COP & UOW

    IHA -.->|implements| IP
    TBR -.->|implements| BRP
    TSR -.->|implements| SRP
    SCR -.->|implements| CRP
    SRR -.->|implements| RRP
    OCA -.->|implements| COP
    PGU -.->|implements| UOW
```

---

## 2. Inventory Service — C4 Level 3 Components

`Inventory` chịu trách nhiệm quản lý hồ sơ cơ sở duy nhất, danh mục phòng, bảng giá ngày, cấp báo giá (`Quote`) và bảo vệ bất biến không trùng phòng (`Reservation`) bằng khóa PostgreSQL kết hợp `daterange` exclusion constraint.

```mermaid
flowchart TB
    subgraph Inbound["Adapters — Inbound"]
        CC["CatalogController\n/api/v1/property, /rooms, /quotes"]
        CAC["CatalogAdminController\n/api/v1/admin/property, /rooms"]
        AVC["AvailabilityController\n/api/v1/availability-calendar"]
        IIC["InventoryInternalController\n/internal/v1/inventory/*"]
        IR["InventoryRuntime + ReservationsService\nInbox Consumer & Hold Expiry Timer"]
    end

    subgraph App["Core — Application Layer (src/application)"]
        CQU["CreateQuoteUseCase & GetQuoteUseCase"]
        HRC["HandleReservationCommandUseCase\n(Hold, Confirm, Release, CancelConfirmed)"]
        EHU["ExpireHoldsUseCase"]
        subgraph InvPorts["Outbound Ports"]
            QRP["QuoteRepositoryPort"]
            RVP["ReservationRepositoryPort"]
            IOP["InventoryOutboxPort"]
            IUW["InventoryUnitOfWorkPort"]
        end
    end

    subgraph Dom["Core — Domain Layer (src/domain)"]
        RA["ReservationAggregate\nHold eligibility, Confirm/Release/Cancel guards"]
        QPP["QuotePricingPolicy\nStay window, Nightly overrides, BigInt total"]
        AVP["Availability Projection\ncalendarDays, projectCalendar"]
    end

    subgraph Outbound["Adapters — Outbound (src/adapters/outbound & modules)"]
        TQR["TypeOrmQuoteRepositoryAdapter"]
        PRR["PgReservationRepositoryAdapter\n(Lock order + SAVEPOINT 23P01)"]
        OIA["OutboxInventoryAdapter"]
        PIU["PgInventoryUnitOfWorkAdapter"]
        CREP["CatalogRepository & AvailabilityRepository"]
    end

    CC --> CQU
    IIC --> CQU & HRC
    IR --> HRC & EHU

    CQU --> QPP & QRP & IUW
    HRC --> RA & RVP & IOP & IUW
    EHU --> RVP & IUW

    TQR -.->|implements| QRP
    PRR -.->|implements| RVP
    OIA -.->|implements| IOP
    PIU -.->|implements| IUW
    CAC & AVC --> CREP --> AVP
```

---

## 3. Payment Service — C4 Level 3 Components

`Payment` quản lý hướng dẫn chuyển khoản (`PaymentAttempt`), chuẩn hóa giao dịch từ webhook và đối soát API (`Receipt`), phân bổ thanh toán (`ReceiptAllocation`), và thực thi hoàn tiền an toàn qua cổng thanh toán theo mẫu Adapter/Strategy.

```mermaid
flowchart TB
    subgraph Inbound["Adapters — Inbound"]
        PAC["PaymentController\n/api/v1/payments/:id"]
        POC["PaymentOperationsController\n/api/v1/payments/:id/check"]
        PADC["PaymentAdminController\n/api/v1/admin/payments/*"]
        WHC["WebhooksController\n/webhooks/sepay"]
        PR["PaymentRuntime + Workers\nInbox Consumer, Reconciler, Refunds"]
    end

    subgraph App["Core — Application Layer (src/application)"]
        HPC["HandlePaymentCommandUseCase\n(Prepare, Close, Compensation/Cancel Refund)"]
        PWU["ProcessWebhookUseCase"]
        MPO["ManagePaymentOperationsUseCase\n(Check, Reconcile, AdminRefund, RetryRefund)"]
        subgraph PayPorts["Outbound Ports"]
            PGP["PaymentGatewayPort"]
            PAPI["PaymentProviderApiPort"]
            PCR["PaymentCommandRepositoryPort"]
            POP["PaymentOutboxPort"]
            PUW["PaymentUnitOfWorkPort"]
        end
    end

    subgraph Dom["Core — Domain Layer (src/domain)"]
        DISP["Transfer Disposition Policy\ndisposition(), PaymentAttemptPolicy"]
        RFP["RefundPolicy\nAdmin / Compensation / Cancellation refund invariants"]
    end

    subgraph Outbound["Adapters — Outbound (src/adapters/outbound & workers)"]
        GWS["Gateway Strategies\nSePaySandbox · Test · Disabled"]
        APIS["Provider API Adapters\nSePayApi · TestProvider"]
        PPCR["PgPaymentCommandRepositoryAdapter\n(Prisma + Advisory Locks)"]
        OPA["OutboxPaymentAdapter"]
        PPU["PgPaymentUnitOfWorkAdapter"]
    end

    WHC --> PWU
    POC & PADC --> MPO
    PR --> HPC

    HPC --> DISP & RFP & PCR & POP & PGP & PUW
    PWU --> PGP & PCR & PUW
    MPO --> RFP & PCR & PAPI & PUW
    PAC --> DISP & PGP

    GWS -.->|implements| PGP
    APIS -.->|implements| PAPI
    PPCR -.->|implements| PCR
    OPA -.->|implements| POP
    PPU -.->|implements| PUW
```
