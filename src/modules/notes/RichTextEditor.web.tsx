import { Placeholder } from '@tiptap/extension-placeholder';
import { Image } from '@tiptap/extension-image';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { EditorContent, useEditor } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import { forwardRef, useImperativeHandle } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AppText } from '@/components/ui/AppText';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { radius, spacing } from '@/core/theme/tokens';

import './rich-text-editor.web.css';

import type { RichTextEditorHandle, RichTextEditorProps } from './rich-text-types';

function ToolbarButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.toolbarButton,
        { backgroundColor: active ? colors.accentSoft : colors.surfaceMuted },
      ]}>
      <AppText variant="smallStrong" tone={active ? 'accent' : 'secondary'}>
        {label}
      </AppText>
    </Pressable>
  );
}

export const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(
  function RichTextEditor({ initialContent, onChange, onBlur, editable = true }, ref) {
    const { colors } = useAppTheme();
    const editor = useEditor({
      content: initialContent,
      editable,
      immediatelyRender: false,
      shouldRerenderOnTransaction: true,
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2] },
          link: { openOnClick: false },
        }),
        TaskList,
        TaskItem.configure({ nested: true }),
        Image,
        Placeholder.configure({ placeholder: '写点什么…' }),
      ],
      onUpdate: ({ editor: currentEditor }) => {
        onChange(currentEditor.getHTML());
      },
      onBlur: () => {
        onBlur?.();
      },
    });

    useImperativeHandle(
      ref,
      () => ({
        insertImage: (url: string) => {
          editor?.chain().focus().setImage({ src: url }).run();
        },
        focus: () => {
          editor?.commands.focus('end');
        },
      }),
      [editor]
    );

    if (!editor) {
      return null;
    }

    return (
      <View style={styles.container}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.toolbarScroll}
          contentContainerStyle={styles.toolbar}>
          <ToolbarButton
            label="B"
            active={editor.isActive('bold')}
            onPress={() => editor.chain().focus().toggleBold().run()}
          />
          <ToolbarButton
            label="I"
            active={editor.isActive('italic')}
            onPress={() => editor.chain().focus().toggleItalic().run()}
          />
          <ToolbarButton
            label="U"
            active={editor.isActive('underline')}
            onPress={() => editor.chain().focus().toggleUnderline().run()}
          />
          <ToolbarButton
            label="H2"
            active={editor.isActive('heading', { level: 2 })}
            onPress={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          />
          <ToolbarButton
            label="• 列表"
            active={editor.isActive('bulletList')}
            onPress={() => editor.chain().focus().toggleBulletList().run()}
          />
          <ToolbarButton
            label="1. 列表"
            active={editor.isActive('orderedList')}
            onPress={() => editor.chain().focus().toggleOrderedList().run()}
          />
          <ToolbarButton
            label="☑ 待办"
            active={editor.isActive('taskList')}
            onPress={() => editor.chain().focus().toggleTaskList().run()}
          />
          <ToolbarButton
            label="引用"
            active={editor.isActive('blockquote')}
            onPress={() => editor.chain().focus().toggleBlockquote().run()}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="撤销"
            onPress={() => editor.chain().focus().undo().run()}
            style={[styles.iconButton, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="arrow-undo-outline" size={18} color={colors.textSecondary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="重做"
            onPress={() => editor.chain().focus().redo().run()}
            style={[styles.iconButton, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name="arrow-redo-outline" size={18} color={colors.textSecondary} />
          </Pressable>
        </ScrollView>

        <ScrollView
          style={styles.editorScroll}
          contentContainerStyle={styles.editorScrollContent}
          keyboardShouldPersistTaps="handled">
          <View
            style={[
              styles.editorSurface,
              { backgroundColor: colors.inputBackground, borderColor: colors.border },
            ]}>
            <EditorContent
              editor={editor}
              className="tasknote-editor"
              style={{ color: colors.text }}
            />
          </View>
        </ScrollView>
      </View>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: spacing.sm,
  },
  toolbarScroll: {
    flexGrow: 0,
    flexShrink: 0,
    maxHeight: 44,
  },
  toolbar: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingBottom: 2,
  },
  editorScroll: {
    flex: 1,
  },
  editorScrollContent: {
    flexGrow: 1,
  },
  toolbarButton: {
    minHeight: 36,
    minWidth: 40,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editorSurface: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 260,
  },
});
