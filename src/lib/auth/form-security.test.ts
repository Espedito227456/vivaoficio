// @vitest-environment node

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Regression guard: sensitive forms must never fall back to a native GET
// submission (the HTML default), which serializes named fields — including
// passwords — into the URL when client JavaScript/hydration is unavailable
// (observed on Android/Termux). Every form that can carry credentials or
// personal data must declare method="post"; the React handler still
// intercepts the submit and sends JSON via fetch.
const formFiles = [
  "src/components/auth/auth-form.tsx",
  "src/components/screens/screen-view.tsx",
  "src/app/admin/entrar/page.tsx",
  "src/app/redefinir-senha/password-form.tsx"
];

describe("sensitive form submission safety", () => {
  it("declares method=\"post\" on every form in auth/personal-data screens", () => {
    for (const file of formFiles) {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      const formTags = source.match(/<form\b[^>]*>/g) ?? [];
      expect(formTags.length, file).toBeGreaterThan(0);
      for (const tag of formTags) {
        expect(tag, `${file}: ${tag}`).toContain('method="post"');
      }
    }
  });

  it("allows 127.0.0.1 as a dev origin so hydration works on Android/Termux", () => {
    const config = readFileSync(join(process.cwd(), "next.config.ts"), "utf8");
    expect(config).toContain("allowedDevOrigins");
    expect(config).toContain('"127.0.0.1"');
  });

  it("never logs request bodies or credentials in auth routes", () => {
    for (const route of ["signup", "login", "logout", "password-reset", "update-password"]) {
      const source = readFileSync(
        join(process.cwd(), `src/app/api/auth/${route}/route.ts`),
        "utf8"
      );
      expect(source, route).not.toContain("console.");
    }
  });
});
