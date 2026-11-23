"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { ChangeRoomStatus, RoomEditor } from "../components/admin-room-editor";
import { RoomPrices } from "../components/admin-room-prices";

type Selection =
  | { type: "create" }
  | { type: "edit" | "prices" | "status"; room: VersionedRoom };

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
        <Checkbox
          checked={includeArchived}
          onChange={(event) => {
            setIncludeArchived(event.target.checked);
            setPage(1);
          }}
        >
          Hiện cả phòng đã tắt
        </Checkbox>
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
                          {room.active ? "Đang bật" : "Đã tắt"}
                        </Badge>
                      </td>
                      <td>
                        <div className="flex flex-wrap justify-end gap-1.5 whitespace-nowrap">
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
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={
                              (room.active ? "Tắt" : "Bật") +
                              " phòng " +
                              room.code
                            }
                            onClick={() => {
                              setNotice("");
                              select({ type: "status", room });
                            }}
                          >
                            {room.active ? "Tắt" : "Bật"}
                          </Button>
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
                  <div className="flex justify-end">
                    <Button onClick={() => setPage(page - 1)}>
                      Về trang trước
                    </Button>
                  </div>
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
                  ? (selection.room.active ? "Tắt phòng " : "Bật phòng ") +
                    selection.room.code
                  : "Phòng"
        }
        description={
          selection?.type === "status"
            ? selection.room.active
              ? "Phòng sẽ ngừng nhận đặt mới. Bạn chỉ có thể tắt phòng khi không còn lượt giữ hoặc đặt còn hiệu lực."
              : "Phòng sẽ xuất hiện lại trong danh sách phòng. Khách có thể đặt nếu cơ sở đang nhận đặt mới."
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
        {selection?.type === "status" && (
          <ChangeRoomStatus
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
