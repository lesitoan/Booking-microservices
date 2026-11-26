"use client";

import Link from "next/link";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { instantLabel } from "@/lib/format";
import { useAdminStaysQuery, type StayView } from "../api/admin-stays-api";
import { AdminData, AdminTable, shortId } from "./admin-ui";

export function AdminStayList({ view }: { view: StayView }) {
  const [page, setPage] = useState(1);
  const query = useAdminStaysQuery(
    { view, page, pageSize: 12 },
    {
      pollingInterval: 10000,
      skipPollingIfUnfocused: true,
    },
  );
  return (
    <Card className="space-y-4">
      <div className="flex justify-end">
        <Button loading={query.isFetching} onClick={() => void query.refetch()}>
          <RefreshCw aria-hidden /> Tải lại
        </Button>
      </div>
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
                  "Đơn",
                  "Nhận phòng dự kiến",
                  "Trả phòng dự kiến",
                  "Số khách",
                ]}
              >
                {data.map((booking) => (
                  <tr key={booking.bookingId}>
                    <td>
                      <Link
                        href={"/admin/bookings/by-booking/" + booking.bookingId}
                        className="font-semibold text-primary hover:underline"
                      >
                        {shortId(booking.bookingId)}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap">
                      {instantLabel(booking.scheduledCheckInAt)}
                    </td>
                    <td className="whitespace-nowrap">
                      {instantLabel(booking.scheduledCheckOutAt)}
                    </td>
                    <td>{booking.snapshot.guestCount}</td>
                  </tr>
                ))}
              </AdminTable>
              <Pagination
                {...meta}
                onChange={setPage}
                label="Phân trang lưu trú"
              />
            </>
          ) : (
            <p className="py-4 text-sm text-muted">Chưa có đơn phù hợp.</p>
          )
        }
      </AdminData>
    </Card>
  );
}
