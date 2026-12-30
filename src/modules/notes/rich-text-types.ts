export type RichTextEditorHandle = {
  insertImage: (url: string) => void;
  focus: () => void;
};

export type RichTextEditorProps = {
  initialContent: string;
  onChange: (html: string) => void;
  onBlur?: () => void;
  editable?: boolean;
};
