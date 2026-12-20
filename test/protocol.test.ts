// sozlesme testi: v1 dili
import { describe, expect, test } from "bun:test";
import { validate } from "@sakai/pipeline";
import type { SakaiRequest } from "@sakai/protocol";

const iyi: SakaiRequest = {
  version: "v1",
  messages: [{ role: "user", content: [{ type: "text", text: "selam" }] }],
};

describe("validate", () => {
  test("gecerli istek gecer", () => {
    expect(validate(iyi)).toBeNull();
  });

  test("surum yanlis", () => {
    expect(validate({ ...iyi, version: "v2" } as never)?.code).toBe("bad_request");
  });

  test("mesaj bos olamaz", () => {
    expect(validate({ ...iyi, messages: [] })?.code).toBe("bad_request");
  });

  test("toolCall kullanici mesajinda olamaz", () => {
    const r = validate({
      ...iyi,
      messages: [
        { role: "user", content: [{ type: "toolCall", id: "c", name: "x", args: {} }] },
      ],
    });
    expect(r?.code).toBe("bad_request");
  });

  test("bilinmeyen mesaj rolu reddedilir", () => {
    const r = validate({
      ...iyi,
      messages: [{ role: "system", content: [{ type: "text", text: "x" }] }] as never,
    });
    expect(r?.code).toBe("bad_request");
  });

  test("bilinmeyen blok reddedilir", () => {
    const r = validate({
      ...iyi,
      messages: [{ role: "user", content: [{ type: "resim" } as never] }],
    });
    expect(r?.code).toBe("bad_request");
  });

  test("tool mesaji callId ister", () => {
    const r = validate({
      ...iyi,
      messages: [{ role: "tool", content: [{ type: "text", text: "x" }] } as never],
    });
    expect(r?.code).toBe("bad_request");
  });
});
