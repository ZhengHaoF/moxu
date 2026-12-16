import { useUiStore, closeDialog } from '../../store/uiStore';
import { NovelFormDialog, BookMenuDialog, NovelDeleteDialog } from '../dialogs/NovelDialogs';
import { NewChapterDialog, AskDialog, OutlineEditorDialog } from '../dialogs/ChapterDialogs';
import { SettingFormDialog, TypeNewDialog, TypeDeleteDialog } from '../dialogs/LibraryDialogs';
import { ModelConfigDialog } from '../dialogs/SettingsDialogs';

function renderContent(dialog) {
  if (!dialog) return null;
  const { type, props } = dialog;
  switch (type) {
    case 'novel-new':
      return <NovelFormDialog />;
    case 'novel-edit':
      return <NovelFormDialog project={props.project} />;
    case 'book-menu':
      return <BookMenuDialog project={props.project} />;
    case 'novel-delete':
      return <NovelDeleteDialog project={props.project} />;
    case 'chapter-new':
      return <NewChapterDialog />;
    case 'chapter-outline':
      return <OutlineEditorDialog chapterId={props.chapterId} />;
    case 'ask':
      return <AskDialog paraIndex={props.paraIndex} />;
    case 'type-new':
      return <TypeNewDialog />;
    case 'type-delete':
      return <TypeDeleteDialog typeKey={props.typeKey} />;
    case 'setting-form':
      return <SettingFormDialog item={props.item} />;
    case 'model-config':
      return <ModelConfigDialog />;
    default:
      return null;
  }
}

/** Persistent dialog shell: mask + centered card. Content swaps by dialog type. */
export function DialogHost() {
  const dialog = useUiStore((s) => s.dialog);
  const dialogOpenedAt = useUiStore((s) => s.dialogOpenedAt);

  const onMaskClick = () => {
    if (!dialog) return;
    if (Date.now() - dialogOpenedAt < 350) return;
    closeDialog();
  };

  return (
    <>
      <div className={'dlg-mask' + (dialog ? ' show' : '')} onClick={onMaskClick} />
      <div className={'dlg' + (dialog ? ' show' : '')}>
        <div className="dlg-title">{dialog ? dialog.title : ''}</div>
        {renderContent(dialog)}
      </div>
    </>
  );
}
