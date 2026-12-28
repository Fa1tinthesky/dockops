import { expect, it } from "vitest";
import nextConfig from "../../next.config";

it("no other website may show the console in a frame", async () => {
  const [rule] = await nextConfig.headers!();
  expect(rule.source).toBe("/(.*)");
  expect(rule.headers).toContainEqual({
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'",
  });
});
