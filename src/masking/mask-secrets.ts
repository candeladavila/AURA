export type MaskedText = string & { readonly __brand: "MaskedText" };

export function maskSecrets(text: string): MaskedText {
  return text as MaskedText;
}
