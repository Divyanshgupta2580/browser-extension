// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
// A real ProseMirror editor, as used by ChatGPT and (through Tiptap) by Claude.
import { EditorState } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { schema } from 'prosemirror-schema-basic';
import { keymap } from 'prosemirror-keymap';
import { baseKeymap } from 'prosemirror-commands';

export function createEditor(mount, { onEnter, onChange, separator = '\n' }) {
  const hardBreak = (state, dispatch) => {
    dispatch(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView());
    return true;
  };
  const view = new EditorView({ mount }, {
    state: EditorState.create({
      schema,
      plugins: [keymap({ Enter: () => { onEnter(); return true; }, 'Shift-Enter': hardBreak }), keymap(baseKeymap)],
    }),
    dispatchTransaction(tr) {
      view.updateState(view.state.apply(tr));
      if (tr.docChanged) onChange(api.text());
    },
  });
  const api = {
    view,
    text: () => view.state.doc.textBetween(0, view.state.doc.content.size, separator, '\n'),
    clear() {
      const { tr, doc } = view.state;
      view.dispatch(tr.delete(0, doc.content.size));
    },
  };
  return api;
}
