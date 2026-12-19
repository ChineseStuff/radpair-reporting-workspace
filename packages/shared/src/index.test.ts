import { describe, expect, it } from "vitest";

import { SIGNER_NAME } from "./index.ts";

describe("shared package", () => {
  it("exports the fixed signer name", () => {
    expect(SIGNER_NAME).toBe("Dr. Demo Radiologist");
  });
});
