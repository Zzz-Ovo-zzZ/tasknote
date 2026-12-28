import { useEffect } from 'react';
import { Platform } from 'react-native';

import { shouldGuardEscape } from './escapeGuard';

const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const COMPOSITION_GRACE_MS = 300;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.closest(EDITABLE_SELECTOR) !== null;
}

/**
 * react-native-web 的 Modal 会在 document 的 Escape keyup 上直接触发
 * onRequestClose。这里在更早注册的 document 监听里识别输入法与输入焦点，
 * 只阻止关闭弹窗，不阻止输入框/输入法自己处理 Escape。
 */
export function useWebEscapeGuard() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    let composing = false;
    let compositionEndedAt = Number.NEGATIVE_INFINITY;

    const handleCompositionStart = () => {
      composing = true;
    };
    const handleCompositionEnd = () => {
      composing = false;
      compositionEndedAt = performance.now();
    };
    const handleKey = (event: KeyboardEvent) => {
      const editableFocus =
        isEditableTarget(event.target) || isEditableTarget(document.activeElement);
      const guarded = shouldGuardEscape({
        key: event.key,
        isComposing: event.isComposing,
        keyCode: event.keyCode,
        composing,
        recentlyComposed: performance.now() - compositionEndedAt < COMPOSITION_GRACE_MS,
        editableFocus,
      });
      if (!guarded) return;
      // 只阻止事件继续传播到 Modal 的关闭监听；不调用 preventDefault，
      // 输入法仍可正常取消当前拼音组合。
      event.stopImmediatePropagation();
    };

    document.addEventListener('compositionstart', handleCompositionStart, true);
    document.addEventListener('compositionend', handleCompositionEnd, true);
    document.addEventListener('keydown', handleKey, false);
    document.addEventListener('keyup', handleKey, false);

    return () => {
      document.removeEventListener('compositionstart', handleCompositionStart, true);
      document.removeEventListener('compositionend', handleCompositionEnd, true);
      document.removeEventListener('keydown', handleKey, false);
      document.removeEventListener('keyup', handleKey, false);
    };
  }, []);
}
