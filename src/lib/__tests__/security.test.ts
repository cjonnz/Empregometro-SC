import { describe, it, expect } from "vitest";
import { maskRealName } from "../security";
import { extractMissingIndexUrl } from "../firebase";

describe("security & LGPD identity masking", () => {
  it("masks real civil names deterministically preserving privacy", () => {
    expect(maskRealName("")).toBe("Colaborador Anônimo");
    expect(maskRealName("   ")).toBe("Colaborador Anônimo");
    expect(maskRealName("João")).toBe("J***o");
    expect(maskRealName("Ana")).toBe("A***a");
    expect(maskRealName("Maria Silva Oliveira")).toBe("M*** S*** O***");
    expect(maskRealName("Jo Da")).toBe("J* D*");
  });

  it("extracts strictly Firebase Console composite index URLs and rejects untrusted domains", () => {
    const validErr = new Error(
      "The query requires an index. You can create it here: https://console.firebase.google.com/v1/r/project/empregometro-aebed/firestore/indexes?create_composite=ClRwcm9qZWN0cy9lbXByZWdvbWV0cm8tYWViZWQvZGF0YWJhc2VzLyhkZWZhdWx0KS9jb2xsZWN0aW9uR3JvdXBzL2NvbXBhbmllcy9pbmRleGVzL18QARoKCgZzdGF0dXMQARoKCgZzdGF0ZT1BEAE"
    );
    expect(extractMissingIndexUrl(validErr)).toMatch(
      /^https:\/\/console\.firebase\.google\.com\/v1\/r\/project\/empregometro-aebed/
    );

    const maliciousErr = new Error(
      "The query requires an index. Visit https://evil.example.com/phish"
    );
    expect(extractMissingIndexUrl(maliciousErr)).toBeNull();
  });
});
