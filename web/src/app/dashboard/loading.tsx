import LoadingSkeleton from "@/components/shared/LoadingSkeleton";

export default function DashboardLoading() {
  return <LoadingSkeleton showHeader cards={4} rows={3} framed />;
}
