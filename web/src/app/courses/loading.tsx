import LoadingSkeleton from "@/components/shared/LoadingSkeleton";

export default function CoursesLoading() {
  return <LoadingSkeleton showHeader={false} cards={0} rows={4} framed />;
}
