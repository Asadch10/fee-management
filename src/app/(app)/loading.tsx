import { Skeleton } from "@/components/ui/skeleton";
export default function Loading() { return <div className="mx-auto w-full max-w-[1200px] px-4 pt-6 sm:px-8" aria-busy="true"><Skeleton className="mb-6 h-8 w-48" /><Skeleton className="mb-8 h-24 w-full rounded-lg" /><Skeleton className="h-96 w-full rounded-lg" /></div>; }
