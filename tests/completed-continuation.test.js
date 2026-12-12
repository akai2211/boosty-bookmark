import { beforeEach, describe, expect, it, vi } from 'vitest';

global.chrome = { runtime: { id: 'test', lastError: null }, storage: { local: { get: vi.fn((keys, cb) => cb?.({})), set: vi.fn((data, cb) => cb?.()) } } };
const { state } = await import('../src/state.js');
const { analyzeNewContent } = await import('../src/sync.js');
const { getGroupedTitles } = await import('../src/grouping.js');
const { mergeUserData } = await import('../src/webdav-sync.js');

const post = (id, time, liked = false) => ({ id, title: `Глава ${id}`, publishTime: time, isLiked: liked, tags: [{ id: 'tag-1', title: 'Тайтл' }], subscriptionLevel: 'free' });

describe('Продолжение завершённого тайтла', () => {
  beforeEach(() => {
    state.settings.syncLikes = true;
    state.blogDescriptionLinks = [];
    state.newTitles = [];
    state.newChapters = [];
    state.user_data = { 'Тайтл': { status: 'completed', notes: 'заметка', readPosts: [], updatedAt: 1 } };
    state.posts = [];
  });

  it('новая непросмотренная глава возвращает тайтл в «Смотрю» и «Новые главы»', () => {
    const old = [post('1', 100, true)];
    const fresh = [...old, post('2', 200)];
    state.posts = fresh;
    analyzeNewContent(old, fresh);
    expect(state.user_data['Тайтл'].status).toBe('watching');
    expect(getGroupedTitles()[0].status).toBe('watching');
    expect(state.newChapters).toContain('tag-1');
    expect(state.user_data['Тайтл'].notes).toBe('заметка');
    expect(state.user_data['Тайтл'].updatedAt).toBeGreaterThan(1);
  });

  it('возвращает автоматически завершённый тайтл', () => {
    state.user_data['Тайтл'].status = 'watching';
    const old = [{ ...post('1', 100, true), title: 'История — Конец' }];
    state.posts = old;
    expect(getGroupedTitles()[0].status).toBe('completed');
    state.posts = [...old, post('2', 200)];
    analyzeNewContent(old, state.posts);
    expect(getGroupedTitles()[0].status).toBe('watching');
    expect(state.newChapters).toContain('tag-1');
  });

  it('учитывает ручные отметки, когда синхронизация лайков выключена', () => {
    state.settings.syncLikes = false;
    state.user_data['Тайтл'].readPosts = ['1'];
    const old = [post('1', 100)];
    state.posts = [...old, post('2', 200)];
    analyzeNewContent(old, state.posts);
    expect(getGroupedTitles()[0].status).toBe('watching');
    expect(state.newChapters).toContain('tag-1');
  });

  it('учитывает завершённый статус при миграции с имени тега на красивое имя', () => {
    state.blogDescriptionLinks = [{ url: 'https://boosty.to/lightfoxmanga?postsTagsIds=tag-1', title: 'Красивое имя' }];
    const old = [post('1', 100, true)];
    state.posts = [...old, post('2', 200)];
    analyzeNewContent(old, state.posts);
    expect(state.user_data['Красивое имя'].status).toBe('watching');
    expect(state.newChapters).toContain('tag-1');
  });

  it.each(['dropped', 'none'])('не меняет статус %s при новой главе', status => {
    state.user_data['Тайтл'].status = status;
    const old = [post('1', 100)];
    const fresh = [...old, post('2', 200)];
    state.posts = fresh;
    analyzeNewContent(old, fresh);
    expect(state.user_data['Тайтл'].status).toBe(status);
    expect(state.newChapters).not.toContain('tag-1');
  });

  it('не возвращает тайтл в «Смотрю» при восстановлении старого пропущенного поста', () => {
    const old = [post('1', 200, true)];
    const fresh = [...old, post('0', 100)];
    state.posts = fresh;
    analyzeNewContent(old, fresh);
    expect(state.user_data['Тайтл'].status).toBe('completed');
  });

  it('возвращает вручную завершённый тайтл даже без отметок о просмотре', () => {
    const old = [post('1', 100)];
    const fresh = [...old, post('2', 200)];
    state.posts = fresh;
    analyzeNewContent(old, fresh);
    expect(getGroupedTitles()[0].status).toBe('watching');
    expect(state.newChapters).toContain('tag-1');
  });

  it('сохраняет статус при облачном слиянии, если отметок просмотра нет', () => {
    const old = [post('1', 100)];
    state.posts = [...old, post('2', 200)];
    analyzeNewContent(old, state.posts);
    state.user_data = mergeUserData(state.user_data, {});
    expect(getGroupedTitles()[0].status).toBe('watching');
  });

  it('после отметки и снятия последнего просмотра работает обычный сброс статуса', () => {
    const old = [post('1', 100)];
    state.posts = [...old, post('2', 200)];
    analyzeNewContent(old, state.posts);
    state.posts[0].isLiked = true;
    expect(getGroupedTitles()[0].status).toBe('watching');
    state.posts[0].isLiked = false;
    expect(getGroupedTitles()[0].status).toBe('none');
  });

  it('не возвращает тайтл, если новая глава уже просмотрена', () => {
    const old = [post('1', 100, true)];
    state.posts = [...old, post('2', 200, true)];
    analyzeNewContent(old, state.posts);
    expect(state.user_data['Тайтл'].status).toBe('completed');
  });

  it('не считает продолжением тайтл со статусом none, который группировка старых постов автоматически завершила', () => {
    state.user_data['Тайтл'].status = 'none';
    state.user_data['Другой'] = { status: 'completed', notes: '', readPosts: [], updatedAt: 0 };
    const old = [{ ...post('1', 100, true), title: 'История — Конец' }];
    state.posts = [...old, post('2', 200)];
    analyzeNewContent(old, state.posts);
    expect(state.user_data['Тайтл'].status).not.toBe('watching');
    expect(state.newChapters).not.toContain('tag-1');
  });

  it('не путает completed соседнего тега с none у общего поста', () => {
    state.user_data['Тайтл'].status = 'none';
    state.user_data['Другой'] = { status: 'completed', notes: '', readPosts: [], updatedAt: 1 };
    const old = [{ ...post('1', 100, true), title: 'История — Конец', tags: [{ id: 'tag-1', title: 'Тайтл' }, { id: 'tag-2', title: 'Другой' }] }];
    state.posts = [...old, post('2', 200)];
    analyzeNewContent(old, state.posts);
    expect(state.user_data['Тайтл'].status).not.toBe('watching');
    expect(state.newChapters).not.toContain('tag-1');
  });

  it('относит продолжение к новым главам при красивом имени из ссылки на новый пост', () => {
    state.blogDescriptionLinks = [{ url: 'https://boosty.to/lightfoxmanga/posts/2', title: 'Красивое имя' }];
    const old = [post('1', 100, true)];
    state.posts = [...old, post('2', 200)];
    analyzeNewContent(old, state.posts);
    expect(state.user_data['Красивое имя'].status).toBe('watching');
    expect(state.newChapters).toContain('tag-1');
    expect(state.newTitles).not.toContain('tag-1');
  });
});
