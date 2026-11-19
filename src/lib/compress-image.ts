// Compactação de imagens no navegador, antes do upload para o Storage.
//
// Fotos de celular chegam facilmente a 5–10 MB; para exibição no app (cards e
// página de detalhes) nada acima de ~1600 px é necessário. Redesenhamos a imagem
// em um canvas com no máximo MAX_DIMENSION no maior lado e exportamos em WebP
// com qualidade 0.82, o que costuma reduzir o arquivo em 80–95% sem perda
// perceptível. Assim o armazenamento dura mais e as páginas carregam mais rápido.
//
// Segurança (OWASP A03/A05): a decodificação acontece no decodificador de imagem
// nativo do navegador (createImageBitmap), que não executa conteúdo embutido.
// SVG já é rejeitado antes, em clipboard-image.ts. Se qualquer etapa falhar
// (formato exótico, canvas indisponível), devolvemos o arquivo original para
// não bloquear o cadastro — o limite de 5 MB do upload continua valendo.

export const MAX_DIMENSION = 1600;
export const WEBP_QUALITY = 0.82;

/** GIF animado perderia a animação ao passar pelo canvas, então é enviado como está. */
const SKIP_COMPRESSION_TYPES = new Set(["image/gif"]);

export interface CompressedImage {
  file: File;
  compressed: boolean;
}

export function targetSize(width: number, height: number): { width: number; height: number } {
  const larger = Math.max(width, height);
  if (larger <= MAX_DIMENSION) return { width, height };
  const scale = MAX_DIMENSION / larger;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function decodeImage(file: File): Promise<ImageBitmap> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file);
  }
  // Fallback para navegadores sem createImageBitmap.
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Não foi possível ler a imagem."));
      img.src = url;
    });
    // ImageBitmap e HTMLImageElement têm a mesma interface de desenho no canvas.
    return img as unknown as ImageBitmap;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", WEBP_QUALITY));
}

/**
 * Comprime a imagem para WebP com no máximo MAX_DIMENSION no maior lado.
 * Devolve o arquivo original quando a compactação não é possível ou não vale a pena.
 */
export async function compressImage(file: File): Promise<CompressedImage> {
  if (SKIP_COMPRESSION_TYPES.has(file.type)) {
    return { file, compressed: false };
  }
  try {
    const bitmap = await decodeImage(file);
    const { width, height } = targetSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { file, compressed: false };
    ctx.drawImage(bitmap, 0, 0, width, height);
    if (typeof bitmap.close === "function") bitmap.close();

    const blob = await canvasToBlob(canvas);
    if (!blob || blob.size === 0) return { file, compressed: false };
    // Se o WebP ficou maior que o original (imagem já otimizada), mantém o original.
    if (blob.size >= file.size) return { file, compressed: false };

    const name = file.name.replace(/\.[a-z0-9]+$/i, "") || "imagem";
    return {
      file: new File([blob], `${name}.webp`, { type: "image/webp", lastModified: Date.now() }),
      compressed: true,
    };
  } catch {
    return { file, compressed: false };
  }
}
