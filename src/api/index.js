import { invoke, Channel } from '@tauri-apps/api/core';

export const api = {
  /* projects */
  listProjects: () => invoke('list_projects'),
  createProject: (title, author) => invoke('create_project', { title, author }),
  updateProject: (projectId, title, author) => invoke('update_project', { projectId, title, author }),
  deleteProject: (projectId) => invoke('delete_project', { projectId }),
  setProjectStyle: (projectId, stylePreset) => invoke('set_project_style', { projectId, stylePreset }),

  /* chapters */
  getOverview: (projectId) => invoke('get_overview', { projectId }),
  getChapter: (chapterId) => invoke('get_chapter', { chapterId }),
  saveChapterContent: (chapterId, content) => invoke('save_chapter_content', { chapterId, content }),
  createChapter: (projectId, title) => invoke('create_chapter', { projectId, title }),
  deleteChapter: (id) => invoke('delete_chapter', { id }),
  updateChapterMeta: (id, title, outline, status) =>
    invoke('update_chapter_meta', { id, title, outline, status }),
  getSystemPrompt: (projectId) => invoke('get_system_prompt', { projectId }),
  setSystemPrompt: (projectId, content) => invoke('set_system_prompt', { projectId, content }),
  getGenWords: (projectId) => invoke('get_gen_words', { projectId }),
  setGenWords: (projectId, words) => invoke('set_gen_words', { projectId, words }),

  /* setting library */
  listSettingTypes: () => invoke('list_setting_types'),
  addSettingType: (label) => invoke('add_setting_type', { label }),
  deleteSettingType: (key) => invoke('delete_setting_type', { key }),
  listSettingItems: (projectId) => invoke('list_setting_items', { projectId }),
  addSettingItem: (projectId, typeKey, name, description) =>
    invoke('add_setting_item', { projectId, typeKey, name, description }),
  updateSettingItem: (id, typeKey, name, description) =>
    invoke('update_setting_item', { id, typeKey, name, description }),
  deleteSettingItem: (id) => invoke('delete_setting_item', { id }),

  /* app settings */
  getAppSettings: () => invoke('get_app_settings'),
  listModels: () => invoke('list_models'),
  testModel: (baseUrl, apiKey, model, thinking) =>
    invoke('test_model', { baseUrl, apiKey, model, thinking }),
  setAppSetting: (key, value) => invoke('set_app_setting', { key, value: String(value) }),

  /* export / backup */
  exportBook: (projectId, format) => invoke('export_book', { projectId, format }),
  backupDb: () => invoke('backup_db'),

  /* streaming draft */
  streamDraft: (req, onEvent) => {
    const channel = new Channel();
    channel.onmessage = onEvent;
    return invoke('stream_draft', { req, onEvent: channel });
  },
  streamChapterOutline: (req, onEvent) => {
    const channel = new Channel();
    channel.onmessage = onEvent;
    return invoke('stream_chapter_outline', {
      requestId: req.requestId,
      chapterId: req.chapterId,
      onEvent: channel,
    });
  },
  cancelStream: (requestId) => invoke('cancel_stream', { requestId }),

  /* role-play */
  listRpCharacters: () => invoke('list_rp_characters'),
  getRpCharacter: (id) => invoke('get_rp_character', { id }),
  createRpCharacter: (input) => invoke('create_rp_character', { input }),
  updateRpCharacter: (id, input) => invoke('update_rp_character', { id, input }),
  deleteRpCharacter: (id) => invoke('delete_rp_character', { id }),
  getRpPersona: () => invoke('get_rp_persona'),
  updateRpPersona: (name, description) => invoke('update_rp_persona', { name, description }),
  listRpSessions: (characterId) =>
    invoke('list_rp_sessions', { characterId: characterId ?? null }),
  createRpSession: (characterId, mode) =>
    invoke('create_rp_session', { characterId, mode, settings: null }),
  renameRpSession: (id, title) => invoke('rename_rp_session', { id, title }),
  setRpSessionSettings: (id, settings) => invoke('set_rp_session_settings', { id, settings }),
  deleteRpSession: (id) => invoke('delete_rp_session', { id }),
  listRpMessages: (sessionId, limit) =>
    invoke('list_rp_messages', { sessionId, limit: limit ?? null }),
  editRpMessage: (id, content) => invoke('edit_rp_message', { id, content }),
  deleteRpMessage: (id) => invoke('delete_rp_message', { id }),
  setRpSwipe: (id, index) => invoke('set_rp_swipe', { id, index }),
  rpStreamReply: (req, onEvent) => {
    const channel = new Channel();
    channel.onmessage = onEvent;
    return invoke('rp_stream_reply', { req, onEvent: channel });
  },
  generateRpCharacter: (requestId, prompt, onEvent) => {
    const channel = new Channel();
    channel.onmessage = onEvent;
    return invoke('rp_generate_character', {
      requestId,
      prompt,
      onEvent: channel,
    });
  },
};
