import { describe, expect, it } from "vitest";
import { MAX_DIMENSION, compressImage, targetSize } from "@/lib/compress-image";

describe("compactação de imagens", () => {
  it("mantém o tamanho quando a imagem já cabe no limite", () => {
    expect(targetSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(targetSize(MAX_DIMENSION, MAX_DIMENSION)).toEqual({ width: MAX_DIMENSION, height: MAX_DIMENSION });
  });

  it("reduz o maior lado para o limite mantendo a proporção", () => {
    expect(targetSize(3200, 1600)).toEqual({ width: 1600, height: 800 });
    expect(targetSize(1000, 4000)).toEqual({ width: 400, height: 1600 });
  });

  it("não devolve dimensão zero para imagens muito estreitas", () => {
    const { width, height } = targetSize(10, 10000);
    expect(height).toBe(1600);
    expect(width).toBeGreaterThanOrEqual(1);
  });

  it("não compacta GIF para não perder a animação", async () => {
    const gif = new File(["GIF89a"], "animado.gif", { type: "image/gif" });
    const result = await compressImage(gif);
    expect(result.compressed).toBe(false);
    expect(result.file).toBe(gif);
  });

  it("devolve o arquivo original quando a imagem não pode ser decodificada", async () => {
    const broken = new File(["isso não é uma imagem"], "quebrada.png", { type: "image/png" });
    const result = await compressImage(broken);
    expect(result.compressed).toBe(false);
    expect(result.file).toBe(broken);
  });
});
