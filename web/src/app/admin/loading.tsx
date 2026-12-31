import LoadingSkeleton from "@/components/shared/LoadingSkeleton";

export default function AdminLoading() {
  return <LoadingSkeleton showHeader={false} cards={4} rows={4} />;
}
