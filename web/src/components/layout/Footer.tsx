import Link from "next/link";
import UfuqLogo from "@/components/layout/UfuqLogo";
import { SUPPORT_EMAIL } from "@/lib/utils/site-url";

const FOOTER_LINKS = [
  { href: "/subjects", label: "المواد الدراسية" },
  { href: "/courses", label: "كل الكورسات" },
  { href: "/teachers", label: "المدرسون" },
  { href: "/register?role=teacher", label: "سجّل كمدرس" },
  { href: "/register?role=student", label: "سجّل كطالب" },
  { href: "/terms", label: "الشروط والأحكام" },
  { href: "/privacy", label: "سياسة الخصوصية" },
  { href: "/refund-policy", label: "سياسة الاسترجاع" },
];

export default function Footer() {
  return (
    <footer className="mt-20 bg-uf-navy-950 text-uf-inverse">
      <div className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_90%_at_88%_0%,rgba(36,107,253,.22),transparent_62%),radial-gradient(45%_80%_at_4%_100%,rgba(23,169,154,.16),transparent_62%)]"
        />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr] md:gap-12 md:py-14">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8ab4ff]"
            >
              <UfuqLogo size="sm" />
              <span className="flex flex-col leading-none">
                <span className="text-xl font-extrabold text-white">أُفُق</span>
                <span className="mt-1 text-[10.5px] font-semibold text-uf-inverse-2">
                  منصة تعليمية
                </span>
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-sm font-medium leading-[1.9] text-uf-inverse-2">
              منصة تعليمية بتربط الطلبة بأفضل المدرسين. المدرس يرفع كورسه، الطالب يتعلم في أي وقت،
              وأُفُق تدير كل حاجة.
            </p>
            <span className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11.5px] font-semibold text-uf-inverse-2">
              <span aria-hidden="true" className="h-1.5 w-6 rounded-full bg-uf-teal" />
              تعلّم في أي وقت ومن أي مكان
            </span>
          </div>

          <div>
            <h2 className="mb-4 text-sm font-extrabold text-white">روابط سريعة</h2>
            <ul className="space-y-2.5 text-[13px] font-medium text-uf-inverse-2">
              {FOOTER_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="group inline-flex items-center gap-2 transition-[color,transform] duration-200 hover:translate-x-[-2px] hover:text-white"
                  >
                    <span
                      aria-hidden="true"
                      className="h-1 w-1 rounded-full bg-white/30 transition-colors group-hover:bg-[#5eddd2]"
                    />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="mb-4 text-sm font-extrabold text-white">تواصل معنا</h2>
            <ul className="space-y-3 text-[13px] font-medium text-uf-inverse-2">
              <li>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  dir="ltr"
                  className="inline-block rounded-md text-start transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8ab4ff]"
                >
                  {SUPPORT_EMAIL}
                </a>
              </li>
              <li>القاهرة، مصر</li>
              <li className="pt-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11.5px] font-semibold">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-uf-teal" />
                  عادة بنرد خلال يوم عمل
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="relative border-t border-white/10">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-center text-xs font-medium text-uf-inverse-2 sm:flex-row sm:px-6 sm:text-start">
            <p>© 2026 أُفُق — كل الحقوق محفوظة</p>
            <p className="text-[11.5px] text-uf-inverse-2/80">صُنع بشغف للتعليم العربي</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
