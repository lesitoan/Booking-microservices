"use client";
import { useReducer } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import {
  DateRangePicker,
  type StayRange,
} from "@/components/ui/date-range-picker";
import { Dialog } from "@/components/ui/dialog";
import { usePropertyQuery } from "@/features/catalog/api/catalog-api";
import { ApiError } from "@/components/feedback/api-error";
type PreviewState = { guests: string; range: StayRange; dialog: boolean };
const initialState: PreviewState = {
  guests: "2",
  range: { checkIn: "", checkOut: "" },
  dialog: false,
};
type Action =
  | { type: "guests"; value: string }
  | { type: "range"; value: StayRange }
  | { type: "dialog"; value: boolean };
function reducer(state: PreviewState, action: Action): PreviewState {
  switch (action.type) {
    case "guests":
      return { ...state, guests: action.value };
    case "range":
      return { ...state, range: action.value };
    case "dialog":
      return { ...state, dialog: action.value };
  }
}
export function SharedUiPreview() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const property = usePropertyQuery();
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-2 text-sm text-muted"
      >
        <ArrowLeft size={16} /> Về trang nền tảng
      </Link>
      <header className="grid items-start gap-4 sm:flex sm:justify-between">
        <div>
          <p className="mb-2 text-sm text-primary">
            Làng Lá HomeStay · Design system
          </p>
          <h1 className="text-xl font-semibold">
            Một bộ UI cho toàn bộ ứng dụng
          </h1>
          <p className="mt-2 text-sm text-muted">
            Xanh dương · Inter · Customer & Admin · Chỉ là nội dung minh họa
          </p>
        </div>
        <Badge tone={property.data ? "success" : "warning"}>
          {property.data ? "Đã nối Gateway" : "Đang kết nối"}
        </Badge>
      </header>
      <ApiError error={property.error} />
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-4 font-semibold">Nút và hành động</h2>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="primary">
              <Plus />
              Đặt phòng
            </Button>
            <Button>Xem chi tiết</Button>
            <Button variant="secondary">Chọn ngày</Button>
            <Button variant="ghost">Bỏ qua</Button>
            <Button variant="danger">Hủy yêu cầu</Button>
            <Button loading>Đang lưu</Button>
            <Button disabled>Chưa khả dụng</Button>
          </div>
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">Nhãn trạng thái</h2>
          <div className="grid grid-cols-2 gap-2">
            <Badge>Chờ thanh toán</Badge>
            <Badge tone="success">Đã xác nhận</Badge>
            <Badge tone="warning">Cần hỗ trợ</Badge>
            <Badge tone="danger">Không thành công</Badge>
            <Badge tone="info">Đang xử lý</Badge>
          </div>
          <p className="mt-4 text-sm text-muted">
            Trạng thái luôn có nhãn chữ; không chỉ phân biệt bằng màu.
          </p>
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">Ô nhập và biểu mẫu</h2>
          <div className="space-y-4">
            <div>
              <label
                htmlFor="preview-name"
                className="mb-2 block w-fit text-sm font-medium"
              >
                Tên người đặt
              </label>
              <Input id="preview-name" placeholder="Nguyễn Thị Phương Thảo" />
            </div>
            <div>
              <label
                htmlFor="preview-email"
                className="mb-2 block w-fit text-sm font-medium"
              >
                Email
              </label>
              <Input
                id="preview-email"
                type="email"
                aria-invalid
                placeholder="email@example.com"
              />
              <p className="mt-2 text-xs text-red-600">
                Ví dụ trạng thái lỗi: vui lòng nhập email hợp lệ.
              </p>
            </div>
            <div>
              <label
                htmlFor="preview-notes"
                className="mb-2 block w-fit text-sm font-medium"
              >
                Ghi chú
              </label>
              <Textarea
                id="preview-notes"
                placeholder="Nội dung minh họa cho ô nhập nhiều dòng"
              />
            </div>
          </div>
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">Lịch và lựa chọn</h2>
          <div className="space-y-4">
            <div>
              <label
                htmlFor="preview-dates"
                className="mb-2 block w-fit text-sm font-medium"
              >
                Khoảng ngày lưu trú
              </label>
              <DateRangePicker
                id="preview-dates"
                value={state.range}
                onChange={(value) => dispatch({ type: "range", value })}
              />
            </div>
            <div>
              <label
                htmlFor="preview-guests"
                className="mb-2 block w-fit text-sm font-medium"
              >
                Số khách
              </label>
              <Select
                id="preview-guests"
                label="Số khách"
                value={state.guests}
                onValueChange={(value) => dispatch({ type: "guests", value })}
                options={["1", "2", "3", "4"].map((value) => ({
                  value,
                  label: value + " khách",
                }))}
              />
            </div>
            <Button onClick={() => dispatch({ type: "dialog", value: true })}>
              <CalendarDays />
              Xem hộp thoại
            </Button>
            <p className="text-xs text-muted">
              Control thống nhất kích thước và trạng thái focus.
            </p>
          </div>
        </Card>
      </div>
      <Card>
        <div className="flex items-center gap-2 font-medium">
          <Check size={18} className="text-success" />
          Dữ liệu thật qua API
        </div>
        <p className="mt-3 text-sm text-muted">
          {property.data
            ? `${property.data.name} · ${property.data.city}`
            : "Đang đọc hồ sơ cơ sở từ Gateway..."}
        </p>
      </Card>
      <Dialog
        open={state.dialog}
        onOpenChange={(value) => dispatch({ type: "dialog", value })}
        title="Hộp thoại dùng chung"
        description="Đây là bản xem component. Thao tác này không tạo đặt phòng hoặc giao dịch."
      >
        <div className="flex justify-end">
          <Button
            variant="primary"
            onClick={() => dispatch({ type: "dialog", value: false })}
          >
            Đã hiểu
          </Button>
        </div>
      </Dialog>
    </main>
  );
}
