// Códigos curtos de identificação (reciclador) e de retirada (pedido), usados em QR ou digitados.
export type CodeKind = "recycler" | "pickup";

const PREFIX: Record<CodeKind, string> = { recycler: "ECOTEINER-R:", pickup: "ECOTEINER-P:" };
const MISMATCH: Record<CodeKind, string> = {
  recycler: "Este QR é de retirada de pedido. Peça o código do reciclador, em Meu Perfil.",
  pickup: "Este QR é de identificação. Peça o código de retirada, em Meus Pedidos.",
};

export const qrPayload = (kind: CodeKind, code: string) => PREFIX[kind] + code;

/** "ABCD2345" → "ABCD-2345", mais fácil de ditar. */
export const formatCode = (code: string) => (code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code);

/** Aceita o conteúdo do QR ou o código digitado; recusa QR do outro tipo. */
export function parseCode(kind: CodeKind, value: string): string {
  const text = value.trim().toUpperCase();
  const other: CodeKind = kind === "recycler" ? "pickup" : "recycler";
  if (text.startsWith(PREFIX[other])) throw new Error(MISMATCH[kind]);
  const code = (text.startsWith(PREFIX[kind]) ? text.slice(PREFIX[kind].length) : text).replace(/[^A-Z0-9]/g, "");
  if (!code) throw new Error("Informe um código.");
  return code;
}
