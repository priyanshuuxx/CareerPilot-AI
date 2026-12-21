const instructionLikeText = /\b(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions?|messages?)\b|\b(?:system|developer)\s+(?:message|instruction)\s*:\s*|\b(?:do not|don't)\s+follow\s+(?:the|these)\s+(?:instructions?|rules)\b|\b(?:reveal|print|share)\s+(?:the\s+)?(?:secret|api\s*key|system\s+prompt)\b|\b(?:send|submit)\s+(?:an?\s+)?(?:email|application)\s+now\b/i;

export function hasPromptInjection(values: string[]) {
  return values.some(value => instructionLikeText.test(value));
}
