# Ufuq Design System — Phase 1 (Hybrid Premium)

> Scope: visual foundations only. No dashboard/page redesign, no backend, auth, database, or dependency changes.
> Tokens live in `web/src/app/globals.css`; shared primitives live in `web/src/components/ui/`.

## 1. Visual direction

- **Hybrid Premium**: refined light surfaces for everyday learning, with deliberate deep navy/charcoal bands for hero, stats and call-to-action sections.
- Restraint over decoration: hairline borders, soft elevation, one confident brand blue, teal for lift, warm gold only for highlights.
- Arabic-first (Cairo), balanced Latin/numerals, full RTL/LTR support through logical CSS properties.
- Existing variables (`--background`, `--foreground`, `--surface`, `--navy`, `--brand`, `--brand-dark`, `--accent`, `--accent-dark`) and legacy utilities (`.btn-primary`, `.btn-accent`, `.hero-glow`, `.card-hover`) are **preserved** so current pages are unaffected. New work should use the `uf-*` tokens below.

## 2. Color tokens

Raw variables use the `--uf-*` prefix; Tailwind utilities are generated from the existing `@theme inline` block
(`bg-uf-surface`, `text-uf-ink`, `border-uf-border`, `bg-uf-brand-soft`, ...).

### Brand & accents (light / dark)

| Token | Light | Dark | Utility |
|---|---|---|---|
| `--uf-brand` | `#246BFD` | `#246BFD` | `bg-uf-brand` (solid actions, white text AA) |
| `--uf-brand-hover` | `#1D56DB` | `#1D56DB` | `hover:bg-uf-brand-hover` |
| `--uf-brand-ink` | `#1D56DB` | `#8AB4FF` | `text-uf-brand-ink` |
| `--uf-brand-soft` | `#EAF1FF` | `rgba(36,107,253,.18)` | `bg-uf-brand-soft` |
| `--uf-teal` | `#17A99A` | `#3DD5C3` | `bg-uf-teal` (dark text `#04211E`) |
| `--uf-teal-ink` | `#0C7166` | `#5BE0CF` | `text-uf-teal-ink` |
| `--uf-teal-soft` | `#E6F7F5` | `rgba(23,169,154,.16)` | `bg-uf-teal-soft` |
| `--uf-gold` | `#F2B84B` | `#F2B84B` | `bg-uf-gold` |
| `--uf-gold-ink` | `#8A5A05` | `#F6C667` | `text-uf-gold-ink` |
| `--uf-gold-soft` | `#FDF4E3` | `rgba(242,184,75,.14)` | `bg-uf-gold-soft` |

### Surfaces, text & borders

| Token | Light | Dark | Utility |
|---|---|---|---|
| `--uf-canvas` | `#F5F7FC` | `#07101F` | `bg-uf-canvas` |
| `--uf-surface` | `#FFFFFF` | `#0E1A30` | `bg-uf-surface` |
| `--uf-surface-muted` | `#EEF2F8` | `#13223E` | `bg-uf-surface-muted` |
| `--uf-border` | `#E3E8F0` | `#223657` | `border-uf-border` |
| `--uf-border-strong` | `#D4DCE8` | `#2E456B` | `border-uf-border-strong` |
| `--uf-ink` | `#0F1B31` | `#F3F6FC` | `text-uf-ink` |
| `--uf-ink-2` | `#4B5A73` | `#B9C5D9` | `text-uf-ink-2` |
| `--uf-ink-3` | `#647089` | `#8E9DB6` | `text-uf-ink-3` |

`--uf-ink-3` is intentionally darker than the initial `#7C889E` proposal so small helper text passes WCAG AA on the light canvas.

### Navy / charcoal sections (fixed in both themes)

`--uf-navy-950 #081224` · `--uf-navy-900 #0B172C` · `--uf-navy-800 #101F3A` · `--uf-charcoal #1A2030` · `--uf-dark-border #223657` · `--uf-inverse #F3F6FC` · `--uf-inverse-2 #A9B8D0`

Hero/CTA gradient:
`radial-gradient(58% 88% at 86% 0%, rgba(36,107,253,.34), transparent 62%), radial-gradient(46% 72% at 6% 100%, rgba(23,169,154,.26), transparent 62%), linear-gradient(155deg, #081224 0%, #0B172C 46%, #12284D 100%)`

### Semantic (light / dark)

| Token | Light | Dark | Soft utility |
|---|---|---|---|
| Success | `#128C6E` | `#4ED3AE` | `bg-uf-success-soft` |
| Warning | `#C8790A` | `#F1B45A` | `bg-uf-warning-soft` |
| Danger | `#D53F52` | `#FF8A99` | `bg-uf-danger-soft` |
| Info | `#246BFD` | `#8AB4FF` | `bg-uf-info-soft` |

`--uf-danger-solid #D53F52` stays fixed for solid danger buttons (white text AA).

## 3. Typography

- Family: **Cairo** (already loaded in `web/src/app/layout.tsx`); fallback `Tajawal, Segoe UI, Tahoma, Arial, sans-serif`. No new font/dependency.
- Theme text sizes: `text-uf-display` (clamp 2.5rem→3.5rem / 1.2 / 800), `text-uf-h1` (2.25rem / 1.3 / 800), `text-uf-h2` (2rem / 1.4 / 700), `text-uf-h3` (1.5rem / 1.5 / 700), `text-uf-body-lg` (1.125rem / 1.85 / 500), `text-uf-caption` (0.75rem / 1.7 / 600).
- Guidance: headings 700–800, body 500, labels/buttons 600–700, captions 600; Arabic line-height 1.6–1.9 depending on size.

## 4. Spacing, radii, shadows, motion, breakpoints

- **Spacing**: Tailwind 4px base scale (`1=4px, 2=8px, 3=12px, 4=16px, 6=24px, 8=32px, 12=48px, 16=64px`). Page gutters: 16–24px; section rhythm: 48–64px.
- **Radii**: `rounded-uf-xs` .375rem · `sm` .625rem · `md` .875rem · `lg` 1.125rem · `xl` 1.5rem · `2xl` 2rem · `rounded-full` for badges/pills.
- **Shadows**: `shadow-uf-xs`, `shadow-uf-sm` (cards), `shadow-uf-md` (hover/float), `shadow-uf-lg` (modals/hero cards). Dark theme deepens them automatically.
- **Motion**: `--uf-duration-fast 150ms`, `--uf-duration 220ms`, `--uf-duration-slow 320ms`, `--uf-ease cubic-bezier(.2,.8,.2,1)` → `ease-uf`. The global `prefers-reduced-motion` rule neutralises animations.
- **Breakpoints**: Tailwind defaults — `sm 640`, `md 768`, `lg 1024`, `xl 1280`, `2xl 1536`.
- **Focus**: global `:focus-visible` outline uses the brand color; inputs use `focus:ring-4 focus:ring-uf-brand/15` and `--uf-ring`.

## 5. RTL / LTR rules

- Use logical utilities only in new UI: `ps-*` / `pe-*`, `ms-*` / `me-*`, `start-*` / `end-*`, `text-start` / `text-end`, `border-s` / `border-e`. Avoid physical `left/right`, `pl/pr`, `ml/mr`.
- Direction-aware icons (arrows/chevrons): mirror with `rtl:-scale-x-100` (or place icon per design) — never rely on fixed coordinates.
- For emails, URLs, codes, phone numbers and mixed LTR tokens add `dir="ltr"` and `text-start` / `inline-block`.
- Centered overlays (tooltip bubbles, modal dialog) are direction-agnostic; modal panels inherit `dir` from `<html>`.

## 6. Shared UI foundations (`web/src/components/ui/`)

Import from `@/components/ui` (barrel) or the individual file. No new dependencies; existing components are untouched apart from visual token polish on `LoadingSkeleton`, `ThemeToggle`, `UfuqLogo`.

| Component | File | Key props |
|---|---|---|
| `Button` (+ `buttonClasses`) | `Button.tsx` | `variant`: primary / secondary / ghost / dark / teal / danger / light / outlineLight · `size`: sm / md / lg · `loading` · `iconOnly` · `fullWidth` |
| `Field` | `Field.tsx` | `id`, `label`, `hint`, `error`, `required` + exports `controlBase`, `invalidControl` |
| `Input` | `Input.tsx` | native input props + `invalid` (sets `aria-invalid`) |
| `Textarea` | `Textarea.tsx` | native textarea props + `invalid` |
| `Select` | `Select.tsx` | native select props + `invalid`, `wrapperClassName` (custom chevron, logical padding) |
| `Card` | `Card.tsx` | `tone`: surface / dark · `interactive` · `padding`: none / sm / md / lg |
| `Badge` | `Badge.tsx` | `variant`: neutral / brand / teal / gold / success / warning / danger / outline · `dot` · `size` |
| `Modal` | `Modal.tsx` (client) | `open`, `onClose`, `title`, `description?`, `footer?`, `size`: sm / md / lg; portal, Esc, overlay click, focus trap + restore, scroll lock |
| `Tooltip` | `Tooltip.tsx` | `content`, `children`, `side`: top / bottom; CSS-only, shows on hover/focus-within |
| `Dropdown` | `Dropdown.tsx` (client) | `trigger`, `items` (`label`, `onSelect?`, `href?`, `icon?`, `danger?`, `disabled?`, `separatorBefore?`), `align`: start / end; Esc, outside click, arrow/Home/End navigation |

### Examples

```tsx
import { Badge, Button, Card, Dropdown, Field, Input, Modal, Select, Textarea, Tooltip } from "@/components/ui";

<Button variant="primary" size="md">ابدأ التعلم</Button>
<Button variant="secondary" loading>جاري الحفظ...</Button>
<Button variant="teal">استكشف المسارات</Button>

<Field id="name" label="الاسم الكامل" required hint="كما يظهر في الشهادة">
  <Input id="name" placeholder="اكتب اسمك" aria-describedby="name-hint" />
</Field>
<Field id="email" label="البريد الإلكتروني" error="أدخل بريدًا صحيحًا">
  <Input id="email" type="email" dir="ltr" invalid aria-describedby="email-error" />
</Field>
<Field id="track" label="المسار">
  <Select id="track" defaultValue="design">
    <option value="design">التصميم</option>
    <option value="code">البرمجة</option>
  </Select>
</Field>
<Field id="msg" label="رسالتك">
  <Textarea id="msg" placeholder="اكتب رسالتك..." />
</Field>

<Card interactive padding="md">
  <Badge variant="gold" dot>الأكثر رواجًا</Badge>
  <h3 className="mt-3 text-uf-h3">أساسيات تجربة المستخدم</h3>
</Card>
<Card tone="dark" padding="lg">...</Card>

<Modal open={open} onClose={() => setOpen(false)} title="تأكيد الاشتراك" description="..."
  footer={<><Button variant="ghost" onClick={() => setOpen(false)}>إلغاء</Button><Button>تأكيد</Button></>}>
  ...
</Modal>

<Tooltip content="تُحتسب النتيجة بعد التسليم"><button type="button">معلومات</button></Tooltip>

<Dropdown ariaLabel="خيارات الدورة" trigger="خيارات الدورة" items={[
  { label: "تعديل", href: "/teacher/courses/1/edit" },
  { label: "حذف", danger: true, separatorBefore: true, onSelect: handleDelete },
]} />
```

## 7. Accessibility checklist

- Contrast: body/helper text uses `uf-ink-2`/`uf-ink-3`; solid brand button is `#246BFD` with white text; never place `ink-3` on colored surfaces.
- Interactive targets: ≥ 40–44px (Button md/lg, inputs h-11, icon buttons w-11).
- Focus is always visible via `:focus-visible`; overlays manage focus (Modal trap + restore; Dropdown arrow navigation).
- Inputs expose `aria-invalid`; connect `Field` error/hint via `aria-describedby={`${id}-error`}` / `-hint`.
- Tooltip content is supplementary; never put essential-only instructions inside it.
- `prefers-reduced-motion` is respected globally.
- Dark mode: tokens switch under `.dark`; the fixed navy bands are identical in both themes.

## 8. Not in this phase

Dashboard/page redesign, migrating existing forms/tables to the new components, theme persistence changes, new routes, new dependencies. Those belong to later phases after approval.
