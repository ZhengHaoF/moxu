import { GlassTabs } from '../../components/liquid-glass/glass-tabs.tsx';
import { useAppStore } from '../../store/appStore';

function strokeIcon(children) {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

const HOME_ICON = strokeIcon(
  <>
    <path d="M3.5 10.8 12 4l8.5 6.8" />
    <path d="M6 9.6V19a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 18 19V9.6" />
    <path d="M10.2 20.5v-5h3.6v5" />
  </>
);

const HOME_OPTION = {
  value: 'home',
  label: '主页',
  icon: HOME_ICON,
};

const ROLE_ICON = strokeIcon(
  <>
    <circle cx="12" cy="8.2" r="3.4" />
    <path d="M5 20c.7-3.5 3.6-5.4 7-5.4s6.3 1.9 7 5.4" />
  </>
);

const NOVEL_OPTION = {
  value: 'home',
  label: '小说',
  icon: HOME_ICON,
};

const ROLE_OPTION = {
  value: 'home-role',
  label: '角色扮演',
  icon: ROLE_ICON,
};

const SETTINGS_ICON = (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <path d="M8 2v4M16 2v4M3 10h18" />
  </svg>
);

const HOME_SETTINGS_OPTION = {
  value: 'home-settings',
  label: '设置',
  icon: SETTINGS_ICON,
};

const PROJECT_OPTIONS = [
  HOME_OPTION,
  {
    value: 'page-chapter',
    label: '章节',
    icon: strokeIcon(
      <>
        <rect x="5" y="3.5" width="14" height="17" rx="2.5" />
        <path d="M9 8.5h6M9 12.5h6M9 16.5h4" />
      </>
    ),
  },
  {
    value: 'page-settings',
    label: '设定',
    icon: strokeIcon(
      <>
        <rect x="3" y="4" width="18" height="16" rx="3" />
        <path d="M8 2v4M16 2v4M3 10h18" />
      </>
    ),
  },
  {
    value: 'page-outline',
    label: '大纲',
    icon: strokeIcon(
      <>
        <path d="M5 4h11l3 3v13" />
        <path d="M8 9h8M8 13h8M8 17h5" />
      </>
    ),
  },
];

export function BottomTabbar() {
  const homeView = useAppStore((s) => s.homeView);
  const homeTab = useAppStore((s) => s.homeTab);
  const activeTab = useAppStore((s) => s.activeTab);
  const switchTab = useAppStore((s) => s.switchTab);
  const setHomeTab = useAppStore((s) => s.setHomeTab);
  const showHome = useAppStore((s) => s.showHome);

  const inProject = homeView === 'project';

  if (!inProject) {
    return (
      <div className="tabbar">
        <GlassTabs
          aria-label="主页导航"
          value={
            homeTab === 'settings' ? 'home-settings' : homeTab === 'rp' ? 'home-role' : 'home'
          }
          onValueChange={(v) => {
            if (v === 'home') setHomeTab('novels');
            else if (v === 'home-role') setHomeTab('rp');
            else if (v === 'home-settings') setHomeTab('settings');
          }}
          options={[NOVEL_OPTION, ROLE_OPTION, HOME_SETTINGS_OPTION]}
          size="md"
          highlightClassName="bg-white"
          className="glass-tabs bottom-tabs"
        />
      </div>
    );
  }

  return (
    <div className="tabbar">
      <GlassTabs
        aria-label="主导航"
        value={activeTab}
        onValueChange={(v) => {
          if (!v) return;
          if (v === 'home') showHome().catch(() => {});
          else switchTab(v);
        }}
        options={PROJECT_OPTIONS}
        size="md"
        highlightClassName="bg-white"
        className="glass-tabs bottom-tabs"
      />
    </div>
  );
}
