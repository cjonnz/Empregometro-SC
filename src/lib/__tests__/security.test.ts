import { describe, it, expect } from "vitest";
import { maskRealName } from "../security";

describe("security & LGPD identity masking", () => {
  it("masks real civil names deterministically preserving privacy", () => {
    expect(maskRealName("")).toBe("Colaborador Anônimo");
    expect(maskRealName("   ")).toBe("Colaborador Anônimo");
    expect(maskRealName("João")).toBe("J***o");
    expect(maskRealName("Ana")).toBe("A***a");
    expect(maskRealName("Maria Silva Oliveira")).toBe("M*** S*** O***");
    expect(maskRealName("Jo Da")).toBe("J* D*");
  });
});
