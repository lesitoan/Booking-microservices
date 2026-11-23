"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Pagination } from "@/components/ui/pagination";
import { money } from "@/lib/format";
import {
  useAdminRoomsQuery,
  type VersionedRoom,
} from "../api/admin-catalog-api";
import {
  AdminData,
  AdminHeading,
  AdminTable,
  Feedback,
} from "../components/admin-ui";
import { RoomEditor, ArchiveRoom } from "../components/admin-room-editor";
import { RoomPrices } from "../components/admin-room-prices";

type Selection =
  | { type: "create" }
  | { type: "edit" | "prices" | "archive"; room: VersionedRoom };

export function AdminRooms() {
  const [page, setPage] = useState(1);
  const [includeArchived, setIncludeArchived] = useState(true);
  const [selection, select] = useState<Selection | null>(null);
  const [notice, setNotice] = useState("");
  const query = useAdminRoomsQuery({ page, pageSize: 12, includeArchived });

  function done(message: string) {
    select(null);
    setNotice(message);
  }

  return (
    <>
      <AdminHeading
        title="Phòng & giá"
        description="Quản lý phòng, giá cơ sở và giá riêng từng đêm."
        action={
          <Button
            variant="primary"
            onClick={() => {
              setNotice("");
              select({ type: "create" });
            }}
          >
            <Plus aria-hidden />
            Thêm phòng
          </Button>
        }
      />
      <Card className="space-y-4 border-[#dfe7f3]">
        <label className="flex min-h-9 w-fit items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={includeArchived}
            onChange={(event) => {
              setIncludeArchived(event.target.checked);
              setPage(1);
            }}
          />
          Hiện cả phòng đã lưu trữ
        </label>
        {notice && <Feedback>{notice}</Feedback>}
        <AdminData
          data={query.currentData}
          error={query.error}
          retry={query.refetch}
        >
          {({ data, meta }) =>
            data.length ? (
              <>
                <AdminTable
                  columns={[
                    "Phòng",
                    "Sức chứa",
                    "Giá mỗi đêm",
                    "Trạng thái",
                    "Thao tác",
                  ]}
                >
                  {data.map((room) => (
                    <tr key={room.id}>
                      <td>
                        <strong>{room.code}</strong>
                        <p className="mt-0.5 line-clamp-2 max-w-56 text-xs text-muted">
                          {room.description}
                        </p>
                      </td>
                      <td className="whitespace-nowrap">
                        {room.capacity} khách
                      </td>
                      <td className="whitespace-nowrap">
                        {money(room.basePrice)}
                      </td>
                      <td>
                        <Badge
                          tone={room.active ? "success" : "neutral"}
                          className="whitespace-nowrap"
                        >
                          {room.active ? "Đang mở" : "Đã lưu trữ"}
                        </Badge>
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-1.5 whitespace-nowrap">
                          <Button
                            size="sm"
                            onClick={() => {
                              setNotice("");
                              select({ type: "edit", room });
                            }}
                          >
                            Sửa
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => {
                              setNotice("");
                              select({ type: "prices", room });
                            }}
                          >
                            Giá theo ngày
                          </Button>
                          {room.active && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setNotice("");
                                select({ type: "archive", room });
                              }}
                            >
                              Lưu trữ
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </AdminTable>
                <Pagination
                  {...meta}
                  onChange={setPage}
                  label="Phân trang phòng"
                />
              </>
            ) : (
              <div className="space-y-3 py-3 text-sm text-muted">
                Chưa có phòng trên trang này.
                {page > 1 && (
                  <Button onClick={() => setPage(page - 1)}>
                    Về trang trước
                  </Button>
                )}
              </div>
            )
          }
        </AdminData>
      </Card>
      <Dialog
        open={selection !== null}
        onOpenChange={(open) => {
          if (!open) select(null);
        }}
        title={
          selection?.type === "create"
            ? "Thêm phòng"
            : selection?.type === "edit"
              ? "Sửa phòng " + selection.room.code
              : selection?.type === "prices"
                ? "Giá theo ngày · " + selection.room.code
                : selection
                  ? "Lưu trữ phòng " + selection.room.code
                  : "Phòng"
        }
        description={
          selection?.type === "archive"
            ? "Phòng đã lưu trữ sẽ ngừng nhận đặt mới. Hệ thống sẽ kiểm tra các lượt giữ và đặt còn hiệu lực."
            : selection?.type === "prices"
              ? "Giá riêng được áp dụng cho từng đêm trong khoảng đã chọn."
              : "Thông tin này được dùng trên trang chi tiết phòng."
        }
      >
        {selection?.type === "create" && (
          <RoomEditor key="create" onDone={done} />
        )}
        {selection?.type === "edit" && (
          <RoomEditor
            key={selection.room.id}
            room={selection.room}
            onDone={done}
          />
        )}
        {selection?.type === "archive" && (
          <ArchiveRoom
            key={selection.room.id}
            room={selection.room}
            onDone={done}
          />
        )}
        {selection?.type === "prices" && (
          <RoomPrices key={selection.room.id} room={selection.room} />
        )}
      </Dialog>
    </>
  );
}
