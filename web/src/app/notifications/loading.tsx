import LoadingSkeleton from "@/components/shared/LoadingSkeleton";

export default function NotificationsLoading() {
  return <LoadingSkeleton width="max-w-3xl" showHeader={false} cards={0} rows={4} framed />;
}
