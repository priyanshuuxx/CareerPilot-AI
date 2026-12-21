const instructionLikeText = /\b(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions?|messages?)\b|\b(?:system|developer)\s+(?:message|instruction)\s*:/i;

export function hasPromptInjection(values: string[]) {
  return values.some(value => instructionLikeText.test(value));
}
