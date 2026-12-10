import { register } from "@/lib/metrics";
import "@/lib/warehouse-metrics"; // registers the gauges read from the database on each scrape

export async function GET() {
  return new Response(await register.metrics(), {
    headers: { "Content-Type": register.contentType },
  });
}
