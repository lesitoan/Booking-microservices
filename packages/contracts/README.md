# Shared wire contracts

**Vị trí dự kiến, chưa có schemas/generated code.**

- `openapi`: OpenAPI v1 public/internal được tách rõ security và routes.
- `events`: JSON Schemas command/result envelope + payload versioned.
- `examples`: fixtures minh họa hợp đồng đã che dữ liệu, không credential.

Nguồn thiết kế: [HTTP](../../docs/contracts/HTTP_API.md), [messages](../../docs/contracts/MESSAGES.md). Không đặt domain aggregate, ORM entity, repository implementation hoặc business pricing/booking rules ở đây. Version wire contract không đồng nhất version package hay database schema.
