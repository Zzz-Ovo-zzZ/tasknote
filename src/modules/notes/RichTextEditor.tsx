import {
  EditorKeyboardAvoidingView,
  RichText,
  Toolbar,
  useEditorBridge,
  useEditorContent,
} from '@10play/tentap-editor';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { escapeHtmlAttribute } from '@/core/domain/text';

import type { RichTextEditorHandle, RichTextEditorProps } from './rich-text-types';

/**
 * Android 端编辑器：TenTap 内置的 WebView 版 Tiptap。
 * 与网页端共用 HTML 内容格式；工具栏由 TenTap 提供。
 */
export const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(
  function RichTextEditor({ initialContent, onChange, editable = true }, ref) {
    const editor = useEditorBridge({
      initialContent,
      editable,
      avoidIosKeyboard: true,
      autofocus: false,
    });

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
        <Toolbar editor={editor} />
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
