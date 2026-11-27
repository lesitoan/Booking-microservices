"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Plus, Search } from "lucide-react";
import { ApiError } from "@/components/feedback/api-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, inputClass } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { bookingLabels } from "@/features/bookings/lib/status";
import { cn } from "@/lib/cn";
import { instantLabel } from "@/lib/format";
import {
  type AccountState,
  type AdminUser,
  useAdminUsersQuery,
  useManageCustomerMutation,
} from "../api/admin-users-api";
import {
  AdminData,
  AdminHeading,
  AdminTable,
  Feedback,
  Field,
  shortId,
} from "../components/admin-ui";

const pageSize = 20;
const states = {
  ACTIVE: { label: "Đang hoạt động", tone: "success" },
  LOCKING: { label: "Đang khóa", tone: "warning" },
  LOCKED: { label: "Đã khóa", tone: "neutral" },
  UNLOCKING: { label: "Đang mở khóa", tone: "warning" },
} as const satisfies Record<AccountState, { label: string; tone: string }>;
const filters = [
  { value: "all", label: "Tất cả trạng thái" },
  ...Object.entries(states).map(([value, { label }]) => ({ value, label })),
];
type Editor =
  { kind: "create" } | { kind: "edit" | "lock" | "unlock"; user: AdminUser };
const titles = {
  create: "Thêm khách hàng",
  edit: "Sửa thông tin khách hàng",
  lock: "Khóa tài khoản",
  unlock: "Mở khóa tài khoản",
};
const blockedBooking = z.object({
  bookingId: z.uuid(),
  state: z.string().nullable(),
});
const blockingError = z.object({
  data: z.object({
    error: z.object({
      code: z.literal("ACTIVE_BOOKING_EXISTS"),
      details: z.array(blockedBooking),
    }),
  }),
});

export function AdminUsers() {
  const [search, setSearch] = useState("");
  const [state, setState] = useState<AccountState | "all">("all");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [notice, setNotice] = useState("");
  const users = useAdminUsersQuery({
    page,
    pageSize,
    q: search || undefined,
    state: state === "all" ? undefined : state,
  });

  function searchUsers(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(String(new FormData(event.currentTarget).get("q")).trim());
  }

  return (
    <>
      <AdminHeading
        title="Khách hàng"
        action={
          <Button
            variant="primary"
            onClick={() => setEditor({ kind: "create" })}
          >
            <Plus aria-hidden size={18} /> Thêm khách hàng
          </Button>
        }
      />
      <Card className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <form
            onSubmit={searchUsers}
            className="flex min-w-0 flex-wrap items-end gap-2"
          >
            <Field label="Tìm khách hàng">
              <Input
                name="q"
                type="search"
                placeholder="Tên hoặc email"
                maxLength={120}
              />
            </Field>
            <Button type="submit">
              <Search aria-hidden size={16} /> Tìm
            </Button>
          </form>
          <div className="min-w-44">
            <Select
              label="Trạng thái tài khoản"
              options={filters}
              value={state}
              onValueChange={(value) => {
                setState(value as typeof state);
                setPage(1);
              }}
            />
          </div>
        </div>
        {notice && <Feedback>{notice}</Feedback>}
        <AdminData
          data={users.currentData}
          error={users.error}
          retry={users.refetch}
        >
          {({ data, meta }) =>
            data.length === 0 ? (
              <p className="py-5 text-sm text-muted">
                Không tìm thấy khách hàng.
              </p>
            ) : (
              <>
                <AdminTable
                  columns={["Khách hàng", "Trạng thái", "Ngày tạo", "Thao tác"]}
                >
                  {data.map((user) => {
                    const account = states[user.accountState];
                    const locking =
                      user.accountState === "ACTIVE" ||
                      user.accountState === "LOCKING";
                    const retrying =
                      user.accountState === "LOCKING" ||
                      user.accountState === "UNLOCKING";
                    return (
                      <tr key={user.id}>
                        <td>
                          <p className="font-semibold">{user.displayName}</p>
                          <p className="break-all text-muted">{user.email}</p>
                        </td>
                        <td>
                          <Badge tone={account.tone}>{account.label}</Badge>
                        </td>
                        <td className="whitespace-nowrap">
                          {instantLabel(user.createdAt)}
                        </td>
                        <td>
                          <div className="flex flex-wrap justify-end gap-2 whitespace-nowrap">
                            <Button
                              size="sm"
                              onClick={() => setEditor({ kind: "edit", user })}
                            >
                              Sửa
                            </Button>
                            <Button
                              size="sm"
                              onClick={() =>
                                setEditor({
                                  kind: locking ? "lock" : "unlock",
                                  user,
                                })
                              }
                            >
                              {retrying
                                ? "Tiếp tục xử lý"
                                : locking
                                  ? "Khóa"
                                  : "Mở khóa"}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </AdminTable>
                <Pagination
                  page={page}
                  pageSize={pageSize}
                  total={meta.total}
                  onChange={setPage}
                />
              </>
            )
          }
        </AdminData>
      </Card>
      {editor && (
        <CustomerEditor
          editor={editor}
          close={() => setEditor(null)}
          onSuccess={(message) => {
            setEditor(null);
            setPage(1);
            setNotice(message);
          }}
        />
      )}
    </>
  );
}

function CustomerEditor({
  editor,
  close,
  onSuccess,
}: {
  editor: Editor;
  close: () => void;
  onSuccess: (message: string) => void;
}) {
  const [manage, mutation] = useManageCustomerMutation();
  const { kind } = editor;
  const user = "user" in editor ? editor.user : undefined;
  const editing = kind === "create" || kind === "edit";
  const blockers = blockingError.safeParse(mutation.error).data?.data.error
    .details;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      if (kind === "lock" || kind === "unlock") {
        await manage({
          kind,
          id: editor.user.id,
          reason: String(form.get("reason")).trim(),
        }).unwrap();
      } else {
        const fields = {
          displayName: String(form.get("displayName")).trim(),
          email: String(form.get("email")).trim(),
        };
        if (kind === "create") {
          await manage({
            kind,
            fields: { ...fields, password: String(form.get("password")) },
          }).unwrap();
        } else {
          await manage({ kind, id: editor.user.id, fields }).unwrap();
        }
      }
      onSuccess(
        {
          create: "Đã thêm khách hàng.",
          edit: "Đã cập nhật thông tin khách hàng.",
          lock: "Đã khóa tài khoản.",
          unlock: "Đã mở khóa tài khoản.",
        }[kind],
      );
    } catch {
      // Mutation state provides recovery feedback without discarding the form.
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isLoading) close();
      }}
      title={titles[kind]}
      description={
        kind === "create"
          ? "Tài khoản mới dùng để đặt phòng."
          : user?.displayName + " · " + user?.email
      }
    >
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        {editing ? (
          <>
            <Field label="Tên hiển thị">
              <Input
                name="displayName"
                defaultValue={user?.displayName}
                required
                maxLength={120}
              />
            </Field>
            <Field label="Email">
              <Input
                name="email"
                type="email"
                defaultValue={user?.email}
                required
                maxLength={254}
              />
            </Field>
            {kind === "create" && (
              <Field label="Mật khẩu (ít nhất 10 ký tự)">
                <Input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  maxLength={128}
                />
              </Field>
            )}
          </>
        ) : (
          <Field label={kind === "lock" ? "Lý do khóa" : "Lý do mở khóa"}>
            <textarea
              name="reason"
              rows={3}
              required
              maxLength={255}
              className={cn(inputClass, "h-auto min-h-20 py-2")}
            />
          </Field>
        )}
        <ApiError error={mutation.error} />
        {blockers?.length ? (
          <ul className="space-y-2 text-sm">
            {blockers.map(({ bookingId, state }) => (
              <li key={bookingId}>
                <Link
                  className="font-semibold text-primary underline"
                  href={"/admin/bookings/by-booking/" + bookingId}
                >
                  Đơn {shortId(bookingId)}
                </Link>
                {state && bookingLabels[state]
                  ? " · " + bookingLabels[state]
                  : ""}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button disabled={mutation.isLoading} onClick={close}>
            Đóng
          </Button>
          <Button type="submit" variant="primary" loading={mutation.isLoading}>
            {editing ? "Lưu" : titles[kind]}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
