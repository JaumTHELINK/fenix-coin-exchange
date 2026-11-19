import { describe, expect, it } from "vitest";
import {
  MAX_IMAGE_BYTES,
  fileFromPasteEvent,
  imageTypeOf,
  pickImageFile,
  toImageFile,
} from "@/lib/clipboard-image";

const item = (type: string, blob: Blob) => ({
  types: [type],
  getType: async () => blob,
});

describe("colar imagem no cadastro de produtos", () => {
  it("aceita a primeira imagem da área de transferência", async () => {
    const file = await pickImageFile([item("text/html", new Blob(["<p>oi</p>"], { type: "text/html" })), item("image/png", new Blob(["x"], { type: "image/png" }))]);
    expect(file).not.toBeNull();
    expect(file!.type).toBe("image/png");
    expect(file!.name).toMatch(/^colada-.*\.png$/);
  });

  it("devolve null quando não há imagem copiada", async () => {
    expect(await pickImageFile([item("text/plain", new Blob(["abc"], { type: "text/plain" }))])).toBeNull();
  });

  it("rejeita SVG por poder embutir script", () => {
    expect(imageTypeOf(["image/svg+xml"])).toBeNull();
    expect(() => toImageFile(new Blob(["<svg/>"], { type: "image/svg+xml" }), "image/svg+xml")).toThrow(/não suportado/);
  });

  it("rejeita imagem vazia e imagem acima de 5 MB", () => {
    expect(() => toImageFile(new Blob([], { type: "image/png" }), "image/png")).toThrow(/vazia/);
    expect(() => toImageFile(new Blob([new Uint8Array(MAX_IMAGE_BYTES + 1)]), "image/png")).toThrow(/máximo 5 MB/);
  });

  it("pega a imagem de um evento Ctrl+V", () => {
    const png = new File(["x"], "print.png", { type: "image/png" });
    const file = fileFromPasteEvent({ clipboardData: { files: [png] } });
    expect(file?.type).toBe("image/png");
    expect(fileFromPasteEvent({ clipboardData: { files: [] } })).toBeNull();
    expect(fileFromPasteEvent({ clipboardData: null })).toBeNull();
  });
});
