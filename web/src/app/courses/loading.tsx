import LoadingSkeleton from "@/components/LoadingSkeleton";

export default function CoursesLoading() {
  return <LoadingSkeleton showHeader={false} cards={0} rows={4} framed />;
}
