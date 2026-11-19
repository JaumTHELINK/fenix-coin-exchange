// Utilitário de cola de imagens (Ctrl+V / botão "Colar imagem").
//
// Segurança (OWASP A03 - Injeção / A05 - Falhas de segurança): a imagem que vem da
// área de transferência é conteúdo controlado por quem cola, então antes de enviar
// para o Storage validamos o tipo (lista fechada de formatos rasterizados), o
// tamanho máximo e rejeitamos SVG, que pode embutir script e ser executado quando a
// URL pública é aberta no navegador.

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/bmp": "bmp",
  "image/heic": "heic",
  "image/heif": "heif",
};

export const SUPPORTED_IMAGE_HINT = "PNG, JPG, WEBP, GIF, AVIF ou BMP (até 5 MB).";

export interface ClipboardLikeItem {
  types: readonly string[];
  getType: (type: string) => Promise<Blob>;
}

/** Retorna o primeiro tipo de imagem aceito, ou null quando não há um. */
export function imageTypeOf(types: readonly string[]): string | null {
  return types.find((type) => Object.prototype.hasOwnProperty.call(EXT_BY_MIME, type)) ?? null;
}

const newId = () =>
  typeof crypto !== "undefined" && typeof (crypto as Crypto).randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

/**
 * Converte um Blob da área de transferência em File, aplicando as validações de
 * tipo, tamanho e conteúdo vazio.
 */
export function toImageFile(blob: Blob, type: string): File {
  const ext = EXT_BY_MIME[type];
  if (!ext) {
    throw new Error(`Formato de imagem não suportado. Use ${SUPPORTED_IMAGE_HINT}`);
  }
  if (blob.size === 0) {
    throw new Error("A imagem copiada está vazia.");
  }
  if (blob.size > MAX_IMAGE_BYTES) {
    throw new Error("A imagem copiada é muito grande (máximo 5 MB).");
  }
  return new File([blob], `colada-${newId()}.${ext}`, { type, lastModified: Date.now() });
}

/** Percorre os itens da área de transferência e devolve a primeira imagem válida. */
export async function pickImageFile(items: readonly ClipboardLikeItem[]): Promise<File | null> {
  for (const item of items ?? []) {
    const type = imageTypeOf(item.types ?? []);
    if (!type) continue;
    const blob = await item.getType(type);
    return toImageFile(blob, type);
  }
  return null;
}

/** Lê a imagem copiada usando a API da área de transferência. */
export async function readImageFromClipboard(): Promise<File | null> {
  if (typeof navigator === "undefined" || !navigator.clipboard || typeof navigator.clipboard.read !== "function") {
    throw new Error("Este navegador não permite colar imagens. Use o botão de enviar arquivo.");
  }
  const items = await navigator.clipboard.read();
  return pickImageFile(Array.from(items));
}

/** Extrai a imagem de um evento de colar (Ctrl+V), quando houver uma. */
export function fileFromPasteEvent(event: {
  clipboardData?: { files?: ArrayLike<File> | null } | null;
}): File | null {
  const files = event.clipboardData?.files;
  if (!files || files.length === 0) return null;
  for (const file of Array.from(files)) {
    const type = imageTypeOf([file.type]);
    if (!type) continue;
    return toImageFile(file, type);
  }
  return null;
}

/** Traduz falhas da API da área de transferência para uma mensagem útil. */
export function clipboardErrorMessage(err: unknown): string {
  const name = (err as { name?: string } | null)?.name;
  if (name === "NotAllowedError") {
    return "Permissão negada ao ler a área de transferência. Tente de novo e autorize o acesso, ou use o botão de enviar arquivo.";
  }
  if (name === "AbortError") {
    return "Não foi possível ler a área de transferência. Tente de novo.";
  }
  return err instanceof Error ? err.message : "Erro ao colar a imagem.";
}
