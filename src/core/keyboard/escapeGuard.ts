export type EscapeGuardInput = {
  key: string;
  isComposing: boolean;
  keyCode: number;
  composing: boolean;
  recentlyComposed: boolean;
  editableFocus: boolean;
};

/**
 * Web 端 Esc 是否需要保留给输入法/编辑器。
 * 输入框或正文编辑器有焦点、或输入法仍在组合时，不能让 Esc 关闭编辑弹窗。
 */
export function shouldGuardEscape(input: EscapeGuardInput): boolean {
  if (input.key !== 'Escape' && input.key !== 'Esc') return false;
  return (
    input.composing ||
    input.recentlyComposed ||
    input.isComposing ||
    input.keyCode === 229 ||
    input.editableFocus
  );
}
