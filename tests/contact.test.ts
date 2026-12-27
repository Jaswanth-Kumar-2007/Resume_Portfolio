import { describe, expect, it } from "vitest";
import { buildMailto, validateContact } from "../src/lib/contact";

describe("contact form", () => {
  it("accepts valid input", () => expect(validateContact({ name: "Ada", email: "ada@example.com", message: "Hello there, nice site." })).toEqual({}));
  it("reports every invalid field", () => {
    const e = validateContact({ name: "A", email: "nope", message: "short" });
    expect(Object.keys(e).sort()).toEqual(["email", "message", "name"]);
  });
  it("rejects overly long messages", () => expect(validateContact({ name: "Ada", email: "a@b.co", message: "x".repeat(2001) }).message).toBeTruthy());
  it("builds an encoded mailto link", () => {
    const url = buildMailto("me@example.com", { name: "Ada L", email: "ada@example.com", message: "Hi & bye\nline2" });
    expect(url.startsWith("mailto:me@example.com?subject=")).toBe(true);
    expect(url).toContain("Hi%20%26%20bye%0Aline2");
  });
});
