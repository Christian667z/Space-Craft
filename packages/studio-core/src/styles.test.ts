import { describe, expect, it } from "vitest";
import { resolveStyles, styleToCss } from "./styles.js";

describe("style engine", () => {
  it("cascades desktop → tablet → mobile", () => {
    const styles = {
      base: { fontSize: "10px", color: "#000000" },
      tablet: { fontSize: "12px" },
      mobile: { fontSize: "14px" },
    };
    expect(resolveStyles(styles, "desktop").fontSize).toBe("10px");
    expect(resolveStyles(styles, "tablet").fontSize).toBe("12px");
    expect(resolveStyles(styles, "mobile").fontSize).toBe("14px");
    // héritage depuis la base
    expect(resolveStyles(styles, "mobile").color).toBe("#000000");
  });

  it("serializes camelCase properties to CSS declarations", () => {
    expect(styleToCss({ backgroundColor: "#fff", marginTop: "8px" })).toBe(
      "  background-color: #fff;\n  margin-top: 8px;",
    );
  });

  it("ignores empty values", () => {
    expect(styleToCss({ color: "", fontSize: undefined, margin: "0" })).toBe(
      "  margin: 0;",
    );
  });
});
