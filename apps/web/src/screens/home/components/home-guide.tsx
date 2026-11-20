import {
  CalendarDays,
  DoorOpen,
  BadgeCheck,
  Wifi,
  Users,
  MapPinned,
  CreditCard,
} from "lucide-react";
import { SectionHeading } from "./section-heading";
const steps = [
  {
    icon: CalendarDays,
    title: "Chọn ngày lưu trú",
    description:
      "Xem lịch phòng theo tuần hoặc tháng, chọn ngày nhận và trả phòng phù hợp với chuyến đi.",
  },
  {
    icon: DoorOpen,
    title: "Chọn căn phòng của bạn",
    description:
      "Xem hình ảnh, sức chứa và báo giá chi tiết từng đêm trước khi yêu cầu giữ phòng.",
  },
  {
    icon: BadgeCheck,
    title: "Thanh toán và xác nhận",
    description:
      "Thực hiện theo hướng dẫn chuyển khoản trong đặt phòng, sau đó theo dõi kết quả xác nhận.",
  },
];
export function HomeComforts() {
  return (
    <section
      aria-label="Trải nghiệm lưu trú"
      className="grid items-center gap-6 border-y border-border-strong py-8 lg:grid-cols-[1fr_2fr]"
    >
      <div className="space-y-2">
        <p className="text-sm font-medium text-primary">
          Đi để khám phá, ở để nghỉ ngơi
        </p>
        <h2 className="text-2xl font-semibold">Ở lại và tận hưởng</h2>
      </div>
      <div className="grid grid-cols-2 gap-x-5 gap-y-5 text-sm">
        {[
          { icon: Wifi, label: "Kết nối Wi-Fi" },
          { icon: Users, label: "Cùng gia đình và bạn bè" },
          { icon: MapPinned, label: "Điểm dừng cho hành trình" },
          { icon: CreditCard, label: "Thanh toán chuyển khoản" },
        ].map(({ icon: Icon, label }) => (
          <span key={label} className="flex items-start gap-3">
            <Icon size={19} className="shrink-0 text-primary" aria-hidden />
            {label}
          </span>
        ))}
      </div>
    </section>
  );
}
export function HomeGuide() {
  return (
    <section
      id="huong-dan"
      className="space-y-8 border-t border-border-strong py-12 sm:py-16"
    >
      <SectionHeading
        eyebrow="Chuẩn bị cho chuyến đi"
        title="Đặt phòng thật dễ dàng"
        description="Chọn kỳ lưu trú, xem báo giá và theo dõi đặt phòng ngay trên website."
      />
      <div className="grid gap-6 md:grid-cols-3">
        {steps.map(({ icon: Icon, title, description }, index) => (
          <article
            key={title}
            className="space-y-3 rounded-2xl bg-background p-6"
          >
            <div className="flex items-center justify-between">
              <Icon size={25} className="text-primary" aria-hidden />
              <span className="text-sm font-medium text-muted">
                0{index + 1}
              </span>
            </div>
            <h3 className="text-lg font-semibold">{title}</h3>
            <p className="text-sm leading-7 text-muted">{description}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
