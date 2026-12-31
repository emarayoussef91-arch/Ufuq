import LoadingSkeleton from "@/components/shared/LoadingSkeleton";

export default function TeacherLoading() {
  return <LoadingSkeleton showHeader={false} cards={3} rows={4} />;
}
