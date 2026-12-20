import { ScreenSkeleton } from "@/components/shell/screen-skeleton";

/** Prefetched with every link, so a tap is answered before the API is. */
export default function Loading() {
  return <ScreenSkeleton />;
}
