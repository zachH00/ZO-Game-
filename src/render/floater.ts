export function floaterCanvasWidth(_text: string, measured: number): number {
  return Math.ceil(Math.max(160, measured + 56));
}

export function floaterCanvasHeight(): number {
  return 72;
}
