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

// 手机端工具栏横向太宽：按钮内边距和图标同步收紧，保留全部格式按钮。
const COMPACT_EDITOR_THEME = {
  toolbar: {
    toolbarBody: { height: 40 },
    toolbarButton: { paddingHorizontal: 2 },
    icon: { width: 20, height: 20 },
  },
};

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
