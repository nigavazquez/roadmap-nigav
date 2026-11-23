import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background text-center">
      <p className="text-5xl font-bold text-primary">404</p>
      <h1 className="mt-2 text-lg font-semibold">Page not found</h1>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        The page you are looking for does not exist or was moved.
      </p>
      <Button asChild className="mt-4">
        <Link href="/dashboard">Back to home</Link>
      </Button>
    </div>
  );
}
