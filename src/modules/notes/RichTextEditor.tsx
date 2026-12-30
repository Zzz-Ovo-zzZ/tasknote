import {
  EditorKeyboardAvoidingView,
  RichText,
  Toolbar,
  useEditorBridge,
  useEditorContent,
} from '@10play/tentap-editor';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';

import { escapeHtmlAttribute } from '@/core/domain/text';

import type { RichTextEditorHandle, RichTextEditorProps } from './rich-text-types';

// 手机端工具栏占用空间过大：TenTap 默认 toolbarBody 带有 flex: 1，
// 会抢走编辑器高度，因此必须显式取消伸缩，而不只是改高度和图标尺寸。
const COMPACT_EDITOR_THEME = {
  toolbar: {
    toolbarBody: {
      flex: 0,
      flexGrow: 0,
      flexShrink: 0,
      height: 40,
    },
    toolbarButton: { paddingHorizontal: 2 },
    icon: { width: 20, height: 20 },
  },
};

// 限制笔记内图片的最大高度，避免长截图撑满整个编辑区。
const NOTE_IMAGE_CSS = `
  .ProseMirror img:not(.ProseMirror-separator) {
    display: block;
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: 240px;
    object-fit: contain;
    margin: 8px auto;
    border-radius: 10px;
  }
`;

/**
 * Android 端编辑器：TenTap 内置的 WebView 版 Tiptap。
 * 与网页端共用 HTML 内容格式；工具栏由 TenTap 提供。
 */
export const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(
  function RichTextEditor({ initialContent, onChange, onBlur, editable = true }, ref) {
    // TenTap 的 RecursivePartial<EditorTheme> 与 RN StyleProp 组合会触发 TS2589，
    // 这里先构造普通对象，再一次性断言为 useEditorBridge 的参数类型。
    const options = {
      initialContent,
      editable,
      avoidIosKeyboard: true,
      autofocus: false,
      theme: COMPACT_EDITOR_THEME,
    } as unknown as Parameters<typeof useEditorBridge>[0];
    const editor = useEditorBridge(options);

    const html = useEditorContent<'html'>(editor, {
      debounceInterval: 350,
      type: 'html',
    });
    const placeholderSet = useRef(false);

    useEffect(() => {
      editor.injectCSS(NOTE_IMAGE_CSS, 'tasknote-note-image');
    }, [editor]);

    useEffect(() => {
      if (html !== undefined) onChange(html);
    }, [html, onChange]);

    useEffect(() => {
      if (html !== undefined && !placeholderSet.current) {
        placeholderSet.current = true;
        editor.setPlaceholder('写点什么…');
      }
    }, [editor, html]);

    useEffect(() => {
      if (!onBlur) return;
      const subscription = Keyboard.addListener('keyboardDidHide', () => onBlur());
      return () => subscription.remove();
    }, [onBlur]);

    useImperativeHandle(
      ref,
      () => ({
        insertImage: (url: string) => {
          editor.insertContent(`<img src="${escapeHtmlAttribute(url)}" />`);
        },
        focus: () => {
          editor.focus('end');
        },
      }),
      [editor]
    );

    return (
      <EditorKeyboardAvoidingView style={styles.container}>
        <View style={styles.editor}>
          <RichText editor={editor} />
        </View>
        <Toolbar editor={editor} shouldHideDisabledToolbarItems />
      </EditorKeyboardAvoidingView>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 420,
  },
  editor: {
    flex: 1,
  },
});
