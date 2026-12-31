import { useEffect } from 'react';
import { useAppStore } from './store/appStore';
import { toast } from './store/uiStore';
import { friendlyErr } from './utils';
import { HomePage } from './features/home/HomePage';
import { ChapterPage } from './features/chapter/ChapterPage';
import { LibraryPage } from './features/library/LibraryPage';
import { OutlinePage } from './features/chapter/OutlinePage';
import { ChapterDrawer } from './features/chapter/ChapterDrawer';
import { ActionSheet } from './features/chapter/ActionSheet';
import { DraftPanel } from './features/chapter/DraftPanel';
import { OutlineAiPanel } from './features/chapter/OutlineAiPanel';
import { WriterInput } from './features/chapter/WriterInput';
import { BottomTabbar } from './features/chapter/BottomTabbar';
import { DialogHost } from './components/ui/DialogHost';
import { ToastView } from './components/ui/ToastView';
import { useBackNavigation } from './hooks/useBackNavigation';
import { useRpStore } from './store/rpStore';
import { RpChatPage } from './features/rp/RpChatPage';
import { RpCharacterEditor } from './features/rp/RpCharacterEditor';
import { RpAiGenerate } from './features/rp/RpAiGenerate';

export default function App() {
  useBackNavigation();
  const homeView = useAppStore((s) => s.homeView);
  const activeTab = useAppStore((s) => s.activeTab);
  const rpChatOpen = useRpStore((s) => s.chatOpen);
  const inProject = homeView === 'project';

  useEffect(() => {
    (async () => {
      try {
        await useAppStore.getState().showHome();
        await useAppStore.getState().loadAppSettings();
      } catch (e) {
        console.error(e);
        toast('初始化失败：' + friendlyErr(e));
      }
    })();
  }, []);

  return (
    <div className="app">
      <div className={'page' + (homeView === 'home' ? ' active' : '')} id="page-home">
        <HomePage />
      </div>
      <div
        className={'page' + (inProject && activeTab === 'page-chapter' ? ' active' : '')}
        id="page-chapter"
      >
        <ChapterPage />
      </div>
      <div
        className={'page' + (inProject && activeTab === 'page-settings' ? ' active' : '')}
        id="page-settings"
      >
        <LibraryPage />
      </div>
      <div
        className={'page' + (inProject && activeTab === 'page-outline' ? ' active' : '')}
        id="page-outline"
      >
        <OutlinePage />
      </div>

      {!rpChatOpen && <BottomTabbar />}
      <ChapterDrawer />
      <ActionSheet />
      <DraftPanel />
      <OutlineAiPanel />
      {inProject && activeTab === 'page-chapter' && <WriterInput />}
      <RpChatPage />
      <RpAiGenerate />
      <RpCharacterEditor />
      <DialogHost />
      <ToastView />
    </div>
  );
}
